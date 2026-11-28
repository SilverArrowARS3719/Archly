// Where the pen lands while drawing a room on the plan. Each snap is shown on screen (a ring, a guide
// line), so nothing jumps without the user seeing why; Shift draws freely.
import { levelOf, worldCorners, type Pt, type Room } from './model'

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
    const len = Math.round(Math.hypot(raw.x - last.x, raw.z - last.z) * 20) / 20 // 5 cm steps: the pen glides instead of twitching
    p = { x: cm(last.x + Math.cos(a) * len), z: cm(last.z + Math.sin(a) * len) }
    // along an axis only the coordinate the wall runs along may line up with another corner
    const horizontal = Math.abs(Math.sin(a)) < 1e-6, vertical = Math.abs(Math.cos(a)) < 1e-6
    alignX = horizontal; alignZ = vertical
  } else {
    p = { x: Math.round(raw.x * 20) / 20, z: Math.round(raw.z * 20) / 20 } // the first corner on the 5 cm grid too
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

/** A corridor from its middle line: a band width wide around the clicked points, mitred at each turn.
 *  Returns its outline corners (one side out, the other side back), ready for roomFromCorners. */
export function corridorOutline(points: Pt[], width: number): Pt[] {
  // a point on top of the last one (the pointer resting on it) has no direction: drop it
  const line = points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) > 0.01)
  const n = line.length
  if (n < 2) return []
  const dir = (i: number) => { const a = line[i], b = line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: (b.x - a.x) / l, z: (b.z - a.z) / l } }
  const left: Pt[] = [], right: Pt[] = []
  for (let i = 0; i < n; i++) {
    const d0 = dir(Math.max(0, i - 1)), d1 = dir(Math.min(n - 2, i))
    const n0 = { x: -d0.z, z: d0.x }, n1 = { x: -d1.z, z: d1.x }
    let m = { x: n0.x + n1.x, z: n0.z + n1.z }
    const ml = Math.hypot(m.x, m.z) || 1
    m = { x: m.x / ml, z: m.z / ml }
    const k = width / 2 / Math.max(0.2, m.x * n1.x + m.z * n1.z) // a sharp turn would mitre to infinity: cap it
    left.push({ x: cm(line[i].x + m.x * k), z: cm(line[i].z + m.z * k) })
    right.push({ x: cm(line[i].x - m.x * k), z: cm(line[i].z - m.z * k) })
  }
  return [...left, ...right.reverse()]
}

/** The wall nearest a point on the plan (within the wall's thickness plus 	ol), on one floor: which room,
 *  which wall, and how far along its inside face the point falls. */
export function wallAt(rooms: Room[], level: number, p: Pt, tol: number): { room: Room; wallIndex: number; t: number; len: number; a: Pt; b: Pt } | null {
  let best: { room: Room; wallIndex: number; t: number; len: number; a: Pt; b: Pt; d: number } | null = null
  for (const room of rooms) {
    if (levelOf(room) !== level) continue
    const c = worldCorners(room)
    for (let i = 0; i < c.length; i++) {
      const a = c[i], b = c[(i + 1) % c.length], len = Math.hypot(b.x - a.x, b.z - a.z)
      if (len < 0.05) continue
      const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
      const t = Math.max(0, Math.min(len, (p.x - a.x) * ux + (p.z - a.z) * uz))
      const d = Math.hypot(p.x - (a.x + ux * t), p.z - (a.z + uz * t))
      if (d <= room.wallThickness + tol && (!best || d < best.d)) best = { room, wallIndex: i, t, len, a, b, d }
    }
  }
  return best && { room: best.room, wallIndex: best.wallIndex, t: best.t, len: best.len, a: best.a, b: best.b }
}
/** Where a wall-hung piece goes on the wall nearest it (within 60 cm): its back against the wall's inside face,
 *  turned to face into the room, sliding along the wall but never past its ends. Null when no wall is near. */
export function hangOnWall(rooms: Room[], item: { pos: Pt; size: { w: number; d: number }; level?: number }, reach = 0.6): { pos: Pt; rotY: number } | null {
  const w = wallAt(rooms, levelOf(item), item.pos, reach)
  if (!w) return null
  const ux = (w.b.x - w.a.x) / w.len, uz = (w.b.z - w.a.z) / w.len
  // the normal pointing into the room: whichever side of the wall is inside it
  let nx = -uz, nz = ux
  const mid = { x: w.a.x + ux * w.len / 2 + nx * 0.05, z: w.a.z + uz * w.len / 2 + nz * 0.05 }
  if (!inRoomPts(worldCorners(w.room), mid)) { nx = -nx; nz = -nz }
  const half = Math.min(item.size.w / 2, w.len / 2), t = Math.min(w.len - half, Math.max(half, w.t))
  const r = (v: number) => Math.round(v * 1000) / 1000
  return { pos: { x: r(w.a.x + ux * t + nx * item.size.d / 2), z: r(w.a.z + uz * t + nz * item.size.d / 2) }, rotY: Math.round(Math.atan2(nx, nz) * 1e6) / 1e6 }
}
const inRoomPts = (c: Pt[], p: Pt) => {
  let inside = false
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) if ((c[i].z > p.z) !== (c[j].z > p.z) && p.x < ((c[j].x - c[i].x) * (p.z - c[i].z)) / (c[j].z - c[i].z) + c[i].x) inside = !inside
  return inside
}
