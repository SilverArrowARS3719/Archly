import { useEffect, useLayoutEffect, useRef } from 'react'
import { sound } from './sound'

const STEP = 15 // degrees between two years on the drum
const CELL = 50 // px of arc per year at the front
const R = CELL / ((STEP * Math.PI) / 180) // the drum's radius, so a year at the front is one cell wide
const K = 110, DAMP = 2 * Math.sqrt(K) * 0.82 // a spring a touch under critical: it settles with a small give
const COAST = 0.3 // s: how far a flick carries, as velocity × this

/** The age picker: years on a drum that bends away from left to right. Drag it (it carries on with the
 *  flick and snaps onto a year), click any year, scroll, or use the arrow keys. Years further from the
 *  middle turn away, fade and blur. Drawn straight to the DOM every frame, so React never re-renders it
 *  while it spins. */
export function AgeWheel({ value, onChange, min, max }: { value: number; onChange: (v: number) => void; min: number; max: number }) {
  const n = max - min + 1
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const pos = useRef(value - min) // where the drum is, in years from `min` (fractional while moving)
  const vel = useRef(0) // years per second
  const target = useRef<number | null>(null)
  const shown = useRef(Math.round(pos.current))
  const raf = useRef(0)
  const drag = useRef<{ x: number; start: number; moved: boolean; samples: [number, number][]; year: number | null } | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const clampI = (i: number) => Math.max(0, Math.min(n - 1, i))

  const draw = () => {
    const p = pos.current
    items.current.forEach((el, i) => {
      if (!el) return
      const d = i - p, a = d * STEP
      if (Math.abs(a) > 84) { el.style.visibility = 'hidden'; return }
      const c = Math.cos((a * Math.PI) / 180)
      el.style.visibility = ''
      el.style.transform = `rotateY(${a}deg) translateZ(${R}px)`
      el.style.opacity = String(Math.pow(Math.max(0, c), 2.2))
      el.style.filter = Math.abs(d) < 0.5 ? 'none' : `blur(${Math.min(4, Math.abs(d) * 0.75).toFixed(2)}px)`
      el.classList.toggle('on', Math.round(p) === i)
    })
    const r = clampI(Math.round(p))
    if (r !== shown.current) { shown.current = r; sound.tick(); onChangeRef.current(min + r) }
  }

  const loop = (prev: number) => (now: number) => {
    const dt = Math.min(0.032, (now - prev) / 1000)
    if (!drag.current && target.current !== null) {
      const t = target.current
      vel.current += (-K * (pos.current - t) - DAMP * vel.current) * dt
      pos.current += vel.current * dt
      if (Math.abs(pos.current - t) < 0.0015 && Math.abs(vel.current) < 0.02) { pos.current = t; vel.current = 0; target.current = null }
    }
    draw()
    raf.current = drag.current || target.current !== null ? requestAnimationFrame(loop(now)) : 0
  }
  const run = () => { if (!raf.current) raf.current = requestAnimationFrame(loop(performance.now())) }
  const go = (i: number, v = vel.current) => { target.current = clampI(i); vel.current = v; run() }

  useLayoutEffect(draw, [])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  // a value set from outside (a reset) moves the drum there
  useEffect(() => { if (value - min !== shown.current && !drag.current && target.current === null) go(value - min, 0) }, [value])

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    // which year was pressed is known only now: once the wheel holds the pointer, the release lands on the wheel
    const year = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')
    drag.current = { x: e.clientX, start: pos.current, moved: false, samples: [[performance.now(), e.clientX]], year: year ? +year.dataset.i! : null }
    target.current = null
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* not capturable */ }
    run()
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) > 4) d.moved = true
    let p = d.start - dx / CELL
    if (p < 0) p = -Math.pow(-p, 0.6) * 0.5 // past the ends it gives, more slowly, like rubber
    if (p > n - 1) p = n - 1 + Math.pow(p - (n - 1), 0.6) * 0.5
    pos.current = p
    d.samples.push([performance.now(), e.clientX])
    if (d.samples.length > 6) d.samples.shift()
  }
  const onPointerUp = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    if (!d.moved) { go(d.year ?? Math.round(pos.current), 0); return } // a click: on a year, go to that year
    // the flick's speed over the last few moves carries the drum on, then it snaps to the nearest year
    const [t0, x0] = d.samples[0], [t1, x1] = d.samples[d.samples.length - 1]
    const v = t1 > t0 ? -((x1 - x0) / CELL) / ((t1 - t0) / 1000) : 0
    go(Math.round(pos.current + v * COAST), v)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    const now = target.current ?? Math.round(pos.current)
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key]
    if (step) { e.preventDefault(); go(now + step, 0) }
    else if (e.key === 'Home') { e.preventDefault(); go(0, 0) }
    else if (e.key === 'End') { e.preventDefault(); go(n - 1, 0) }
  }
  const wheelAt = useRef(0)
  const onWheel = (e: React.WheelEvent) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
    if (Math.abs(d) < 4 || performance.now() - wheelAt.current < 70) return
    wheelAt.current = performance.now()
    go((target.current ?? Math.round(pos.current)) + Math.sign(d), 0)
  }

  return (
    <div
      className="wheel" role="slider" tabIndex={0}
      aria-label="Your age" aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={`${value} years old`}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown} onWheel={onWheel}
    >
      <div className="wheel__lens" aria-hidden="true" />
      <div className="wheel__drum" style={{ transform: `translateZ(${-R}px)` }} aria-hidden="true">
        {Array.from({ length: n }, (_, i) => (
          <button key={i} type="button" tabIndex={-1} data-i={i} className="wheel__year" ref={(el) => { items.current[i] = el }}>
            {min + i}
          </button>
        ))}
      </div>
    </div>
  )
}
