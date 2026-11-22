// Walking through the plan: the walls you bump into (door openings let you through) and the furniture
// you walk round (a rug you walk over). All 2D, on the floor, in metres.
import { DOOR_OPEN, doorLeaves, isStairs, Item, levelOf, stairT, outwardNormal, Pt, Room, wallOpenings, wallPieces, wallPoints } from './model'

export type Seg = { a: Pt; b: Pt; half: number } // a wall's centre line and half its thickness
export type Box = { c: Pt; hx: number; hz: number; rot: number } // a piece of furniture's footprint

/** Every stretch of wall that reaches the floor on floor `level` (all floors when left out); a door's
 *  opening is a gap between two of them. */
export function wallSegments(rooms: Room[], level?: number): Seg[] {
  const out: Seg[] = []
  for (const r of rooms) {
    if (level !== undefined && levelOf(r) !== level) continue
    const { pts, winding } = wallPoints(r)
    r.walls.forEach((_, i) => {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z)
      if (len < 1e-6) return
      const n = outwardNormal(a, b, winding), t = r.wallThickness
      const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
      const ax = r.origin.x + a.x + (n.x * t) / 2, az = r.origin.z + a.z + (n.z * t) / 2
      for (const p of wallPieces(len, r.height, t, wallOpenings(rooms, r, i))) {
        if (p.bottom > 0) continue // only what stands on the floor stops you
        out.push({ a: { x: ax + ux * p.from, z: az + uz * p.from }, b: { x: ax + ux * p.to, z: az + uz * p.to }, half: t / 2 })
      }
      // an open door leaf stands in the room: you walk round it, as in RoomMesh's DoorLeaf
      for (const o of r.openings) {
        if (o.wallIndex !== i) continue
        for (const l of doorLeaves(o, winding)) {
          const hx = r.origin.x + a.x + ux * l.at, hz = r.origin.z + a.z + uz * l.at
          const c = Math.cos(DOOR_OPEN) * l.dir, s = Math.sin(DOOR_OPEN)
          out.push({ a: { x: hx, z: hz }, b: { x: hx + (ux * c - n.x * s) * l.w, z: hz + (uz * c - n.z * s) * l.w }, half: 0.02 })
        }
      }
    })
  }
  return out
}

/** What you walk round: anything standing on the floor taller than a rug. A piece hung above head-ish
 *  height (a wall cabinet, a mirror) you walk under. */
export function furnitureBoxes(items: (Pick<Item, 'pos' | 'size' | 'rotY' | 'elevation' | 'level'> & { kind?: string })[], level?: number): Box[] {
  return items.filter((i) => i.size.h >= 0.05 && (i.elevation ?? 0) < 1.2 && !isStairs(i.kind ?? '') && (level === undefined || levelOf(i) === level)) // stairs are walked up, not round
    .map((i) => ({ c: i.pos, hx: i.size.w / 2, hz: i.size.d / 2, rot: i.rotY }))
}

/** Standing on a staircase (straight, L, U or spiral)? Then how far up it you are: 0 at the foot to 1 at
 *  the top, following its own layout (model.stairPlan). `null` when (x, z) is not on any staircase on floor `level`. */
export function onStairs(items: Pick<Item, 'kind' | 'pos' | 'size' | 'rotY' | 'level'>[], level: number, p: Pt): { item: Pick<Item, 'size' | 'level'>; t: number } | null {
  for (const it of items) {
    if (!isStairs(it.kind) || levelOf(it) !== level) continue
    const cos = Math.cos(it.rotY), sin = Math.sin(it.rotY), dx = p.x - it.pos.x, dz = p.z - it.pos.z
    const t = stairT(it.kind, it.size, dx * cos - dz * sin, dx * sin + dz * cos) // into the staircase's own frame
    if (t !== null) return { item: it, t }
  }
  return null
}

const closestOnSeg = (p: Pt, s: Seg): Pt => {
  const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, l2 = dx * dx + dz * dz || 1
  const t = Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / l2))
  return { x: s.a.x + dx * t, z: s.a.z + dz * t }
}

/** Push a walker of radius `r` at `p` out of every wall and piece of furniture it overlaps. */
export function collide(p: Pt, r: number, segs: Seg[], boxes: Box[]): Pt {
  let q = { ...p }
  for (let k = 0; k < 3; k++) {
    for (const s of segs) {
      const c = closestOnSeg(q, s), dx = q.x - c.x, dz = q.z - c.z, d = Math.hypot(dx, dz), min = r + s.half
      if (d < min) {
        if (d > 1e-6) q = { x: c.x + (dx / d) * min, z: c.z + (dz / d) * min }
        else { const l = Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z) || 1; q = { x: c.x - ((s.b.z - s.a.z) / l) * min, z: c.z + ((s.b.x - s.a.x) / l) * min } }
      }
    }
    for (const b of boxes) {
      // into the box's own frame (three.js turns +x toward -z for a positive rotY)
      const cos = Math.cos(b.rot), sin = Math.sin(b.rot), dx = q.x - b.c.x, dz = q.z - b.c.z
      const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos
      const cx = Math.max(-b.hx, Math.min(b.hx, lx)), cz = Math.max(-b.hz, Math.min(b.hz, lz))
      let ox = lx - cx, oz = lz - cz, d = Math.hypot(ox, oz)
      let nx: number, nz: number
      if (d >= r) continue
      if (d > 1e-6) { nx = cx + (ox / d) * r; nz = cz + (oz / d) * r }
      else {
        // inside the box: out through the nearest side
        const px = b.hx - Math.abs(lx), pz = b.hz - Math.abs(lz)
        if (px < pz) { nx = Math.sign(lx || 1) * (b.hx + r); nz = lz } else { nx = lx; nz = Math.sign(lz || 1) * (b.hz + r) }
      }
      q = { x: b.c.x + nx * cos + nz * sin, z: b.c.z - nx * sin + nz * cos }
    }
  }
  return q
}

/** How far from `from` toward `to` before a wall is in the way (1 = clear); keeps the third-person
 *  camera on the walker's side of a wall. */
export function clearFraction(from: Pt, to: Pt, segs: Seg[]): number {
  let best = 1
  const rx = to.x - from.x, rz = to.z - from.z
  for (const s of segs) {
    const sx = s.b.x - s.a.x, sz = s.b.z - s.a.z
    const den = rx * sz - rz * sx
    if (Math.abs(den) < 1e-9) continue
    const t = ((s.a.x - from.x) * sz - (s.a.z - from.z) * sx) / den
    const u = ((s.a.x - from.x) * rz - (s.a.z - from.z) * rx) / den
    if (t > 0 && t < best && u >= 0 && u <= 1) best = t
  }
  return best
}
