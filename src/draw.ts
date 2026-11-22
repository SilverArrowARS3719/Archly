// Where the pen lands while drawing a room on the plan. Each snap is shown on screen (a ring, a guide
// line), so nothing jumps without the user seeing why; Shift draws freely.
import type { Pt } from './model'

export type Snapped = { p: Pt; guides: { x?: number; z?: number }; onFirst: boolean }

const STEP = (15 * Math.PI) / 180 // walls snap to 15° steps from the last corner
const cm = (v: number) => Math.round(v * 100) / 100

export function snapCorner(raw: Pt, placed: Pt[], vertices: Pt[], tol: number, free: boolean): Snapped {
  const first = placed[0], last = placed[placed.length - 1]
  const near = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z) < tol

  // closing the room on its first corner
  if (first && placed.length >= 3 && near(raw, first)) return { p: first, guides: {}, onFirst: true }
  if (free) return { p: { x: cm(raw.x), z: cm(raw.z) }, guides: {}, onFirst: false }

  // onto an existing corner: another room's, or one of this room's own
  const all = [...vertices, ...placed]
  let best: Pt | null = null
  for (const v of all) if (near(raw, v) && (!best || Math.hypot(raw.x - v.x, raw.z - v.z) < Math.hypot(raw.x - best.x, raw.z - best.z))) best = v
  if (best) return { p: { x: best.x, z: best.z }, guides: {}, onFirst: false }

  let p: Pt
  let alignX = true, alignZ = true
  if (last) {
    // a 15° step and a whole centimetre of length from the last corner
    const a = Math.round(Math.atan2(raw.z - last.z, raw.x - last.x) / STEP) * STEP
    const len = cm(Math.hypot(raw.x - last.x, raw.z - last.z))
    p = { x: cm(last.x + Math.cos(a) * len), z: cm(last.z + Math.sin(a) * len) }
    // along an axis only the coordinate the wall runs along may line up with another corner
    const horizontal = Math.abs(Math.sin(a)) < 1e-6, vertical = Math.abs(Math.cos(a)) < 1e-6
    alignX = horizontal; alignZ = vertical
  } else {
    p = { x: cm(raw.x), z: cm(raw.z) }
  }

  // line up with other corners (an orange guide shows the line)
  const guides: { x?: number; z?: number } = {}
  if (alignX) {
    const v = all.reduce<Pt | null>((b, v) => (Math.abs(v.x - p.x) < tol && (!b || Math.abs(v.x - p.x) < Math.abs(b.x - p.x)) ? v : b), null)
    if (v) { p = { ...p, x: v.x }; guides.x = v.x }
  }
  if (alignZ) {
    const v = all.reduce<Pt | null>((b, v) => (Math.abs(v.z - p.z) < tol && (!b || Math.abs(v.z - p.z) < Math.abs(b.z - p.z)) ? v : b), null)
    if (v) { p = { ...p, z: v.z }; guides.z = v.z }
  }
  return { p, guides, onFirst: false }
}
