import { useState } from 'react'
import { clampToRoom, fitLShape, inRoom, levelOf, ITEM_DEFAULTS, ITEM_GROUPS, Item, ItemKind, Light, MATERIALS, newItem, Project, Room, roomArea, roomMiddle, uid, VARIANTS, variantOf } from '../model'
import { actions, Tab, useStore } from '../store'
import { hangOnWall } from '../draw'
import { FURNITURE_COLORS, LIGHT_COLORS, Num, Segmented, Slider, Swatches, WOOD_COLORS } from './fields'
import { RoomsTab, Thumb } from './RoomsTab'

export const update = (recipe: (p: Project) => void) => useStore.getState().update(recipe)

export function edit<T extends { id: string }>(list: (p: Project) => T[], id: string, fn: (x: T) => void) {
  update((p) => { const x = list(p).find((x) => x.id === id); if (x) fn(x) })
}

export function Panel() {
  const project = useStore((s) => s.project)
  const selected = useStore((s) => s.selected)
  const tab = useStore((s) => s.tab)
  const set = useStore((s) => s.set)

  const item = selected?.kind === 'item' ? project.items.find((i) => i.id === selected.id) : undefined
  const light = selected?.kind === 'light' ? project.lights.find((l) => l.id === selected.id) : undefined

  // a picked piece or light opens on its own page, with the way back to the list it came from
  if (item || light) return (
    <aside className="panel">
      <nav className="tabs tabs--back">
        <button onClick={() => useStore.getState().select(null)}>
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4 6 10l6 6" /></svg>
          {item ? 'All furniture' : 'All lights'}
        </button>
      </nav>
      {item && <ItemInspector item={item} />}
      {light && <LightInspector light={light} />}
    </aside>
  )

  return (
    <aside className="panel">
      <nav className="tabs">
        {(['furniture', 'room', 'lights'] as Tab[]).map((t) => (
          <button key={t} className={t === tab ? 'on' : ''} onClick={() => set({ tab: t })}>
            {t === 'furniture' ? 'Furniture' : t === 'room' ? 'Rooms' : 'Lights'}
          </button>
        ))}
      </nav>
      {tab === 'furniture' && <FurnitureTab project={project} />}
      {tab === 'room' && <RoomsTab project={project} />}
      {tab === 'lights' && <LightsTab project={project} />}
    </aside>
  )
}

/** The room new things go in: the selected room, else the first on the floor being worked on. */
const spawnRoom = (p: Project) => {
  const s = useStore.getState(), sel = s.selected
  return (sel?.kind === 'room' && p.rooms.find((r) => r.id === sel.id)) || p.rooms.find((r) => levelOf(r) === s.level) || p.rooms[0]
}
const spawn = (p: Project) => { const room = spawnRoom(p); return room ? roomMiddle(room) : { x: 0, z: 0 } }
/** The floor field for something that goes in `room` (nothing on the ground floor, as old files have it). */
const onFloor = (room: Room | undefined) => (room && levelOf(room) ? { level: levelOf(room) } : {})

let lastRoom: string | null = null // the room furniture last went into, offered first next time

function FurnitureTab({ project }: { project: Project }) {
  const select = useStore((s) => s.select)
  const selected = useStore((s) => s.selected)
  const [asking, setAsking] = useState<ItemKind | null>(null)
  const [styling, setStyling] = useState<ItemKind | null>(null) // which style of chair, sofa, bed… before which room
  const [variant, setVariant] = useState<string | undefined>()
  const level = useStore((s) => s.level)
  const put = (k: ItemKind, room: Room | undefined, style = variant) => {
    const target = room ?? spawnRoom(project)
    const it = { ...newItem(k, room ? roomMiddle(room) : spawn(project), style), ...onFloor(target) }
    if (room) lastRoom = room.id
    // a wall cabinet, shelf or mirror goes straight onto the nearest wall of its room
    if ((it.elevation ?? 0) > 0) { const w = hangOnWall(project.rooms, it, 50); if (w) { it.pos = w.pos; it.rotY = w.rotY } }
    update((p) => { p.items.push(it) })
    select({ kind: 'item', id: it.id })
    setAsking(null)
  }
  // the rooms on the floor being worked on; with one there is nothing to ask, with more the last used goes first
  const here = project.rooms.filter((r) => levelOf(r) === level)
  const toRoom = (k: ItemKind) => (here.length > 1 ? setAsking(k) : put(k, here[0]))
  const pick = (k: ItemKind) => { setAsking(null); setVariant(undefined); VARIANTS[k] ? setStyling(k) : toRoom(k) }
  const rooms = [...here].sort((a, b) => (b.id === lastRoom ? 1 : 0) - (a.id === lastRoom ? 1 : 0))
  return (
    <section>
      <h3>Add furniture</h3>
      <p className="hint">Pick a piece, then the room it goes in. Then drag it where you want.</p>
      {styling && (
        <div className="roompick" role="dialog" aria-label="Which style?" onKeyDown={(e) => { if (e.key === 'Escape') setStyling(null) }}>
          <div className="roompick__head">
            <KindIcon kind={styling} />
            <b>Which {ITEM_DEFAULTS[styling].name.toLowerCase()}?</b>
            <button className="icon" aria-label="Cancel" onClick={() => setStyling(null)}>×</button>
          </div>
          <div className="roompick__list">
            {VARIANTS[styling]!.map((v, n) => (
              <button key={v.id} autoFocus={n === 0} onClick={() => { const k = styling; setVariant(v.id); setStyling(null); here.length > 1 ? setAsking(k) : put(k, here[0], v.id) }}>
                <span><b>{v.name}</b><small>{v.note}</small></span>
              </button>
            ))}
          </div>
        </div>
      )}
      {asking && (
        <div className="roompick" role="dialog" aria-label={`Which room for the ${ITEM_DEFAULTS[asking].name.toLowerCase()}?`} onKeyDown={(e) => { if (e.key === 'Escape') setAsking(null) }}>
          <div className="roompick__head">
            <KindIcon kind={asking} />
            <b>Add the {ITEM_DEFAULTS[asking].name.toLowerCase()} to…</b>
            <button className="icon" aria-label="Cancel" onClick={() => setAsking(null)}>×</button>
          </div>
          <div className="roompick__list">
            {rooms.map((r, n) => (
              <button key={r.id} autoFocus={n === 0} onClick={() => put(asking, r)}>
                <Thumb room={r} size={30} />
                <span><b>{r.name}</b><small>{roomArea(r).toFixed(1)} m²</small></span>
              </button>
            ))}
          </div>
        </div>
      )}
      {ITEM_GROUPS.map((g) => (
        <div key={g.name} className="kindgroup">
          <h4>{g.name}</h4>
          <div className="grid">
            {g.kinds.map((k) => (
              <button key={k} className={'tile' + (asking === k || styling === k ? ' on' : '')} onClick={() => pick(k)}>
                <KindIcon kind={k} />
                {ITEM_DEFAULTS[k].name}
              </button>
            ))}
          </div>
        </div>
      ))}
      {project.items.length > 0 && (
        <>
          <h3>In your plan</h3>
          <div className="rows">
            {project.items.filter((i) => levelOf(i) === level).map((i) => (
              <button key={i.id} className={'rowbtn' + (selected?.id === i.id ? ' on' : '')} onClick={() => select({ kind: 'item', id: i.id })}>
                <span className="dot" style={{ background: i.color }} />
                {i.name}
                <em>{Math.round(i.size.w * 100)} × {Math.round(i.size.d * 100)} cm</em>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

// Plan-view pictograms, drawn the way the item looks from above on the 2D plan.
const KIND_PATHS: Record<ItemKind, string> = {
  table: 'M4 8h24v14H4zM7 11h1M24 11h1M7 19h1M24 19h1',
  ltable: 'M4 6h24v8H14v12H4z',
  bed: 'M6 4h20v24H6zM6 9h20M9 6h5v2.5H9zM18 6h5v2.5h-5zM6 15h20',
  sofa: 'M4 10h24v12H4zM4 10v12h3V13h18v9h3V10M7 13h18v4H7z',
  chair: 'M9 10h14v14H9zM9 10V7h14v3',
  cupboard: 'M5 9h22v12H5zM16 9v12M14 15h-1M19 15h-1',
  shelf: 'M5 12h22v8H5zM9 12v8M13 12v8M18 12v8M22 12v8',
  rug: 'M5 7h22v18H5zM8 10h16v12H8z',
  tv: 'M4 8h24v15H4zM12 27h8M16 23v4',
  stairs: 'M8 4h16v24H8zM8 8h16M8 12h16M8 16h16M8 20h16M8 24h16M16 26V6m-2 2 2-2 2 2',
  railing: 'M3 12h26M5 12v14M16 12v14M27 12v14M5 24h22',
  stairsL: 'M18 28V10h10M18 4h10v24h-10M18 22h10M18 16h10M4 4h14v6H4zM8 4v6M12 4v6',
  stairsU: 'M5 4h22v24H5zM16 10v18M5 10h22M5 16h11M5 22h11M16 16h11M16 22h11',
  spiral: 'M16 16a1.5 1.5 0 1 0 .01 0zM16 3a13 13 0 1 1-13 13M16 16 16 3M16 16l9.2-9.2M16 16h13M16 16l9.2 9.2M16 16v13M16 16l-9.2 9.2',
  fireplace: 'M4 6h24v22H4zM10 28V15h12v13M16 26c-3 0-3-4 0-7 0 2 3 3 0 7zM3 6h26',
  piano: 'M4 7h24v18H4zM4 17h24M8 17v-4M12 17v-4M18 17v-4M22 17v-4M11 25v3M21 25v3',
  bunkbed: 'M6 4v24M22 4v24M6 10h16M6 21h16M6 13h16M6 24h16M26 6v20M22 10h4M22 16h4M22 22h4',
  mirror: 'M8 4h16v24H8zM11 7h10v18H11zM14 10l4-3M14 15l6-5',
  curtain: 'M3 5h26M6 5c0 8 2 16 0 23M10 5c0 8-2 16 0 23M22 5c0 8 2 16 0 23M26 5c0 8-2 16 0 23',
  stove: 'M6 5h20v22H6zM6 11h20M11 8a2 2 0 1 0 .01 0zM21 8a2 2 0 1 0 .01 0zM10 15h12v8H10z',
  wallcabinet: 'M5 6h22v12H5zM16 6v12M14 15h-1M19 15h-1M3 26h26',
  plant: 'M11 20h10l-1.5 8h-7zM16 20c0-5-4-8-8-9 1 5 4 8 8 9zM16 20c0-5 4-8 8-9-1 5-4 8-8 9zM16 20V8',
  counter: 'M3 10h26v12H3zM11 13h8v6h-8zM15 13v-2',
  fridge: 'M9 4h14v24H9zM9 13h14M20 7v3M20 16v4',
  washer: 'M7 5h18v22H7zM7 10h18M16 19a5 5 0 1 0 0.01 0z',
  toilet: 'M10 4h12v7H10zM11 11h10c0 8-2 14-5 14s-5-6-5-14z',
  basin: 'M5 9h22v14H5zM9 12h14v8H9zM16 9v3',
  shower: 'M6 6h20v20H6zM6 6l20 20M16 16a1 1 0 1 0 .01 0z',
  bathtub: 'M3 8h26v16H3zM6 11h20v10H6zM8 16h1',
  box: 'M8 8h16v16H8z',
  cylinder: 'M16 8a8 8 0 1 0 0.01 0z',
}
const KindIcon = ({ kind }: { kind: ItemKind }) => (
  <svg className="kind" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d={KIND_PATHS[kind]} /></svg>
)

function ItemInspector({ item }: { item: Item }) {
  // an L-table's arms are refitted after every edit, so a narrower table never gets an arm wider than itself
  const ei = (fn: (i: Item) => void) => edit((p) => p.items, item.id, (i) => { fn(i); if (i.shape) i.shape = fitLShape(i.size, i.shape) })
  // a piece resized against a wall grows away from it and stays flush, instead of sinking into the wall
  const resize = (fn: (i: Item) => void) => update((p) => {
    const i = p.items.find((x) => x.id === item.id)
    if (!i) return
    fn(i)
    if (i.shape) i.shape = fitLShape(i.size, i.shape)
    i.pos = clampToRoom(p.rooms, i, i.pos, i.pos.x, i.pos.z)
  })
  const deg = Math.round((item.rotY * 180) / Math.PI)
  const more = useStore((s) => s.group.length)
  return (
    <section className="inspector">
      {more > 0 && (
        <div className="groupbar" role="status">
          <b>{more + 1} pieces picked</b>
          <span>Drag, turn, copy or delete moves them together. Shift-click to add or take one out.</span>
          <div className="row">
            <button onClick={() => actions.duplicate()}>Copy all</button>
            <button className="danger" onClick={() => actions.remove()}>Delete all</button>
            <button onClick={() => useStore.getState().set({ group: [] })}>Just this one</button>
          </div>
        </div>
      )}
      <div className="head">
        <input className="title" maxLength={120} value={item.name} onChange={(e) => ei((i) => { i.name = e.target.value })} aria-label="Name" />
        <button className="icon" title="Close (Esc)" onClick={() => useStore.getState().select(null)}>×</button>
      </div>
      <div className="cols3">
        <Num label="Width" min={1} max={5000} value={item.size.w} onChange={(v) => resize((i) => { i.size.w = v })} />
        <Num label="Depth" min={1} max={5000} value={item.size.d} onChange={(v) => resize((i) => { i.size.d = v })} />
        <Num label="Height" min={1} max={2000} value={item.size.h} onChange={(v) => ei((i) => { i.size.h = v })} />
      </div>
      {item.kind === 'ltable' && item.shape && (
        <>
          <div className="cols2">
            <Num label="Main top depth" min={20} value={item.shape.deskDepth} onChange={(v) => ei((i) => { i.shape = fitLShape(i.size, { ...i.shape!, deskDepth: v }) })} />
            <Num label="Side arm width" min={20} value={item.shape.returnWidth} onChange={(v) => ei((i) => { i.shape = fitLShape(i.size, { ...i.shape!, returnWidth: v }) })} />
          </div>
          <div className="field">
            <span>Side arm on the</span>
            <Segmented value={item.shape.returnLeft ? 'left' : 'right'} options={['left', 'right'] as const} onChange={(v) => ei((i) => { i.shape = { ...i.shape!, returnLeft: v === 'left' } })} />
          </div>
        </>
      )}
      <div className="cols3">
        <Num label="X" min={-100000} max={100000} value={item.pos.x} onChange={(v) => ei((i) => { i.pos.x = v })} />
        <Num label="Z" min={-100000} max={100000} value={item.pos.z} onChange={(v) => ei((i) => { i.pos.z = v })} />
        <Num label="Turn" scale={180 / Math.PI} unit="°" min={-360} max={360} value={item.rotY} onChange={(v) => ei((i) => { i.rotY = v })} />
      </div>
      {/* anything can hang on a wall: wall cabinets, shelves, a mirror, a TV */}
      <Num label="Off the floor" min={0} max={1000} value={item.elevation ?? 0} onChange={(v) => ei((i) => { if (v > 0) i.elevation = v; else delete i.elevation })} />
      <div className="row">
        <button onClick={() => actions.rotate(15)} title="Q">⟲ 15°</button>
        <button onClick={() => actions.rotate(-15)} title="E">⟳ 15°</button>
        <button onClick={() => actions.rotate(-90)} title="R">⟳ 90°</button>
        {deg !== 0 && <button onClick={() => ei((i) => { i.rotY = 0 })}>Straighten</button>}
      </div>
      {VARIANTS[item.kind] && (
        <label className="field">
          <span>Style</span>
          <div className="inp">
            <select value={variantOf(item)!.id} onChange={(e) => ei((i) => {
              const v = VARIANTS[i.kind]!.find((x) => x.id === e.target.value)!
              const first = v === VARIANTS[i.kind]![0]
              if (first) delete i.variant; else i.variant = v.id
              if (i.name === variantOf({ kind: i.kind, variant: undefined })!.name || VARIANTS[i.kind]!.some((x) => x.name === i.name)) i.name = v.name // a name you typed stays
              if (v.size) i.size = { ...v.size }
              if (v.frame) i.frame = v.frame; else if (i.kind === 'bed' && first) delete i.frame
              if (v.material) i.material = v.material
            })}>
              {VARIANTS[item.kind]!.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </div>
        </label>
      )}
      <Swatches label={item.kind === 'bed' ? 'Bedding colour' : 'Colour'} value={item.color} colors={FURNITURE_COLORS} onChange={(v) => ei((i) => { i.color = v })} />
      {item.kind === 'bed' && (
        <>
          <div className="field">
            <span>Frame</span>
            <Segmented value={item.frame ? 'wood' : 'soft'} options={['soft', 'wood'] as const} labels={{ soft: 'Upholstered', wood: 'Wooden' }}
              onChange={(v) => ei((i) => { if (v === 'wood') i.frame = i.frame ?? '#8b5e3c'; else delete i.frame })} />
          </div>
          {item.frame && <Swatches label="Frame colour" value={item.frame} colors={WOOD_COLORS} onChange={(v) => ei((i) => { i.frame = v })} />}
        </>
      )}
      <div className="field">
        <span>Finish</span>
        <Segmented value={item.material} options={MATERIALS} onChange={(v) => ei((i) => { i.material = v })} />
      </div>
      <div className="row">
        <button onClick={() => actions.duplicate()}>Duplicate</button>
        <button className="danger" onClick={() => actions.remove()}>Delete</button>
      </div>
    </section>
  )
}

function LightInspector({ light }: { light: Light }) {
  const el = (fn: (l: Light) => void) => edit((p) => p.lights, light.id, fn)
  return (
    <section className="inspector">
      <div className="head">
        <strong className="title">{light.kind === 'ceiling' ? 'Ceiling light' : 'Lamp'}</strong>
        <button className="icon" title="Close (Esc)" onClick={() => useStore.getState().select(null)}>×</button>
      </div>
      <div className="cols3">
        <Num label="X" min={-100000} max={100000} value={light.pos.x} onChange={(v) => el((l) => { l.pos.x = v })} />
        <Num label="Z" min={-100000} max={100000} value={light.pos.z} onChange={(v) => el((l) => { l.pos.z = v })} />
        <Num label="Height" min={10} max={2000} value={light.pos.y} onChange={(v) => el((l) => { l.pos.y = v })} />
      </div>
      <Slider label="Brightness" min={0} max={30} step={0.5} value={light.intensity} onChange={(v) => el((l) => { l.intensity = v })} />
      <Swatches label="Light color" value={light.color} colors={LIGHT_COLORS} onChange={(v) => el((l) => { l.color = v })} />
      <div className="row">
        <button onClick={() => actions.duplicate()}>Duplicate</button>
        <button className="danger" onClick={() => actions.remove()}>Delete</button>
      </div>
    </section>
  )
}

function LightsTab({ project }: { project: Project }) {
  const select = useStore((s) => s.select)
  const selected = useStore((s) => s.selected)
  return (
    <section>
      <h3>Room lights</h3>
      <div className="row">
        {(['ceiling', 'lamp'] as const).map((kind) => (
          <button key={kind} className="add" onClick={() => {
            const room = spawnRoom(project), c = spawn(project)
            const h = room?.height ?? 2.7
            const l = { id: uid(), kind, pos: { x: c.x, y: kind === 'ceiling' ? h - 0.1 : 1.5, z: c.z }, color: '#fff1dc', intensity: kind === 'ceiling' ? 6 : 3, ...onFloor(room) }
            update((p) => { p.lights.push(l) })
            select({ kind: 'light', id: l.id })
          }}>+ {kind === 'ceiling' ? 'Ceiling light' : 'Floor lamp'}</button>
        ))}
      </div>
      <div className="rows">
        {project.lights.map((l) => {
          const room = project.rooms.find((r) => levelOf(r) === levelOf(l) && inRoom(r, l.pos))
          return (
            <button key={l.id} className={'rowbtn' + (selected?.id === l.id ? ' on' : '')} onClick={() => select({ kind: 'light', id: l.id })}>
              <span className="dot" style={{ background: l.color }} />
              {l.kind === 'ceiling' ? 'Ceiling light' : 'Floor lamp'}
              <em>{room ? room.name : 'outside the rooms'}</em>
            </button>
          )
        })}
      </div>
      <h3>Sunlight</h3>
      <Slider label="Direction" min={0} max={360} value={project.sun.azimuth} unit="°" onChange={(v) => update((p) => { p.sun.azimuth = v })} />
      <Slider label="Height in sky" min={5} max={90} value={project.sun.elevation} unit="°" onChange={(v) => update((p) => { p.sun.elevation = v })} />
      <Slider label="Strength" min={0} max={5} step={0.1} value={project.sun.intensity} onChange={(v) => update((p) => { p.sun.intensity = v })} />
    </section>
  )
}
