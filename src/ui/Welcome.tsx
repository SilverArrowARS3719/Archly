import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Archie } from '../Archie'
import { account, supabase } from '../auth/account'
import { levelOf } from '../model'
import { DEMO, useStore } from '../store'
import { touredKey } from './Tour'
import { pickTool } from './DrawBar'
import { cloudState, saveNow } from '../persist'
import { toast } from './Dialog'

const store = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window: asked again next visit */ } },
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
  useEffect(() => { const on = () => setOff(DEMO || !!store.get(TIPS_OFF)); window.addEventListener('archly:tips', on); return () => window.removeEventListener('archly:tips', on) }, []) // the Help menu's switch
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
      next(300_000) // one every five minutes: a quiet helper, not a nag
    }
    next(60_000)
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
  const [welcomed, setWelcomed] = useState(() => DEMO || !!store.get(touredKey()))
  const [done, setDone] = useState<string[]>(readDone)
  const [open, setOpen] = useState(true)
  const view = useStore((s) => s.view.name)
  const cloud = useSyncExternalStore(cloudState.subscribe, cloudState.get)
  const auto = useStore((s) => GUIDE.filter((g) => g.done(s)).map((g) => g.id).join(','))
  const first = useRef(true) // steps already done when the planner opens tick off quietly
  useEffect(() => { const on = () => setWelcomed(true); window.addEventListener('archly:toured', on); return () => window.removeEventListener('archly:toured', on) }, [])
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

// ---------- Archie asks how it is going ----------

const USED = 'archly:used-min', ASKED = 'archly:review-asked'
const DAY = 86_400_000

/** After about ten minutes of real use, and then at most once a fortnight, Archie asks for a rating and a word or
 *  two. Answers go to the account's feedback, nobody else's; "Not now" waits three days. Never in the demo. */
export function Review() {
  const [show, setShow] = useState(false)
  const [stars, setStars] = useState(0)
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(false)
  useEffect(() => {
    if (DEMO || !account.session()) return
    const tick = setInterval(() => {
      if (document.hidden) return
      const used = Number(store.get(USED) ?? 0) + 1
      store.set(USED, String(used))
      const asked = Number(store.get(ASKED) ?? 0)
      const s = useStore.getState()
      if (used >= 10 && Date.now() - asked > 14 * DAY && s.project.rooms.length && !s.dragging && !s.drawing && !document.querySelector('.tour, dialog[open]')) setShow(true)
    }, 60_000)
    return () => clearInterval(tick)
  }, [])
  if (!show) return null
  const later = (days: number) => { store.set(ASKED, String(Date.now() - (14 - days) * DAY)); setShow(false) }
  const send = async () => {
    store.set(ASKED, String(Date.now()))
    setSent(true)
    // shortcut: a missing table or no connection only loses this one answer; the thank-you shows either way
    await supabase.from('feedback').insert({ rating: stars, comment: note.trim().slice(0, 1000) || null }).then(() => {}, () => {})
    setTimeout(() => setShow(false), 2600)
  }
  return (
    <aside className="tip review" role="dialog" aria-label="How is Archly going?">
      <Archie className="tip__archie" />
      <div className="tip__body">
        {sent ? <p><b>Thank you!</b> That helps make Archly better.</p> : (
          <>
            <b>Archie asks</b>
            <p>How is Archly working for you?</p>
            <div className="stars" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={n <= stars ? 'on' : ''} onClick={() => setStars(n)}>★</button>)}
            </div>
            {stars > 0 && <textarea rows={2} maxLength={1000} placeholder={stars >= 4 ? 'What do you like most? (optional)' : 'What should be better? (optional)'} value={note} onChange={(e) => setNote(e.target.value)} />}
            <div className="review__row">
              <button className="tip__off" onClick={() => later(3)}>Not now</button>
              <button className="primary" disabled={!stars} onClick={send}>Send</button>
            </div>
          </>
        )}
      </div>
    </aside>
  )
}