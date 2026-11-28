import { useState } from 'react'
import { bounds, copyFloorUp, FLOOR_STYLES, freeSpot, HINGES, levelOf, newRoom, roomBeside, Opening, Project, PRESETS, Room, roomArea, uid, wallPoints, WallSeg } from '../model'
import { actions, useStore } from '../store'
import { CEILING_COLORS, FLOOR_COLORS, Num, Segmented, Swatches, Text, WALL_COLORS } from './fields'
import { startDrawing } from './Toolbar'
import { Icon } from '../scene/ItemMesh'
import { edit, update } from './Panel'

/** A room's outline as an SVG path, its corners fitted into the box, and where each wall's middle is. */
function outline(room: { walls: WallSeg[]; heading?: number }, w: number, h: number, pad = 10) {
  const pts = wallPoints(room).pts.slice(0, -1)
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs)
  const k = Math.min((w - pad * 2) / (maxX - minX || 1), (h - pad * 2) / (maxZ - minZ || 1))
  const ox = (w - (maxX - minX) * k) / 2, oz = (h - (maxZ - minZ) * k) / 2
  const map = (p: { x: number; z: number }) => [ox + (p.x - minX) * k, oz + (p.z - minZ) * k]
  const xy = pts.map(map)
  return {
    d: 'M' + xy.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z',
    mids: xy.map(([x, y], i) => { const [x2, y2] = xy[(i + 1) % xy.length]; return [(x + x2) / 2, (y + y2) / 2] }),
    seg: (i: number) => { const [x, y] = xy[i], [x2, y2] = xy[(i + 1) % xy.length]; return `M${x} ${y}L${x2} ${y2}` },
    size: { w: maxX - minX, d: maxZ - minZ },
  }
}

export const Thumb = ({ room, size = 44 }: { room: Room; size?: number }) => {
  const o = outline(room, size, size, 5)
  return (
    <svg className="thumb" viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
      <path d={o.d} fill={room.floorColor} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

const SHAPE_ICONS: Record<string, string> = {
  Rectangle: 'M5 8h22v16H5z',
  'L-shape': 'M5 6h22v10H15v10H5z',
  'U-shape': 'M5 6h22v20h-7V14h-8v12H5z',
}

export function RoomsTab({ project }: { project: Project }) {
  const selected = useStore((s) => s.selected)
  const drawing = useStore((s) => !!s.drawing)
  const select = useStore((s) => s.select)
  const level = useStore((s) => s.level)
  const room = selected?.kind === 'room' ? project.rooms.find((r) => r.id === selected.id) : undefined
  // the list shows the floor being worked on; the floor switcher in the bar goes to the others
  const here = project.rooms.filter((r) => levelOf(r) === level)
  const total = here.reduce((a, r) => a + roomArea(r), 0)
  const below = project.rooms.filter((r) => levelOf(r) === level - 1)

  const addPreset = (k: string) => {
    const b = bounds({ ...project, rooms: here.length ? here : project.rooms })
    const r = { ...newRoom(`Room ${project.rooms.length + 1}`, here.length ? { x: b.maxX + 0.6, z: b.minZ } : { x: b.minX === -2 ? 0 : b.minX, z: b.minZ === -2 ? 0 : b.minZ }), walls: structuredClone(PRESETS[k]), ...(level ? { level } : {}) }
    update((p) => { p.rooms.push(r) })
    select({ kind: 'room', id: r.id })
  }

  return (
    <>
      <section className="rooms">
        <div className="rooms__head">
          <h3>{level ? `Rooms on floor ${level}` : 'Your rooms'}</h3>
          <span>{here.length} {here.length === 1 ? 'room' : 'rooms'} · {total.toFixed(1)} m²</span>
        </div>
        {/* a new floor starts from the walls of the one below, or from scratch with the pen */}
        {!here.length && below.length > 0 && !drawing && (
          <div className="newfloor">
            <b>Floor {level} is empty</b>
            <span>Most upper floors stand on the walls below. Start from those, then change what differs.</span>
            <button className="primary" onClick={() => { const up = copyFloorUp(project.rooms, level - 1); update((p) => { p.rooms.push(...up) }); if (up[0]) select({ kind: 'room', id: up[0].id }) }}>
              Copy the {below.length} {below.length === 1 ? 'room' : 'rooms'} below
            </button>
          </div>
        )}
        {/* with a room open, the list folds into a row of chips so its editor sits right under them */}
        {room && !drawing ? (
          <div className="roomchips" role="tablist" aria-label="Switch room">
            <button className="roomchip roomchip--all" onClick={() => select(null)} title="Back to all rooms">All rooms</button>
            {here.map((r) => (
              <button key={r.id} role="tab" aria-selected={r.id === room.id} className={'roomchip' + (r.id === room.id ? ' on' : '')} onClick={() => select({ kind: 'room', id: r.id })}>
                <Thumb room={r} size={22} />{r.name}
              </button>
            ))}
          </div>
        ) : <>
        <button className={'drawcta' + (drawing ? ' on' : '')} onClick={() => (drawing ? useStore.getState().set({ drawing: null }) : startDrawing())}>
          <span className="drawcta__icon"><Icon d="M4 16 14 6l2 2L6 18H4zM12 8l2 2" /></span>
          <span className="drawcta__text">
            <b>{drawing ? 'Drawing… click the first corner to finish' : 'Draw a room'}</b>
            <small>{drawing ? 'Esc stops, Backspace removes a corner' : 'Click its inside corners on the 2D plan, or type each length'}</small>
          </span>
        </button>
        <div className="quickadd">
          <span>Or add</span>
          {Object.keys(PRESETS).map((k) => (
            <button key={k} className="quickadd__btn" onClick={() => addPreset(k)} title={`Add a ${k.toLowerCase()} room`}>
              <svg viewBox="0 0 32 32" aria-hidden="true"><path d={SHAPE_ICONS[k]} /></svg>{k}
            </button>
          ))}
        </div>
        <div className="roomcards">
          {here.map((r) => {
            const o = outline(r, 10, 10)
            return (
              <button key={r.id} className={'roomcard' + (room?.id === r.id ? ' on' : '')} onClick={() => select({ kind: 'room', id: r.id })}>
                <Thumb room={r} />
                <span className="roomcard__text">
                  <b>{r.name}</b>
                  <small>{roomArea(r).toFixed(1)} m² · {Math.round(o.size.w * 100)} × {Math.round(o.size.d * 100)} cm</small>
                </span>
              </button>
            )
          })}
        </div>
        </>}
      </section>
      {room ? <RoomEditor room={room} canDelete /> : (
        <section><p className="hint">Select a room to change its walls, colours, doors and windows. On the 2D plan you can also click a room's floor, then drag it into place.</p></section>
      )}
      <section>
        <Text label="Project name" value={project.name} onChange={(v) => update((p) => { p.name = v })} />
      </section>
    </>
  )
}

function RoomEditor({ room, canDelete }: { room: Room; canDelete: boolean }) {
  const { gap } = wallPoints(room)
  const er = (fn: (r: Room) => void) => edit((p) => p.rooms, room.id, fn)
  const [hover, setHover] = useState<number | null>(null)
  const o = outline(room, 300, 170, 26)
  const [wallPick, setWallPick] = useState('any')
  const [full, setFull] = useState('')
  const [fresh, setFresh] = useState<string | null>(null)
  // a new door or window goes where it fits, never on top of another one; the newest card shows first
  const addOpening = (kind: 'door' | 'window') => {
    const width = kind === 'door' ? 0.9 : 1.2
    const only = wallPick === 'any' ? undefined : +wallPick
    const at = freeSpot(room, width, only, useStore.getState().project.rooms)
    if (!at) { setFull(`There's no clear ${width * 100} cm left on ${only === undefined ? 'any wall' : `wall ${only + 1}`}. Make a wall longer, or narrow or move another opening.`); return }
    const id = uid()
    er((r) => { r.openings.push(kind === 'door'
      ? { id, ...at, kind, width, height: 2.1, sill: 0, hinge: 'left' }
      : { id, ...at, kind, width, height: 1.2, sill: 0.9 }) })
    setFull(''); setFresh(id); setHover(at.wallIndex)
  }

  return (
    <>
      <section className="roomed">
        <div className="roomed__title">
          <input className="title" maxLength={120} value={room.name} onChange={(e) => er((r) => { r.name = e.target.value })} aria-label="Room name" />
          <span className="roomed__area">{roomArea(room).toFixed(1)} m²</span>
        </div>
        <div className="roomed__actions">
          <button onClick={() => actions.rotate(-90)} title="Turn 90° (R)"><Icon d="M16 9a6 6 0 1 0-1.8 4.3M16 9V5m0 4h-4" /> Turn 90°</button>
          <button onClick={() => actions.duplicate()}><Icon d="M7 7h9v9H7zM4 13V4h9" /> Copy</button>
          {canDelete && <button className="danger" title="Deletes the room and the furniture in it" onClick={() => actions.remove()}><Icon d="M4 6h12M8 6V4h4v2m-6 0 1 10h6l1-10" /> Delete</button>}
        </div>

        {/* the room's shape with its walls numbered; the row under the pointer lights its wall */}
        <svg className="shape" viewBox="0 0 300 170" role="img" aria-label={`The shape of ${room.name}, with its ${room.walls.length} walls numbered`}>
          <path d={o.d} className="shape__floor" style={{ fill: room.floorColor }} />
          <path d={o.d} className="shape__wall" />
          {hover !== null && <path d={o.seg(hover)} className="shape__hot" />}
          {o.mids.map(([x, y], i) => (
            <g key={i} className={'shape__num' + (hover === i ? ' on' : '')}>
              <circle cx={x} cy={y} r="10" /><text x={x} y={y + 4}>{i + 1}</text>
            </g>
          ))}
        </svg>

        <div className="walllist" onPointerLeave={() => setHover(null)}>
          <div className="walllist__head"><span>Wall</span><span>Length</span><span>Then turn</span><span /><span /></div>
          {room.walls.map((w, i) => (
            <div key={i} className={'wallrow' + (hover === i ? ' on' : '')} onPointerEnter={() => setHover(i)} onFocus={() => setHover(i)}>
              <span className="wallrow__n">{i + 1}</span>
              <Num label="" value={w.length} min={1} max={20000} onChange={(v) => er((r) => { r.walls[i].length = v })} />
              <Num label="" value={w.turn} scale={1} unit="°" min={-180} max={180} onChange={(v) => er((r) => { r.walls[i].turn = v })} />
              <button className="icon" title={`Add a room on the other side of wall ${i + 1}`} aria-label={`Add a room beside wall ${i + 1}`} onClick={() => {
                const s = useStore.getState(), next = { ...roomBeside(room, i, 3, `Room ${s.project.rooms.length + 1}`), ...(room.level ? { level: room.level } : {}) }
                update((p) => { p.rooms.push(next) })
                s.select({ kind: 'room', id: next.id })
              }}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 3h6v10H2zM10 3h4v10h-4M12 6v4M10 8h4" /></svg>
              </button>
              <button className="icon" title="Remove this wall" aria-label={`Remove wall ${i + 1}`} disabled={room.walls.length <= 3} onClick={() => er((r) => {
                r.walls.splice(i, 1)
                r.openings = r.openings.filter((o) => o.wallIndex !== i).map((o) => (o.wallIndex > i ? { ...o, wallIndex: o.wallIndex - 1 } : o))
              })}>×</button>
            </div>
          ))}
          <button className="add" onClick={() => er((r) => { r.walls.push({ length: 1, turn: 90 }) })}>+ Add a wall</button>
        </div>
        {gap > 0.005 && <p className="warn">The walls don't meet: the last wall ends {Math.round(gap * 100)} cm from the start. Check the lengths and turns.</p>}
        <div className="row presets">
          <span className="hint">Start again as</span>
          {Object.keys(PRESETS).map((k) => (
            <button key={k} onClick={() => er((r) => { r.walls = structuredClone(PRESETS[k]); r.openings = [] })}>{k}</button>
          ))}
        </div>
      </section>

      <section>
        <h3>Doors and windows</h3>
        <div className="addopening">
          <button className="add" onClick={() => addOpening('door')}><span className="opening__icon door" aria-hidden="true" /> Add a door</button>
          <button className="add" onClick={() => addOpening('window')}><span className="opening__icon window" aria-hidden="true" /> Add a window</button>
          <label className="addopening__wall">
            <span>on</span>
            <select value={wallPick} onChange={(e) => setWallPick(e.target.value)} aria-label="Which wall to add it to">
              <option value="any">the freest wall</option>
              {room.walls.map((_, i) => <option key={i} value={i}>wall {i + 1}</option>)}
            </select>
          </label>
        </div>
        {full && <p className="warn">{full}</p>}
        {room.openings.length === 0 && <p className="hint">None yet. It goes in the middle of a clear stretch of wall; then slide it with "From corner".</p>}
        {[...room.openings].reverse().map((op) => <OpeningCard key={op.id} room={room} op={op} hover={setHover} fresh={op.id === fresh} />)}
      </section>

      <section>
        <h3>Size</h3>
        <div className="cols2">
          <Num label="Ceiling height" min={50} max={2000} value={room.height} onChange={(v) => er((r) => { r.height = v })} />
          <Num label="Wall thickness" min={1} max={100} value={room.wallThickness} onChange={(v) => er((r) => { r.wallThickness = v })} />
        </div>
      </section>

      <section>
        <h3>Look</h3>
        <div className="field">
          <span>Floor</span>
          <Segmented value={room.floorStyle} options={FLOOR_STYLES} onChange={(v) => er((r) => { r.floorStyle = v })} />
        </div>
        <Swatches label="Floor colour" value={room.floorColor} colors={FLOOR_COLORS} onChange={(v) => er((r) => { r.floorColor = v })} />
        <Swatches label="Wall colour" value={room.wallColor} colors={WALL_COLORS} onChange={(v) => er((r) => { r.wallColor = v })} />
        <Swatches label="Ceiling colour" value={room.ceilingColor ?? '#fbfaf7'} colors={CEILING_COLORS} onChange={(v) => er((r) => { r.ceilingColor = v })} />
      </section>

      <section>
        <h3>Placement</h3>
        <p className="hint">On the 2D plan, drag the room. It lines up with the rooms around it; hold Alt for no snapping.</p>
        <div className="cols3">
          <Num label="X" min={-100000} max={100000} value={room.origin.x} onChange={(v) => er((r) => { r.origin.x = v })} />
          <Num label="Z" min={-100000} max={100000} value={room.origin.z} onChange={(v) => er((r) => { r.origin.z = v })} />
          <Num label="Facing" scale={1} unit="°" min={-180} max={180} value={room.heading ?? 0} onChange={(v) => er((r) => { r.heading = v })} />
        </div>
      </section>
    </>
  )
}

function OpeningCard({ room, op, hover, fresh }: { room: Room; op: Opening; hover: (i: number | null) => void; fresh?: boolean }) {
  const eo = (fn: (x: Opening) => void) => edit((p) => p.rooms, room.id, (r) => { const x = r.openings.find((x) => x.id === op.id); if (x) fn(x) })
  return (
    <div className={'opening' + (fresh ? ' fresh' : '')} onPointerEnter={() => hover(op.wallIndex)} onPointerLeave={() => hover(null)}>
      <div className="row">
        <span className={'opening__icon ' + op.kind} aria-hidden="true" />
        <strong>{op.kind === 'door' ? 'Door' : 'Window'}</strong>
        <span className="hint">on wall</span>
        <select value={op.wallIndex} onChange={(e) => eo((x) => { x.wallIndex = +e.target.value })} aria-label="Which wall">
          {room.walls.map((_, i) => <option key={i} value={i}>{i + 1}</option>)}
        </select>
        <button className="icon push" title="Remove" aria-label={`Remove this ${op.kind}`} onClick={() => edit((p) => p.rooms, room.id, (r) => { r.openings = r.openings.filter((x) => x.id !== op.id) })}>×</button>
      </div>
      <div className={op.kind === 'window' ? 'cols2' : 'cols3'}>
        <Num label="From corner" min={0} max={20000} value={op.offset} onChange={(v) => eo((x) => { x.offset = v })} />
        <Num label="Width" min={5} max={5000} value={op.width} onChange={(v) => eo((x) => { x.width = v })} />
        <Num label="Height" min={5} max={2000} value={op.height} onChange={(v) => eo((x) => { x.height = v })} />
        {op.kind === 'window' && <Num label="Above floor" min={0} max={2000} value={op.sill} onChange={(v) => eo((x) => { x.sill = v })} />}
      </div>
      {op.kind === 'door' && (
        <div className="hinge">
          <span className="hint">Hinge, from inside</span>
          <Segmented value={op.hinge ?? 'left'} options={HINGES} onChange={(v) => eo((x) => { x.hinge = v })} labels={{ double: 'Double', sliding: 'Slide', none: 'None' }} />
        </div>
      )}
    </div>
  )
}
