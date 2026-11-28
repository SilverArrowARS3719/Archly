import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Archie } from '../Archie'
import { account } from '../auth/account'
import { DEMO, useStore } from '../store'
import { pickTool } from './DrawBar'

// The tour: the real planner, dimmed, with one part at a time lit up and Archie explaining it beside it. It starts by
// itself the first time an account opens the planner, and the Help button (?) plays it again whenever you like.

type Step = { at?: string; title: string; text: string; before?: () => void }
const s = () => useStore.getState()
const STEPS: Step[] = [
  { title: 'Hi, I’m Archie!', text: 'I’ll show you around the planner. Everything you see is the real thing, so nothing here is a mock-up. Use Next, or the arrow keys. Escape ends the tour.', before: () => { s().set({ drawing: null, placing: null }); s().select(null) } },
  { at: '.toolbar .group:nth-child(2)', title: 'Your plan', text: 'New starts an empty plan. Open file loads one from your computer. Save puts it in your Archly account, so it opens on any device. The arrow downloads a copy. The words beside them say where your latest change is.' },
  { at: '.group--center > .segmented:first-child', title: 'Four ways to look', text: '2D plan is the floor plan from above: draw and move rooms here. 3D shows the whole home. Eye level stands you in a room. Walk lets you stroll through it, like a game.', before: () => s().setView('corner') },
  { at: '.toolbar .floors', title: 'Floors', text: 'G is the ground floor. Press + to start the floor above, then add stairs from the furniture list. Floors above the one you are on are hidden, so you can see in.' },
  { at: '.group--center > .segmented:not(:first-child)', title: 'Walls up or down', text: 'In 3D, Cutaway lowers the walls nearest you so you can see inside. Up shows every wall, Down lowers them all.' },
  { at: '.toolbar .draw', title: 'Draw', text: 'Draw rooms by clicking their corners, or type a wall’s length and press Enter. The same bar draws corridors and puts in doors and windows: when a room closes, the next click on a wall adds its door.' },
  { at: '.toolbar button[aria-label=Undo], .toolbar button[aria-label=Redo]', title: 'Undo and redo', text: 'Changed your mind? Undo (Ctrl+Z) takes back the last change, Redo (Ctrl+Y) puts it back.' },
  { at: '.toolbar .toggle', title: 'Sizes and shading', text: 'Sizes shows wall lengths and room names. Soft shadows adds gentle shading in corners; turn it off if your computer feels slow.' },
  { at: '.toolbar .picker__btn', title: 'Colours', text: 'Three colour combos for the planner. Your rooms keep their own colours.' },
  { at: '.toolbar .help', title: 'Help, any time', text: 'This button plays the tour again, turns my tips on or off, and tells you more about me.' },
  { at: 'aside .tabs', title: 'The side panel', text: 'Furniture: pick a piece, choose its room, then drag it into place. Rooms: every wall’s exact length, doors, windows and colours. Lights: lamps and where the sun shines from.', before: () => s().set({ tab: 'furniture' }) },
  { at: 'aside.panel', title: 'Exact sizes', text: 'Select something and its sizes show here in centimetres. Type a number and it changes exactly: no dragging needed.', before: () => s().set({ tab: 'room' }) },
  { at: '.viewport', title: 'The view', text: 'Drag furniture to move it, even into another room. Drag empty space to look around, right-drag to slide, scroll to zoom. Double-click a piece to centre on it.', before: () => s().set({ tab: 'furniture' }) },
  { at: '.zoombar', title: 'Zoom and fit', text: '+ and − zoom in and out. Fit brings the whole plan back into view.' },
  { at: '.hintbar', title: 'The help line', text: 'This line always says what you can do right now, with the keys for it.' },
  { at: '.guide', title: 'Your first plan', text: 'Seven steps to a finished plan. They tick themselves off as you go, and Show me starts the next one for you.' },
  { title: 'That’s everything!', text: 'Start with a room: click its corners on the plan. Your first plan, top right, ticks off seven steps as you go, and I’ll pop up now and then with a tip.' },
]

let step = -1
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
export const startTour = () => { step = 0; STEPS[0].before?.(); emit() }
const go = (i: number) => { step = i; emit() }
const store = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* asked again next time */ } } }
export const touredKey = () => `archly:toured:${account.session()?.id ?? 'local'}`
const endTour = () => { step = -1; store.set(touredKey(), '1'); emit(); window.dispatchEvent(new Event('archly:toured')) }

type Box = { x: number; y: number; w: number; h: number }
/** Where the lit part is: the box round everything the step points at (several buttons make one box). */
function boxOf(sel: string): Box | null {
  const els = [...document.querySelectorAll(sel)].filter((e) => (e as HTMLElement).offsetParent !== null)
  if (!els.length) return null
  const r = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height)
  if (!r.length) return null
  const x = Math.min(...r.map((b) => b.left)), y = Math.min(...r.map((b) => b.top))
  return { x, y, w: Math.max(...r.map((b) => b.right)) - x, h: Math.max(...r.map((b) => b.bottom)) - y }
}

export function Tour() {
  const i = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => step)
  const [box, setBox] = useState<Box | null>(null)
  const pop = useRef<HTMLDivElement>(null)
  const [popH, setPopH] = useState(200)

  // the first time this account opens the planner, the tour starts by itself
  useEffect(() => { if (!DEMO && account.session() && !store.get(touredKey())) setTimeout(startTour, 900) }, [])

  useLayoutEffect(() => {
    if (i < 0) return
    const st = STEPS[i]
    let raf = 0
    const measure = () => {
      if (!st.at) return setBox(null)
      const b = boxOf(st.at)
      if (!b) return go(i + 1 < STEPS.length ? i + 1 : i) // that part is not on screen right now: on to the next
      setBox(b)
    }
    // the step's own setup (a view, a tab) draws first, then the part is measured
    raf = requestAnimationFrame(() => { raf = requestAnimationFrame(measure) })
    window.addEventListener('resize', measure)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', measure) }
  }, [i])
  useLayoutEffect(() => { if (pop.current) setPopH(pop.current.offsetHeight) }, [i, box])

  useEffect(() => {
    if (i < 0) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); endTour() }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next() }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [i])

  if (i < 0) return null
  const st = STEPS[i], last = i === STEPS.length - 1
  function next() { if (last) return endTour(); STEPS[i + 1].before?.(); go(i + 1) }
  function back() { if (i > 0) { STEPS[i - 1].before?.(); go(i - 1) } }

  // the explanation sits below the lit part when it fits, else above, else beside; always on screen
  const W = Math.min(360, innerWidth - 32), pad = 8
  let left = innerWidth / 2 - W / 2, top = innerHeight / 2 - popH / 2
  if (box) {
    const big = box.h > innerHeight * 0.55
    left = Math.min(innerWidth - W - 16, Math.max(16, box.x + box.w / 2 - W / 2))
    if (big) { left = box.x + box.w + 16 + W < innerWidth ? box.x + box.w + 16 : Math.max(16, box.x - W - 16); top = Math.max(16, box.y + 40) }
    else if (box.y + box.h + pad + 14 + popH < innerHeight) top = box.y + box.h + pad + 14
    else top = Math.max(16, box.y - pad - 14 - popH)
    if (big && box.w > innerWidth * 0.6) { left = innerWidth / 2 - W / 2; top = innerHeight / 2 - popH / 2 }
  }

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className={'tour__hole' + (box ? '' : ' is-none')} style={box ? { left: box.x - pad, top: box.y - pad, width: box.w + pad * 2, height: box.h + pad * 2 } : undefined} />
      <div className="tour__pop" ref={pop} style={{ left, top, width: W }} key={i}>
        <div className="tour__head">
          <Archie className="tour__archie" />
          <span className="tour__count">{i + 1} of {STEPS.length}</span>
        </div>
        <h2 id="tour-title">{st.title}</h2>
        <p>{st.text}</p>
        <div className="tour__row">
          {!last && <button className="tour__skip" onClick={endTour}>Skip tour</button>}
          <span className="tour__gap" />
          {i > 0 && <button onClick={back}>Back</button>}
          {last
            ? <button className="primary" autoFocus onClick={() => { endTour(); if (!s().project.rooms.length) pickTool('room') }}>{s().project.rooms.length ? 'Done' : 'Start drawing'}</button>
            : <button className="primary" autoFocus onClick={next}>Next</button>}
        </div>
      </div>
    </div>
  )
}

const TIPS_OFF = 'archly:tips-off'
/** The ? button: the tour again, Archie's tips on or off, and Archie's own page. */
export function HelpMenu() {
  const [open, setOpen] = useState(false)
  const [tipsOff, setTipsOff] = useState(() => !!store.get(TIPS_OFF))
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('pointerdown', close); window.addEventListener('keydown', close)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', close) }
  }, [open])
  return (
    <div className="picker" ref={root}>
      <button className="ghost icon help" aria-label="Help" title="Help: the tour, tips and Archie" aria-expanded={open} onClick={() => setOpen(!open)}>?</button>
      <div className="picker__pop helpmenu" data-open={open} role="menu">
        <button role="menuitem" onClick={() => { setOpen(false); startTour() }}><b>Take the tour</b><span>Every part of the planner, one at a time</span></button>
        <button role="menuitem" onClick={() => { const off = !tipsOff; off ? store.set(TIPS_OFF, '1') : localStorage.removeItem(TIPS_OFF); setTipsOff(off); window.dispatchEvent(new Event('archly:tips')) }}><b>{tipsOff ? 'Turn Archie’s tips on' : 'Turn Archie’s tips off'}</b><span>A useful tip every few minutes</span></button>
        <a role="menuitem" href="archie.html" target="_blank" rel="noopener"><b>Meet Archie</b><span>All about the planner’s mascot</span></a>
        <a role="menuitem" href="credits.html" target="_blank" rel="noopener"><b>Credits</b><span>Who made the 3D furniture</span></a>
      </div>
    </div>
  )
}
