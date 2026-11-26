import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { emptyProject, levelsOf } from '../model'
import { cloudState, downloadProject, flushCloud, pickProjectFile, saveNow, serialize } from '../persist'
import { ask, toast } from './Dialog'
import { HelpMenu } from './Tour'
import { DEMO, useStore, ViewName, WallMode } from '../store'
import { PALETTES, paletteById } from '../themes'
import { Segmented } from './fields'
import { Icon } from '../scene/ItemMesh'
import { account } from '../auth/account'

/** Start drawing a room: the pen works on the 2D plan, so the plan opens first. */
export function startDrawing() {
  const s = useStore.getState()
  if (s.view.name !== 'plan') s.setView('plan')
  s.select(null)
  s.set({ drawing: [], drawKind: 'room', placing: null, tab: 'room' })
}

/** New: after a clear question, the plan you have now goes (Undo brings it back) and an empty one waits for its first room. */
export async function newPlan() {
  const go = await ask({
    title: 'Leave this plan and start a new one?',
    body: 'Your current plan is deleted from this browser and your account. Download a copy first if you want to keep it.',
    yes: 'Delete this plan', no: 'Cancel', danger: true,
  })
  if (!go) return
  const s = useStore.getState()
  // a last copy on this device, in case "delete" was a slip after the tab is closed and Undo is gone
  try { localStorage.setItem('room-planner:before-new', serialize(s.project)) } catch { /* storage full or blocked */ }
  s.replace(emptyProject())
  s.set({ level: 0 })
  startDrawing()
}

export function Toolbar({ saved }: { saved: boolean }) {
  const s = useStore()
  return (
    <header className="toolbar">
      <a className="brand" href="./" title="Back to the home page">
        <span className="logo-mark" aria-hidden="true" />
        Archly
      </a>
      {/* the demo is a look around, not a way past the login: nothing in it opens, saves or keeps */}
      {DEMO ? (
        <div className="group">
          <span className="demo-tag wide">Demo, nothing is saved</span>
          <a className="ghost demo-cta" href="login.html?mode=signup" target="_top"><span className="wide">Sign up to plan your own</span><span className="narrow">Sign up free</span></a>
        </div>
      ) : (
        <div className="group">
          <button className="ghost" onClick={newPlan} title="Start again with an empty plan">New</button>
          <button className="ghost" title="Open a plan saved on this computer" onClick={() => pickProjectFile().then(async (p) => {
            if (await ask({ title: `Open “${p.name || 'this file'}”?`, body: 'It takes the place of the plan you have now. Undo brings that one back.', yes: 'Open it' })) s.replace(p)
          }).catch((e) => toast(e.message))}><span className="wide">Open file</span><span className="narrow">Open</span></button>
          <button className="ghost" title="Save to your Archly account, so it is there on any device" onClick={() => saveNow(s.project).then((ok) => toast(ok ? 'Saved to your account' : 'Saved on this device. Your account will get it once you are back online.'))}>Save</button>
          <button className="ghost icon" title="Download a copy to this computer" aria-label="Download a copy" onClick={() => downloadProject(s.project)}><Icon d="M10 3v10m-4-4 4 4 4-4M4 16h12" /></button>
          <SaveState saved={saved} />
        </div>
      )}
      <div className="group group--center">
        <Segmented<ViewName>
          value={s.view.name}
          options={['plan', 'corner', 'eye', 'walk']}
          labels={{ plan: '2D plan', corner: '3D', eye: 'Eye level', walk: 'Walk' }}
          onChange={(v) => s.setView(v)}
        />
        {s.view.name !== 'walk' && <FloorPicker />}
        {s.view.name === 'corner' && (
          <Segmented<WallMode>
            value={s.wallMode}
            options={['up', 'cutaway', 'down']}
            labels={{ up: <><span className="wide">Walls up</span><span className="narrow">Up</span></>, cutaway: 'Cutaway', down: <><span className="wide">Walls down</span><span className="narrow">Down</span></> }}
            onChange={(v) => s.set({ wallMode: v })}
          />
        )}
        <button className={'draw' + (s.drawing || s.placing ? ' on' : '')} onClick={() => (s.drawing || s.placing ? s.set({ drawing: null, placing: null }) : startDrawing())} aria-pressed={!!(s.drawing || s.placing)} title="Draw rooms and corridors, and put in doors and windows">
          <Icon d="M4 16 14 6l2 2L6 18H4zM12 8l2 2" /> {s.drawing || s.placing ? 'Stop drawing' : <><span className="wide">Draw a room</span><span className="narrow">Draw</span></>}
        </button>
      </div>
      <div className="group">
        <button className="ghost icon" onClick={s.undo} disabled={!s.past.length} aria-label="Undo" title="Undo (Ctrl+Z)"><Icon d="M7 5 3 9l4 4M3 9h9a5 5 0 0 1 0 10h-2" /></button>
        <button className="ghost icon" onClick={s.redo} disabled={!s.future.length} aria-label="Redo" title="Redo (Ctrl+Y)"><Icon d="m13 5 4 4-4 4M17 9H8a5 5 0 0 0 0 10h2" /></button>
        {/* an icon on each, so the toggles say what they do when a narrow bar drops their words */}
        <button className="toggle" aria-pressed={s.showLabels} aria-label="Sizes" title="Show wall lengths and room names" onClick={() => s.set({ showLabels: !s.showLabels })}>
          <Icon d="M2 7h16v6H2zM5 7v3M8 7v2M11 7v3M14 7v2" /> <span>Sizes</span>
        </button>
        <button className="toggle" aria-pressed={s.quality === 'high'} aria-label="Soft shadows" title="Soft shading in corners and under furniture. Turn off on a slow laptop." onClick={() => s.set({ quality: s.quality === 'high' ? 'fast' : 'high' })}>
          <Icon d="M10 3a7 7 0 1 0 0 14zM10 3a7 7 0 0 1 0 14" /> <span>Soft shadows</span>
        </button>
        <PalettePicker />
        {!DEMO && <HelpMenu />}
        <AccountButton />
      </div>
    </header>
  )
}

/** Where your latest change is, in plain words: only here, on its way, or in your account. */
function SaveState({ saved }: { saved: boolean }) {
  const cloud = useSyncExternalStore(cloudState.subscribe, cloudState.get)
  const [text, cls] = !saved ? ['Not saved', 'saved off']
    : cloud === 'saving' ? ['Saving…', 'saved']
    : cloud === 'offline' ? ['Saved on this device', 'saved off']
    : cloud === 'saved' ? ['Saved to your account', 'saved'] : ['Saved', 'saved']
  return <span className={cls} role="status" title={cloud === 'offline' ? 'Your account gets it once you are back online' : undefined}>{text}</span>
}

export const floorName = (k: number) => (k === 0 ? 'Ground' : `Floor ${k}`)

/** Which floor you are working on, and a way to start the next one up. Switching floors re-aims the view. */
function FloorPicker() {
  const rooms = useStore((s) => s.project.rooms)
  const level = useStore((s) => s.level)
  const floors = [...new Set([...levelsOf(rooms), level])].sort((a, b) => a - b)
  const go = (k: number) => {
    const s = useStore.getState()
    s.select(null)
    s.set({ level: k, drawing: null })
    s.setView(s.view.name) // aim the camera at that floor
  }
  return (
    <div className="floors" role="group" aria-label="Floor">
      <Segmented value={String(level)} options={floors.map(String)} labels={Object.fromEntries(floors.map((k) => [String(k), <span key={k} title={floorName(k)}><span className="wide">{floorName(k)}</span><span className="narrow">{k === 0 ? 'G' : k}</span></span>]))} onChange={(v) => go(+v)} />
      {floors.length < 10 && (
        <button className="ghost icon" title="Start the floor above" aria-label="Add a floor above" onClick={() => { go(Math.max(...floors) + 1); useStore.getState().set({ tab: 'room' }) }}>
          <Icon d="M10 4v12M4 10h12" />
        </button>
      )}
    </div>
  )
}

/** Who is logged in, as their initial; a click offers to log out. Not shown in the demo. */
function AccountButton() {
  const me = account.session()
  if (!me) return null
  const who = me.email
  return (
    <button className="ghost avatar" title={`Logged in as ${who}. Click to log out.`} aria-label={`Log out of ${who}`}
      onClick={async () => { if (await ask({ title: 'Log out?', body: `You are logged in as ${who}. Your plan is saved to your account.`, yes: 'Log out' })) void flushCloud().then(() => account.signOut()).then(() => location.assign('./')) }}>
      {me.email[0].toUpperCase()}
    </button>
  )
}

/** The colour combos. Opens from its button; Escape or a click outside closes it. */
export function PalettePicker() {
  const palette = useStore((s) => s.palette)
  const setPalette = useStore((s) => s.setPalette)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const current = paletteById(palette)

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', close) }
  }, [open])

  return (
    <div className="picker" ref={root}>
      <button className="picker__btn" aria-expanded={open} aria-haspopup="listbox" onClick={() => setOpen(!open)} title={`Colours: ${current.name}`}>
        <Dots colors={current.colors} />
        <b className="wide">Colours</b>
      </button>
      <div className="picker__pop" data-open={open} role="listbox" aria-label="Colour combos">
        <p className="picker__head">Colour combos <span>The first two are the main colours, the third adds the salt.</span></p>
        {PALETTES.map((p, i) => (
          <button key={p.id} role="option" aria-selected={p.id === palette} className="picker__row" onClick={() => setPalette(p.id)}>
            <span className="picker__n">{i + 1}</span>
            <Swatch colors={p.colors} />
            <span className="picker__name">{p.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

const Dots = ({ colors }: { colors: string[] }) => (
  <span className="dots" aria-hidden="true">{colors.map((c, i) => <i key={i} style={{ background: c }} />)}</span>
)

/** A combo as it is used: two big main colours side by side and the accent as a small chip. */
const Swatch = ({ colors }: { colors: string[] }) => (
  <span className="swatch3" aria-hidden="true">
    <i style={{ background: colors[0] }} /><i style={{ background: colors[1] }} /><b style={{ background: colors[2] }} />
  </span>
)
