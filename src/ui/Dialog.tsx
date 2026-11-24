import { useEffect, useRef, useSyncExternalStore } from 'react'

// One question at a time (a real <dialog>: it holds focus, Escape cancels) and one short note at the foot of
// the screen. Anything in the planner can call ask() or toast(); <Overlays /> in the app shows them.

type Ask = { title: string; body: string; yes: string; no?: string; danger?: boolean; done: (ok: boolean) => void }
let current: Ask | null = null
let note: { text: string; n: number } | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f) }

/** Asks a yes/no question; resolves true for the main button. */
export function ask(q: Omit<Ask, 'done'>): Promise<boolean> {
  current?.done(false)
  return new Promise((done) => { current = { ...q, done: (ok) => { current = null; emit(); done(ok) } }; emit() })
}
/** A short note that fades after a few seconds. */
export function toast(text: string) { note = { text, n: Date.now() }; emit() }

export function Overlays() {
  const q = useSyncExternalStore(subscribe, () => current)
  const t = useSyncExternalStore(subscribe, () => note)
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (q && box.current && !box.current.open) box.current.showModal() }, [q])
  useEffect(() => { if (!t) return; const id = setTimeout(() => { note = null; emit() }, Math.min(9000, 2500 + t.text.length * 45)) /* long enough to read */; return () => clearTimeout(id) }, [t])
  return (
    <>
      {q && (
        <dialog ref={box} className="ask" aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); q.done(false) }}>
          <h2 id="ask-title">{q.title}</h2>
          <p>{q.body}</p>
          <div className="ask__row">
            <button type="button" onClick={() => q.done(false)} autoFocus>{q.no ?? 'Cancel'}</button>
            <button type="button" className={q.danger ? 'danger-fill' : 'primary'} onClick={() => q.done(true)}>{q.yes}</button>
          </div>
        </dialog>
      )}
      <div className={'note' + (t ? ' is-on' : '')} role="status" aria-live="polite">{t?.text}</div>
    </>
  )
}
