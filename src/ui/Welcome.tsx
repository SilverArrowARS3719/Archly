import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Archie } from '../Archie'
import { account } from '../auth/account'
import { levelOf } from '../model'
import { DEMO, useStore } from '../store'
import { nameNextRoom } from '../scene/DrawTool'
import { pickTool } from './DrawBar'
import { cloudState, saveNow } from '../persist'
import { toast } from './Dialog'

const store = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window: asked again next visit */ } },
}
const welcomedKey = () => `archly:welcomed:${account.session()?.id ?? 'local'}`

// ---------- the welcome steps, the first time an account opens the planner ----------

type Step = { say: string; ask?: string; key?: 'plan' | 'room' | 'sizes'; options?: string[] }
const STEPS: Step[] = [
  { say: 'Hi, I’m Archie! I’ll help you plan your home, room by room, to the centimetre.' },
  { say: 'First things first.', ask: 'What are you planning?', key: 'plan', options: ['A whole home', 'One room', 'A renovation', 'Just looking around'] },
  { say: 'Nice. Let’s start small.', ask: 'Which room do you want to draw first?', key: 'room', options: ['Living room', 'Bedroom', 'Kitchen', 'Bathroom', 'Home office', 'Something else'] },
  { say: 'Good to know.', ask: 'Do you know your room sizes?', key: 'sizes', options: ['Yes, I measured them', 'Roughly', 'Not yet'] },
  { say: 'Here’s how it works.' },
]
const HOW = [
  ['Click each corner', 'Click where the corners of the room are. Click the first one again to close it.'],
  ['Type exact walls', 'Type a length, like 350, and press Enter for a wall exactly 350 cm long.'],
  ['Doors come next', 'When a room closes, the pen turns into the door tool: click a wall and the door is in.'],
  ['Then furnish it', 'Pick furniture on the right, choose its room and drag it where you want. Then see it in 3D, or walk through it.'],
]

const sizeSay = (a?: string) => a === 'Yes, I measured them' ? 'Perfect: type each wall’s length while drawing and it comes out exact. Here’s how it works.'
  : a === 'Not yet' ? 'No problem: sketch it roughly now, and change any wall’s length later in the Rooms tab. Here’s how it works.'
  : 'Snap keeps rough sizes neat, and you can fix any wall later. Here’s how it works.'

/** Duolingo-style welcome: one question a screen, big answers, a progress bar, Archie talking you through. */
export function Welcome() {
  const [open, setOpen] = useState(() => !DEMO && !!account.session() && !store.get(welcomedKey()))
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  if (!open) return null
  const step = STEPS[i], last = i === STEPS.length - 1
  const picked = step.key ? answers[step.key] : 'ok'
  const room = answers.room && answers.room !== 'Something else' ? answers.room : null

  const finish = (draw: boolean) => {
    store.set(welcomedKey(), '1')
    setOpen(false)
    window.dispatchEvent(new Event('archly:welcomed')) // the guide to your first plan takes over
    const s = useStore.getState()
    if (!draw || s.project.rooms.some((r) => levelOf(r) === s.level)) return
    nameNextRoom(room)
    pickTool('room')
  }

  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-q">
      <div className="welcome__top">
        <button className="welcome__x" aria-label="Skip the welcome" onClick={() => finish(false)}>×</button>
        <div className="welcome__bar" aria-hidden="true"><i style={{ width: `${((i + 1) / STEPS.length) * 100}%` }} /></div>
      </div>
      <div className={'welcome__body' + (i === 0 ? ' is-intro' : '')} key={i}>
        <div className="welcome__archie">
          <Archie />
          <p className="welcome__bubble">{last ? sizeSay(answers.sizes) : step.say}</p>
        </div>
        {step.ask && <h1 id="welcome-q">{step.ask}</h1>}
        {!step.ask && <h1 id="welcome-q" className="sr-only">{step.say}</h1>}
        {step.options && (
          <div className="welcome__options" role="radiogroup" aria-labelledby="welcome-q">
            {step.options.map((o) => (
              <button key={o} role="radio" aria-checked={picked === o} className={picked === o ? 'is-on' : ''} onClick={() => setAnswers({ ...answers, [step.key!]: o })}>{o}</button>
            ))}
          </div>
        )}
        {last && (
          <ol className="welcome__how">
            {HOW.map(([h, p], k) => <li key={h}><b>{k + 1}</b><div><strong>{h}</strong><span>{p}</span></div></li>)}
          </ol>
        )}
      </div>
      <div className="welcome__foot">
        <button className="welcome__go" disabled={!picked} onClick={() => (last ? finish(true) : setI(i + 1))}>
          {last ? `Start drawing ${room ? `my ${room.toLowerCase()}` : 'a room'}` : 'Continue'}
        </button>
      </div>
    </div>
  )
}

// ---------- an empty floor ----------

/** No rooms on this floor yet: one clear way to begin instead of a blank grid. */
export function EmptyFloor() {
  const empty = useStore((s) => !s.project.rooms.some((r) => levelOf(r) === s.level))
  const busy = useStore((s) => !!s.drawing || !!s.placing || s.view.name === 'walk')
  if (!empty || busy || DEMO) return null
  return (
    <div className="emptyfloor">
      <Archie className="emptyfloor__archie" />
      <h2>Start drawing a room</h2>
      <p>Click its corners on the plan, or type each wall’s length for exact sizes.</p>
      <div className="emptyfloor__row">
        <button className="primary" onClick={() => pickTool('room')}>Start drawing a room</button>
        <button onClick={() => pickTool('corridor')}>Draw a corridor</button>
      </div>
    </div>
  )
}

// ---------- Archie's tips ----------

const TIPS_OFF = 'archly:tips-off'
const TIPS: { when?: 'empty' | 'rooms'; text: string }[] = [
  { when: 'empty', text: 'Draw your rooms first, then add doors with “Choose door”. Furniture comes last.' },
  { when: 'empty', text: 'While drawing, type a number like 420 and press Enter: the wall is exactly 420 cm.' },
  { text: 'Hold Shift while drawing to put a corner exactly where you click, with no snapping.' },
  { when: 'rooms', text: 'Draw a corridor between rooms, then click its walls with “Choose door” to join them up.' },
  { when: 'rooms', text: 'Drag furniture from one room into another: it moves into whichever room you drop it in.' },
  { when: 'rooms', text: 'Select a room on the 2D plan and drag it: it snaps flush to the rooms beside it.' },
  { when: 'rooms', text: 'Try Walk: see your home at eye height, like you are standing in it.' },
  { when: 'rooms', text: 'Shift-click pieces of furniture to move or turn several together.' },
  { when: 'rooms', text: 'Q and E turn the selected piece 15°, R turns it 90°. Arrow keys nudge it 1 cm.' },
  { when: 'rooms', text: 'Leave about 90 cm free in front of a wardrobe and 75 cm beside a bed to walk past.' },
  { when: 'rooms', text: 'A sofa usually sits 40 to 50 cm from the coffee table: close enough to reach a cup.' },
  { when: 'rooms', text: 'Upstairs? Press + next to the floor picker to start the next floor, and add stairs from the panel.' },
  { text: 'Save puts your plan in your account, so it opens on any device you log in on.' },
  { text: 'Pick a different colour combo with the Colours button. Your rooms stay the same.' },
]

/** Archie pops up now and then with a useful tip; never while you are dragging, and only as often as useful. */
export function Tips() {
  const [tip, setTip] = useState<string | null>(null)
  const [off, setOff] = useState(() => DEMO || !!store.get(TIPS_OFF))
  useEffect(() => {
    if (off) return
    let n = 0, timer: ReturnType<typeof setTimeout>
    const next = (wait: number) => { timer = setTimeout(show, wait) }
    const show = () => {
      const s = useStore.getState()
      if (s.dragging || document.querySelector('.welcome, dialog[open]')) return next(8_000) // busy: try again soon
      const empty = !s.project.rooms.some((r) => levelOf(r) === s.level)
      const fit = TIPS.filter((t) => !t.when || t.when === (empty ? 'empty' : 'rooms'))
      setTip(fit[n++ % fit.length].text)
      next(150_000) // one every two and a half minutes
    }
    next(25_000)
    return () => clearTimeout(timer)
  }, [off])
  useEffect(() => { if (!tip) return; const t = setTimeout(() => setTip(null), 14_000); return () => clearTimeout(t) }, [tip])
  if (off || !tip) return null
  return (
    <aside className="tip" role="status" aria-live="polite">
      <Archie className="tip__archie" />
      <div className="tip__body">
        <b>Archie’s tip</b>
        <p>{tip}</p>
        <button className="tip__off" onClick={() => { store.set(TIPS_OFF, '1'); setOff(true) }}>No more tips</button>
      </div>
      <button className="tip__x" aria-label="Close the tip" onClick={() => setTip(null)}>×</button>
    </aside>
  )
}

// ---------- the guide to your first plan ----------

type GuideStep = { id: string; title: string; how: string; done: (s: ReturnType<typeof useStore.getState>) => boolean; show: () => void }
const hasOpening = (s: ReturnType<typeof useStore.getState>, k: 'door' | 'window') => s.project.rooms.some((r) => r.openings.some((o) => o.kind === k))
const needRoom = (f: () => void) => () => (useStore.getState().project.rooms.length ? f() : toast('Draw a room first: its walls are where doors and windows go.'))
const GUIDE: GuideStep[] = [
  { id: 'room', title: 'Draw your first room', how: 'Click its corners on the plan, or type each wall’s length.', done: (s) => s.project.rooms.length > 0, show: () => pickTool('room') },
  { id: 'door', title: 'Put in a door', how: 'Pick “Choose door”, then click a wall.', done: (s) => hasOpening(s, 'door'), show: needRoom(() => pickTool('door')) },
  { id: 'window', title: 'Add a window', how: 'Same as a door: pick Window, then click a wall.', done: (s) => hasOpening(s, 'window'), show: needRoom(() => pickTool('window')) },
  { id: 'furniture', title: 'Furnish it', how: 'Pick a piece in the Furniture tab, then the room it goes in.', done: (s) => s.project.items.length > 0, show: needRoom(() => { useStore.getState().set({ tab: 'furniture', drawing: null, placing: null }); toast('Pick a piece on the right, then choose its room.') }) },
  { id: '3d', title: 'See it in 3D', how: 'Drag to look around, scroll to zoom.', done: () => false, show: () => useStore.getState().setView('corner') },
  { id: 'walk', title: 'Walk through it', how: 'W A S D to walk, drag to look.', done: () => false, show: needRoom(() => useStore.getState().setView('walk')) },
  { id: 'save', title: 'Save it to your account', how: 'Then it opens on any device you log in on.', done: () => false, show: () => void saveNow(useStore.getState().project).then((ok) => toast(ok ? 'Saved to your account' : 'Saved on this device for now.')) },
]
const guideKey = () => `archly:guide:${account.session()?.id ?? 'local'}`
const readDone = (): string[] => { try { return JSON.parse(store.get(guideKey()) ?? '[]') } catch { return [] } }

/** Your first plan, one step at a time: each ticks itself off as you do it, and "Show me" starts it for you. */
export function Guide() {
  const [welcomed, setWelcomed] = useState(() => DEMO || !!store.get(welcomedKey()))
  const [done, setDone] = useState<string[]>(readDone)
  const [open, setOpen] = useState(true)
  const view = useStore((s) => s.view.name)
  const cloud = useSyncExternalStore(cloudState.subscribe, cloudState.get)
  const auto = useStore((s) => GUIDE.filter((g) => g.done(s)).map((g) => g.id).join(','))
  const first = useRef(true) // steps already done when the planner opens tick off quietly
  useEffect(() => { const on = () => setWelcomed(true); window.addEventListener('archly:welcomed', on); return () => window.removeEventListener('archly:welcomed', on) }, [])
  // what you have just done: views you visited and a save that reached the account count too
  useEffect(() => {
    if (DEMO || !account.session()) return // the demo and the logged-out planner keep no progress
    const now = new Set([...done, ...auto.split(',').filter(Boolean)])
    const rooms = useStore.getState().project.rooms.length > 0 // looking at an empty grid is not seeing your plan
    if (rooms && (view === 'corner' || view === 'eye')) now.add('3d')
    if (rooms && view === 'walk') now.add('walk')
    if (cloud === 'saved') now.add('save')
    const fresh = GUIDE.filter((g) => now.has(g.id) && !done.includes(g.id))
    if (!fresh.length) return
    const next = GUIDE.filter((g) => now.has(g.id)).map((g) => g.id)
    store.set(guideKey(), JSON.stringify(next))
    setDone(next)
    const left = GUIDE.length - next.length
    const coming = GUIDE.find((g) => !next.includes(g.id))
    if (welcomed && !first.current) toast(coming ? `✓ ${fresh[fresh.length - 1].title}. Next: ${coming.title[0].toLowerCase() + coming.title.slice(1)}. ${coming.how}` : 'That’s your first plan, start to finish. Archie is proud of you!')
  }, [auto, view, cloud])
  useEffect(() => { first.current = false }, [])
  if (DEMO || !welcomed || done.includes('hidden') || done.length >= GUIDE.length) return null
  const n = GUIDE.filter((g) => done.includes(g.id)).length
  const next = GUIDE.find((g) => !done.includes(g.id))
  return (
    <section className={'guide' + (open ? '' : ' is-closed')} aria-label="Your first plan">
      <button className="guide__head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Archie className="guide__archie" />
        <span><b>Your first plan</b><em>{n} of {GUIDE.length} done</em></span>
        <i className="guide__bar" aria-hidden="true"><i style={{ width: `${(n / GUIDE.length) * 100}%` }} /></i>
      </button>
      {open && (
        <>
          <ol className="guide__steps">
            {GUIDE.map((g) => {
              const ok = done.includes(g.id), now = g === next
              return (
                <li key={g.id} className={ok ? 'is-done' : now ? 'is-next' : ''}>
                  <span className="guide__tick" aria-hidden="true">{ok ? '✓' : ''}</span>
                  <div><strong>{g.title}</strong>{now && <span>{g.how}</span>}</div>
                  {now && <button className="primary" onClick={g.show}>Show me</button>}
                  {ok && <span className="sr-only">done</span>}
                </li>
              )
            })}
          </ol>
          <button className="guide__hide" onClick={() => { const v = [...done, 'hidden']; store.set(guideKey(), JSON.stringify(v)); setDone(v) }}>Hide the guide</button>
        </>
      )}
    </section>
  )
}