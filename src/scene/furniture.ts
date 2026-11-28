import { DEFAULT_LSHAPE, fitLShape, Item, MaterialKind, stairPlan } from '../model'
import { mix } from '../themes'
import { variantParts } from './variants'

// Furniture as parts: soft-cornered boxes, tapered legs and cylinders, in real proportions.
// Local origin = the middle of the footprint on the floor; front = +z; w along x, d along z, h up.

export type Part = {
  p: [number, number, number] // centre
  s: [number, number, number] // full size
  r?: number // corner radius (rounded boxes)
  shape?: 'box' | 'cyl' | 'taper' | 'sphere'
  color?: string
  mat?: MaterialKind | 'glass' | 'glow' // glass for shower walls and screens, glow for flames: never picked by hand
  rot?: [number, number, number]
}

const CHROME = '#c8c8c4', STONE = '#e9e5dd', PORCELAIN = '#fbfbf9', LEAF = '#4d7a4a'
const tap = (x: number, y: number, z: number): Part[] => [
  { p: [x, y + 0.08, z], s: [0.025, 0.16, 0.025], shape: 'cyl', color: CHROME, mat: 'metal' },
  { p: [x, y + 0.16, z + 0.06], s: [0.022, 0.022, 0.13], r: 0.01, color: CHROME, mat: 'metal' },
]

const LEG_METAL = '#2a2b2e'
const WHITE_LINEN = '#f4f1ea'
const shade = (c: string, t: number) => mix(c, '#000000', t)
const tint = (c: string, t: number) => mix(c, '#ffffff', t)

// Small deterministic random from the item id, so books and pillows stay put between renders.
function rng(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296
}

const leg = (x: number, z: number, h: number, r = 0.022, color?: string, mat?: MaterialKind): Part =>
  ({ p: [x, h / 2, z], s: [r * 2, h, r * 2], shape: 'taper', color, mat })

const RAIL = '#2a2b2e', RAIL_H = 0.9

/** L, U and spiral stairs, built from their plan (model.stairPlan) so the walk climbs exactly these steps. */
function turningStairs(kind: string, size: Item['size'], c: string): Part[] {
  const { h } = size, plan = stairPlan(kind, size), parts: Part[] = []
  const rail = (a: [number, number, number], b: [number, number, number]) => {
    // a straight length of handrail from a to b: yaw toward b, then tilt by the climb
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], flat = Math.hypot(dx, dz), len = Math.hypot(flat, dy)
    if (len < 0.01) return
    parts.push({ p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], s: [len, 0.045, 0.045], r: 0.02, rot: [0, Math.atan2(-dz, dx), Math.atan2(dy, flat)], color: RAIL, mat: 'metal' })
  }
  const post = (x: number, y: number, z: number) => parts.push({ p: [x, y + RAIL_H / 2, z], s: [0.03, RAIL_H, 0.03], shape: 'cyl', color: RAIL, mat: 'metal' })

  if (plan.spiral) {
    // floating wedge treads round a pole, a post at each outer end and a rail winding over them
    const { R, r, sweep } = plan.spiral, n = Math.max(6, Math.round(h / 0.19)), rm = (r + R) / 2, step = sweep / n
    parts.push({ p: [0, (h + RAIL_H) / 2, 0], s: [r * 2, h + RAIL_H, r * 2], shape: 'cyl', color: RAIL, mat: 'metal' })
    let prev: [number, number, number] | null = null
    for (let k = 0; k < n; k++) {
      const a = step * (k + 0.5), y = (h * (k + 1)) / n
      parts.push({ p: [Math.sin(a) * rm, y - 0.025, Math.cos(a) * rm], s: [R - r, 0.05, Math.max(0.12, step * R * 1.05)], r: 0.01, rot: [0, a - Math.PI / 2, 0] })
      const top: [number, number, number] = [Math.sin(a) * (R - 0.04), y + RAIL_H, Math.cos(a) * (R - 0.04)]
      if (k % 2 === 0) post(top[0], y, top[2])
      if (prev) rail(prev, top)
      prev = top
    }
    return parts
  }

  for (const f of plan.flights) {
    const along = Math.abs(f.to - f.from), cw = f.axis === 'z' ? f.x1 - f.x0 : f.z1 - f.z0, mid = f.axis === 'z' ? (f.x0 + f.x1) / 2 : (f.z0 + f.z1) / 2
    if (f.t1 === f.t0) {
      // a landing: a solid block up to its height, a darker top
      const y = h * f.t0
      parts.push({ p: [(f.x0 + f.x1) / 2, y / 2, (f.z0 + f.z1) / 2], s: [f.x1 - f.x0, y, f.z1 - f.z0], r: 0.004 })
      parts.push({ p: [(f.x0 + f.x1) / 2, y + 0.006, (f.z0 + f.z1) / 2], s: [f.x1 - f.x0 + 0.01, 0.012, f.z1 - f.z0 + 0.01], color: shade(c, 0.12) })
      continue
    }
    const n = Math.max(2, Math.round(((f.t1 - f.t0) * h) / 0.18)), tread = along / n, dir = Math.sign(f.to - f.from)
    for (let k = 0; k < n; k++) {
      const at = f.from + dir * tread * (k + 0.5), top = h * (f.t0 + ((f.t1 - f.t0) * (k + 1)) / n)
      const p: Part['p'] = f.axis === 'z' ? [mid, top / 2, at] : [at, top / 2, mid]
      const s: Part['s'] = f.axis === 'z' ? [cw, top, tread] : [tread, top, cw]
      parts.push({ p, s, r: 0.004 }, { p: [p[0], top + 0.006, p[2]], s: [s[0] + 0.01, 0.012, s[2] + 0.01], color: shade(c, 0.12) })
    }
    // the handrail runs along the flight's open side: the edge nearer the middle of the staircase
    const edge = f.axis === 'z' ? (Math.abs(f.x0) < Math.abs(f.x1) ? f.x0 + 0.04 : f.x1 - 0.04) : (Math.abs(f.z0) < Math.abs(f.z1) ? f.z0 + 0.04 : f.z1 - 0.04)
    const at = (v: number, t: number): [number, number, number] => (f.axis === 'z' ? [edge, h * t + RAIL_H, v] : [v, h * t + RAIL_H, edge])
    const a = at(f.from + dir * tread * 0.5, f.t0 + (f.t1 - f.t0) / n), b = at(f.to - dir * tread * 0.5, f.t1)
    rail(a, b)
    post(a[0], a[1] - RAIL_H, a[2]); post(b[0], b[1] - RAIL_H, b[2])
  }
  return parts
}

export function parts(item: Pick<Item, 'id' | 'kind' | 'size' | 'color' | 'shape' | 'frame'> & Partial<Pick<Item, 'variant' | 'material'>>): Part[] {
  const styled = item.variant ? variantParts(item as Parameters<typeof variantParts>[0]) : null // another style: an office chair, a corner sofa…
  if (styled) return styled
  const { w, d, h } = item.size
  const c = item.color
  switch (item.kind) {
    case 'table': {
      const t = Math.min(0.035, h * 0.1), inset = Math.min(0.07, w * 0.08, d * 0.08)
      const legH = h - t
      const apronH = Math.min(0.07, legH * 0.15)
      return [
        { p: [0, h - t / 2, 0], s: [w, t, d], r: 0.008 },
        { p: [0, h - t - apronH / 2, -(d / 2 - inset)], s: [w - inset * 2, apronH, 0.02], r: 0.003 },
        { p: [0, h - t - apronH / 2, d / 2 - inset], s: [w - inset * 2, apronH, 0.02], r: 0.003 },
        { p: [-(w / 2 - inset), h - t - apronH / 2, 0], s: [0.02, apronH, d - inset * 2], r: 0.003 },
        { p: [w / 2 - inset, h - t - apronH / 2, 0], s: [0.02, apronH, d - inset * 2], r: 0.003 },
        ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => leg(sx * (w / 2 - inset), sz * (d / 2 - inset), legH, 0.024))),
      ]
    }
    case 'ltable': {
      const s = fitLShape(item.size, item.shape ?? DEFAULT_LSHAPE)
      const t = Math.min(0.03, h * 0.1), legH = h - t, i = 0.04
      const side = s.returnLeft ? -1 : 1
      // main top along the back, the return forward on one side; the two tops meet without overlapping
      const retZ0 = -d / 2 + s.deskDepth, retLen = d - s.deskDepth
      const retX = side * (w / 2 - s.returnWidth / 2)
      const legs: [number, number][] = [
        [-(w / 2 - i), -(d / 2 - i)], [w / 2 - i, -(d / 2 - i)],
        [-side * (w / 2 - i), -d / 2 + s.deskDepth - i],
        [side * (w / 2 - i), d / 2 - i], [side * (w / 2 - s.returnWidth + i), d / 2 - i],
      ]
      return [
        { p: [0, h - t / 2, -d / 2 + s.deskDepth / 2], s: [w, t, s.deskDepth], r: 0.006 },
        { p: [retX, h - t / 2, retZ0 + retLen / 2], s: [s.returnWidth, t, retLen], r: 0.006 },
        ...legs.map(([x, z]) => ({ p: [x, legH / 2, z], s: [0.04, legH, 0.04], r: 0.006, color: LEG_METAL, mat: 'metal' as const } as Part)),
        // a modesty panel under the back edge
        { p: [0, legH * 0.62, -(d / 2 - i)], s: [w - i * 4, legH * 0.42, 0.015], r: 0.003, color: shade(c, 0.12) },
      ]
    }
    case 'bed': {
      const legH = 0.08, base = Math.min(0.32, h * 0.32), matt = Math.min(0.22, h * 0.24), head = 0.08
      const top = base + matt
      const frame = item.frame ?? shade(c, 0.28), fm = item.frame ? 'wood' as const : 'fabric' as const // wooden or upholstered
      const rnd = rng(item.id)
      const pillowW = Math.min(0.62, (w - 0.12) / (w > 1.2 ? 2 : 1))
      const pillows = w > 1.2 ? [-(pillowW / 2 + 0.03), pillowW / 2 + 0.03] : [0]
      const duvetD = (d - head) * 0.72
      return [
        ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => leg(sx * (w / 2 - 0.08), sz * (d / 2 - 0.08), legH, 0.025, item.frame ?? '#3a3027', 'wood'))),
        { p: [0, legH + (base - legH) / 2, head / 2], s: [w, base - legH, d - head], r: item.frame ? 0.008 : 0.03, color: frame, mat: fm },
        { p: [0, base + matt / 2, head / 2 + 0.005], s: [w - 0.06, matt, d - head - 0.05], r: 0.06, color: WHITE_LINEN, mat: 'fabric' },
        // duvet over the lower part, with a folded band at its top edge
        { p: [0, top + 0.02, d / 2 - duvetD / 2 - 0.01], s: [w - 0.02, 0.07, duvetD], r: 0.035, color: c, mat: 'fabric' },
        { p: [0, top + 0.045, d / 2 - duvetD - 0.01 + 0.09], s: [w - 0.025, 0.06, 0.18], r: 0.03, color: tint(c, 0.12), mat: 'fabric' },
        { p: [0, h / 2 + legH / 2, -d / 2 + head / 2], s: [w + 0.02, h - legH, head], r: item.frame ? 0.01 : 0.035, color: frame, mat: fm },
        ...pillows.map((x): Part => ({
          p: [x, top + 0.075, -d / 2 + head + 0.24], s: [pillowW, 0.15, 0.4], r: 0.07,
          color: '#ffffff', mat: 'fabric', rot: [-0.32, (rnd() - 0.5) * 0.08, 0],
        })),
      ]
    }
    case 'sofa': {
      const legH = Math.min(0.1, h * 0.12), arm = Math.min(0.18, w * 0.1), back = Math.min(0.2, d * 0.24)
      const seatH = Math.min(0.44, h * 0.53), cushT = 0.14
      const baseTop = seatH - cushT
      const innerW = w - arm * 2
      const n = innerW > 1.5 ? 3 : innerW > 0.9 ? 2 : 1
      const cw = innerW / n
      const body = shade(c, 0.08)
      const parts: Part[] = [
        ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => leg(sx * (w / 2 - 0.07), sz * (d / 2 - 0.07), legH, 0.02, '#3a3027', 'wood'))),
        { p: [0, legH + (baseTop - legH) / 2, 0], s: [w, baseTop - legH, d], r: 0.04, color: body, mat: 'fabric' },
        { p: [0, baseTop + (h - baseTop) / 2 - 0.02, -d / 2 + back / 2], s: [innerW + 0.02, h - baseTop - 0.04, back], r: 0.06, color: body, mat: 'fabric' },
        ...[-1, 1].map((sx): Part => ({ p: [sx * (w / 2 - arm / 2), legH + (h * 0.72 - legH) / 2, 0], s: [arm, h * 0.72 - legH, d], r: 0.06, color: body, mat: 'fabric' })),
      ]
      for (let k = 0; k < n; k++) {
        const x = -innerW / 2 + cw * (k + 0.5)
        parts.push({ p: [x, baseTop + cushT / 2, back / 2 + 0.01], s: [cw - 0.012, cushT, d - back - 0.02], r: 0.055, color: c, mat: 'fabric' })
        parts.push({ p: [x, seatH + (h - seatH) * 0.45, -d / 2 + back + 0.08], s: [cw - 0.02, (h - seatH) * 0.82, 0.16], r: 0.07, color: c, mat: 'fabric', rot: [-0.14, 0, 0] })
      }
      return parts
    }
    case 'chair': {
      const seatH = Math.min(0.46, h * 0.54), seatT = 0.045, i = 0.035
      const backH = h - seatH
      return [
        { p: [0, seatH - seatT / 2, 0.01], s: [w, seatT, d - 0.02], r: 0.015 },
        ...[-1, 1].map((sx) => leg(sx * (w / 2 - i), d / 2 - i, seatH - seatT, 0.018)),
        ...[-1, 1].map((sx): Part => ({ p: [sx * (w / 2 - i), (h - 0.02) / 2, -(d / 2 - i)], s: [0.034, h - 0.02, 0.034], r: 0.012 })),
        { p: [0, h - backH * 0.28, -(d / 2 - i)], s: [w - 0.02, backH * 0.4, 0.028], r: 0.012, rot: [-0.08, 0, 0] },
        { p: [0, seatH + 0.005, 0.02], s: [w - 0.06, 0.03, d - 0.1], r: 0.015, color: tint(c, 0.55), mat: 'fabric' },
      ]
    }
    case 'cupboard': {
      const plinth = Math.min(0.07, h * 0.05), crown = 0.025, gap = 0.004
      const n = w > 1.4 ? 3 : w > 0.7 ? 2 : 1, dw = w / n
      const bodyH = h - plinth - crown
      const parts: Part[] = [
        { p: [0, plinth / 2, -0.01], s: [w - 0.04, plinth, d - 0.06], r: 0.004, color: shade(c, 0.45) },
        { p: [0, plinth + bodyH / 2, -0.012], s: [w, bodyH, d - 0.024], r: 0.006 },
        { p: [0, h - crown / 2, 0], s: [w + 0.02, crown, d + 0.004], r: 0.006 },
      ]
      for (let k = 0; k < n; k++) {
        const x = -w / 2 + dw * (k + 0.5)
        parts.push({ p: [x, plinth + bodyH / 2, d / 2 - 0.012], s: [dw - gap, bodyH - gap * 2, 0.022], r: 0.004 })
        // handles meet in the middle of each door pair
        const hx = x + (k % 2 === 0 ? 1 : -1) * (dw / 2 - 0.045)
        parts.push({ p: [hx, plinth + bodyH * 0.52, d / 2 + 0.012], s: [0.012, Math.min(0.32, bodyH * 0.22), 0.012], shape: 'cyl', color: '#9a9a96', mat: 'metal' })
      }
      return parts
    }
    case 'shelf': {
      const t = 0.022, n = Math.max(2, Math.round(h / 0.36)) + 1
      const rnd = rng(item.id)
      const spines = ['#3f5f7a', '#b5655b', '#d9c7a3', '#2f3a33', '#e4ddd0', '#7a9a7e', '#a47551', '#c9a24a', '#5b4a6b']
      const parts: Part[] = [
        { p: [-(w / 2 - t / 2), h / 2, 0], s: [t, h, d], r: 0.004 },
        { p: [w / 2 - t / 2, h / 2, 0], s: [t, h, d], r: 0.004 },
        { p: [0, h / 2, -d / 2 + 0.005], s: [w - t, h, 0.01], color: shade(c, 0.12) },
      ]
      const step = (h - t) / (n - 1)
      for (let k = 0; k < n; k++) {
        const y = t / 2 + k * step
        parts.push({ p: [0, y, 0], s: [w - 2 * t, t, d - 0.01], r: 0.003 })
        if (k === n - 1) continue
        // books standing on this board: random heights, packed from one side, about two thirds full
        let x = -w / 2 + t + 0.02 + rnd() * 0.06
        const end = w / 2 - t - 0.02 - (rnd() * 0.3) * (w - 2 * t)
        while (x < end) {
          const bw = 0.02 + rnd() * 0.035, bh = Math.min(step - t - 0.03, 0.18 + rnd() * 0.12), bd = Math.min(d - 0.06, 0.16 + rnd() * 0.08)
          if (x + bw > end) break
          parts.push({ p: [x + bw / 2, y + t / 2 + bh / 2, d / 2 - bd / 2 - 0.02], s: [bw, bh, bd], r: 0.003, color: spines[Math.floor(rnd() * spines.length)], mat: 'matte' })
          x += bw + 0.002
        }
      }
      return parts
    }
    case 'rug': {
      const t = Math.max(0.006, h)
      const b = Math.min(0.08, w * 0.06, d * 0.06)
      return [
        { p: [0, t / 2, 0], s: [w, t, d], r: Math.min(0.004, t / 2), color: shade(c, 0.22), mat: 'fabric' },
        { p: [0, t + 0.0005, 0], s: [w - b * 2, 0.002, d - b * 2], color: c, mat: 'fabric' },
      ]
    }
    case 'counter': {
      // base cabinets with doors, a stone worktop, a sink with its tap a third of the way along
      const top = 0.04, plinth = 0.08, n = Math.max(1, Math.round(w / 0.6)), dw = w / n
      const parts: Part[] = [
        { p: [0, plinth / 2, -0.02], s: [w - 0.02, plinth, d - 0.08], r: 0.004, color: shade(c, 0.5) },
        { p: [0, plinth + (h - top - plinth) / 2, -0.01], s: [w, h - top - plinth, d - 0.03], r: 0.004 },
        { p: [0, h - top / 2, 0.01], s: [w + 0.02, top, d + 0.02], r: 0.006, color: STONE, mat: 'gloss' },
      ]
      for (let k = 0; k < n; k++) {
        const x = -w / 2 + dw * (k + 0.5)
        parts.push({ p: [x, plinth + (h - top - plinth) / 2, d / 2 - 0.02], s: [dw - 0.006, h - top - plinth - 0.01, 0.02], r: 0.004 })
        parts.push({ p: [x, h - top - 0.06, d / 2 + 0.005], s: [Math.min(0.3, dw * 0.5), 0.012, 0.016], r: 0.005, color: CHROME, mat: 'metal' })
      }
      const sx = -w / 2 + w / 3
      parts.push({ p: [sx, h + 0.001, 0.02], s: [Math.min(0.6, w * 0.3), 0.004, d * 0.6], r: 0.002, color: '#9fa3a6', mat: 'metal' })
      parts.push(...tap(sx, h, -d / 2 + 0.06))
      return parts
    }
    case 'fridge': {
      const split = h * 0.64
      return [
        { p: [0, h / 2, 0], s: [w, h, d], r: 0.03 },
        { p: [0, split, d / 2 + 0.001], s: [w - 0.01, 0.008, 0.004], color: shade(c, 0.4) },
        { p: [w / 2 - 0.07, split + (h - split) / 2, d / 2 + 0.02], s: [0.018, Math.min(0.45, (h - split) * 0.7), 0.018], shape: 'cyl', color: CHROME, mat: 'metal' },
        { p: [w / 2 - 0.07, split * 0.72, d / 2 + 0.02], s: [0.018, Math.min(0.3, split * 0.4), 0.018], shape: 'cyl', color: CHROME, mat: 'metal' },
      ]
    }
    case 'washer': {
      const door = Math.min(w, h) * 0.6
      return [
        { p: [0, h / 2, 0], s: [w, h, d], r: 0.025 },
        { p: [0, h - 0.06, d / 2 + 0.001], s: [w - 0.04, 0.08, 0.004], color: shade(c, 0.08) },
        { p: [0, h * 0.45, d / 2 + 0.012], s: [door, 0.02, door], shape: 'cyl', rot: [Math.PI / 2, 0, 0], color: CHROME, mat: 'metal' },
        { p: [0, h * 0.45, d / 2 + 0.024], s: [door * 0.78, 0.01, door * 0.78], shape: 'cyl', rot: [Math.PI / 2, 0, 0], color: '#2c3238', mat: 'glass' },
      ]
    }
    case 'toilet': {
      const bowlH = Math.min(0.42, h * 0.55), cistD = Math.min(0.2, d * 0.3)
      return [
        { p: [0, bowlH / 2, d / 2 - (d - cistD) / 2 - 0.02], s: [w * 0.85, bowlH, (d - cistD) * 0.9], shape: 'taper', rot: [0, 0, Math.PI] },
        { p: [0, bowlH + 0.015, d / 2 - (d - cistD) / 2 - 0.02], s: [w * 0.92, 0.03, (d - cistD) * 0.95], shape: 'cyl' },
        { p: [0, bowlH + (h - bowlH) / 2, -d / 2 + cistD / 2], s: [w, h - bowlH, cistD], r: 0.03 },
        { p: [0, h + 0.006, -d / 2 + cistD / 2], s: [0.06, 0.012, 0.04], r: 0.005, color: CHROME, mat: 'metal' },
      ]
    }
    case 'basin': {
      // a vanity cabinet, a porcelain basin on top, a tap, and a mirror on the wall behind
      const top = 0.12
      return [
        { p: [0, (h - top) / 2, 0], s: [w, h - top, d], r: 0.01 },
        { p: [0, (h - top) / 2, d / 2 + 0.003], s: [w - 0.03, h - top - 0.04, 0.006], r: 0.002, color: shade(c, 0.06) },
        { p: [0, h - top / 2, 0.01], s: [w + 0.01, top, d + 0.01], r: 0.04, color: PORCELAIN, mat: 'gloss' },
        { p: [0, h + 0.001, 0.03], s: [w * 0.62, 0.004, d * 0.5], r: 0.002, color: '#d6dade', mat: 'gloss' },
        ...tap(0, h, -d / 2 + 0.06),
        { p: [0, h + 0.55, -d / 2 + 0.012], s: [w * 0.9, 0.7, 0.02], r: 0.01, color: '#cfdde3', mat: 'glass' },
      ]
    }
    case 'shower': {
      const tray = 0.06
      return [
        { p: [0, tray / 2, 0], s: [w, tray, d], r: 0.02, color: PORCELAIN, mat: 'gloss' },
        { p: [0, tray + (h - tray) / 2, d / 2 - 0.005], s: [w, h - tray, 0.01], color: '#dbe8ee', mat: 'glass' },
        { p: [w / 2 - 0.005, tray + (h - tray) / 2, 0], s: [0.01, h - tray, d], color: '#dbe8ee', mat: 'glass' },
        { p: [w / 2 - 0.005, tray + (h - tray) / 2, d / 2 - 0.005], s: [0.025, h - tray, 0.025], color: CHROME, mat: 'metal' },
        { p: [0, h - 0.1, -d / 2 + 0.15], s: [0.2, 0.015, 0.2], shape: 'cyl', color: CHROME, mat: 'metal' },
        { p: [0, h - 0.07, -d / 2 + 0.08], s: [0.02, 0.02, 0.16], r: 0.008, color: CHROME, mat: 'metal' },
      ]
    }
    case 'bathtub': {
      const rim = 0.07
      return [
        { p: [0, h / 2, 0], s: [w, h, d], r: 0.06 },
        { p: [0, h - 0.07, 0], s: [w - rim * 2, 0.02, d - rim * 2], r: 0.008, color: '#d5e3ea', mat: 'gloss' },
        ...tap(-w / 2 + 0.09, h, 0).map((t, i) => (i === 1 ? { ...t, s: [0.13, 0.022, 0.022] as Part['s'], p: [t.p[0] + 0.06, t.p[1], 0] as Part['p'] } : t)),
      ]
    }
    case 'tv': {
      // a screen on the wall, its top at the height given; a slim bracket behind it
      const sh = Math.min(h * 0.9, w * 0.5625), y = h - sh / 2
      return [
        { p: [0, y, 0], s: [w, sh, Math.max(0.03, d * 0.5)], r: 0.008 },
        { p: [0, y, Math.max(0.03, d * 0.5) / 2 + 0.001], s: [w - 0.02, sh - 0.02, 0.002], color: '#0d1014', mat: 'glass' },
        { p: [0, y, -Math.max(0.03, d * 0.5) / 2 - 0.01], s: [w * 0.3, sh * 0.3, 0.02], color: '#2a2a2c', mat: 'metal' },
      ]
    }
    case 'plant': {
      const potH = Math.min(0.4, h * 0.35), rnd = rng(item.id)
      const leaves: Part[] = Array.from({ length: 9 }, (_, i): Part => {
        const a = (i / 9) * Math.PI * 2 + rnd() * 0.5, lean = 0.25 + rnd() * 0.45, len = (h - potH) * (0.55 + rnd() * 0.45)
        return {
          p: [Math.cos(a) * Math.sin(lean) * len * 0.45, potH + Math.cos(lean) * len * 0.5, Math.sin(a) * Math.sin(lean) * len * 0.45],
          s: [0.09 + rnd() * 0.05, len, 0.035], shape: 'sphere', color: mix(LEAF, '#7fa55a', rnd() * 0.6), mat: 'matte',
          rot: [Math.sin(a) * lean, 0, -Math.cos(a) * lean],
        }
      })
      return [
        { p: [0, potH / 2, 0], s: [w * 0.75, potH, d * 0.75], shape: 'taper', rot: [0, 0, Math.PI] },
        { p: [0, potH - 0.01, 0], s: [w * 0.68, 0.02, d * 0.68], shape: 'cyl', color: '#4a3726', mat: 'matte' },
        ...leaves,
      ]
    }
    case 'stairs': {
      // a straight flight rising toward the back (−z), about 18 cm a step, with a handrail up the right side
      const n = Math.max(2, Math.round(h / 0.18)), tread = d / n, rise = h / n
      const parts: Part[] = Array.from({ length: n }, (_, k): Part => ({ p: [0, (rise * (k + 1)) / 2, d / 2 - tread * (k + 0.5)], s: [w, rise * (k + 1), tread], r: 0.004 }))
      for (let k = 0; k < n; k++) parts.push({ p: [0, rise * (k + 1) + 0.006, d / 2 - tread * (k + 0.5)], s: [w + 0.01, 0.012, tread + 0.01], color: shade(c, 0.12) })
      const slope = Math.atan2(h, d), len = Math.hypot(h, d)
      parts.push({ p: [w / 2 - 0.04, h / 2 + 0.9, 0], s: [0.045, 0.045, len], r: 0.02, rot: [slope, 0, 0], color: '#2a2b2e', mat: 'metal' })
      for (const f of [0.1, 0.5, 0.9]) parts.push({ p: [w / 2 - 0.04, h * f + 0.45, d / 2 - d * f], s: [0.03, 0.9, 0.03], shape: 'cyl', color: '#2a2b2e', mat: 'metal' })
      return parts
    }
    case 'stairsL':
    case 'stairsU':
    case 'spiral':
      return turningStairs(item.kind, item.size, c)
    case 'fireplace': {
      // a chimney breast with a dark firebox, logs and flames that glow, a mantel shelf on top
      const fbW = w * 0.55, fbH = h * 0.5, rnd = rng(item.id)
      const parts: Part[] = [
        { p: [-(w + fbW) / 4, h / 2, 0], s: [(w - fbW) / 2, h, d], r: 0.01 },
        { p: [(w + fbW) / 4, h / 2, 0], s: [(w - fbW) / 2, h, d], r: 0.01 },
        { p: [0, fbH + (h - fbH) / 2, 0], s: [fbW, h - fbH, d], r: 0.01 },
        { p: [0, fbH / 2, -d / 2 + 0.05], s: [fbW, fbH, 0.1], color: '#1d1b1a', mat: 'matte' }, // the sooty back of the recess
        { p: [0, 0.01, 0], s: [fbW, 0.02, d], color: '#262422', mat: 'matte' }, // its floor
        { p: [0, 0.03, d / 2 + 0.04], s: [w + 0.1, 0.06, 0.2], r: 0.01, color: '#3a3836', mat: 'gloss' }, // the hearth stone
        { p: [0, h + 0.03, 0.03], s: [w + 0.12, 0.06, d + 0.08], r: 0.01, color: shade(c, 0.1) },
        ...[-0.12, 0.1].map((x): Part => ({ p: [x * fbW, 0.08, 0], s: [0.09, fbW * 0.7, 0.09], shape: 'cyl', rot: [0, 0.3, Math.PI / 2], color: '#5a3a24', mat: 'wood' })),
      ]
      // each flame a teardrop: a round base, a tall thin tip leaning a little, a bright core low down
      for (let k = 0; k < 6; k++) {
        const fh = fbH * (0.3 + rnd() * 0.35), x = (-0.32 + k * 0.13) * fbW, z = (rnd() - 0.5) * 0.08, lean = (rnd() - 0.5) * 0.3
        parts.push({ p: [x, 0.13 + fh * 0.18, z], s: [0.085, fh * 0.38, 0.06], shape: 'sphere', color: '#ff6a1f', mat: 'glow' })
        parts.push({ p: [x + lean * fh * 0.25, 0.13 + fh * 0.45, z], s: [0.045, fh * 0.85, 0.035], shape: 'sphere', rot: [0, 0, -lean], color: k % 2 ? '#ff9a2e' : '#ff7f24', mat: 'glow' })
        parts.push({ p: [x, 0.12 + fh * 0.12, z + 0.01], s: [0.045, fh * 0.2, 0.03], shape: 'sphere', color: '#ffe27a', mat: 'glow' })
      }
      return parts
    }
    case 'piano': {
      // an upright: the case, a lid over the keys, white keys with black ones on top, a stool in front
      const keyY = 0.72, kd = 0.16
      const parts: Part[] = [
        { p: [0, h / 2 + 0.05, -d / 2 + 0.17], s: [w, h - 0.1, 0.34], r: 0.015 },
        { p: [0, keyY / 2, -d / 2 + 0.2], s: [w, keyY, 0.4], r: 0.01 },
        ...[-1, 1].map((sx): Part => ({ p: [sx * (w / 2 - 0.03), keyY / 2, d / 2 - 0.12], s: [0.06, keyY, 0.24], r: 0.01 })),
        { p: [0, keyY, -d / 2 + 0.34 + kd / 2], s: [w - 0.1, 0.025, kd], color: '#f6f3ec', mat: 'gloss' },
        { p: [0, keyY + 0.11, -d / 2 + 0.36], s: [w - 0.1, 0.02, 0.08], r: 0.005 },
      ]
      const n = 36
      for (let k = 0; k < n; k++) if ([1, 3, 6, 8, 10].includes(k % 12)) parts.push({ p: [-(w - 0.1) / 2 + ((k + 0.5) / n) * (w - 0.1), keyY + 0.02, -d / 2 + 0.34 + kd * 0.35], s: [0.012, 0.02, kd * 0.6], color: '#111', mat: 'gloss' })
      return parts
    }
    case 'bunkbed': {
      // two beds stacked in one frame, a ladder up the side at the foot
      const post = 0.06, low = 0.35, high = h - 0.45, matt = 0.15
      const parts: Part[] = []
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ p: [sx * (w / 2 - post / 2), h / 2, sz * (d / 2 - post / 2)], s: [post, h, post], r: 0.01 })
      for (const y of [low, high]) {
        parts.push({ p: [0, y, 0], s: [w, 0.06, d], r: 0.01 })
        parts.push({ p: [0, y + 0.03 + matt / 2, 0], s: [w - 0.08, matt, d - 0.1], r: 0.05, color: WHITE_LINEN, mat: 'fabric' })
        parts.push({ p: [0, y + 0.03 + matt + 0.03, 0.12], s: [w - 0.09, 0.06, d - 0.4], r: 0.03, color: '#4f6d8f', mat: 'fabric' })
        parts.push({ p: [0, y + 0.03 + matt + 0.05, -d / 2 + 0.2], s: [w * 0.6, 0.1, 0.3], r: 0.05, color: '#ffffff', mat: 'fabric' })
      }
      parts.push({ p: [0, high + 0.25, d / 2 - post / 2], s: [w, 0.06, post], r: 0.01 }, { p: [0, high + 0.25, -d / 2 + post / 2], s: [w, 0.06, post], r: 0.01 })
      parts.push({ p: [-w / 2 - 0.02, high + 0.22, 0], s: [post, 0.06, d], r: 0.01 }) // the guard rail up top
      for (let k = 1; k <= 4; k++) parts.push({ p: [w / 2 + 0.02, (high * k) / 4.5, d / 2 - 0.3], s: [0.04, 0.03, 0.4], r: 0.01 }) // ladder rungs
      parts.push({ p: [w / 2 + 0.02, high / 2, d / 2 - 0.1], s: [0.04, high + 0.3, 0.04], r: 0.01 }, { p: [w / 2 + 0.02, high / 2, d / 2 - 0.5], s: [0.04, high + 0.3, 0.04], r: 0.01 })
      return parts
    }
    case 'mirror':
      // hung on the wall (its height off the floor is the piece's elevation): a frame round silvered glass
      return [
        { p: [0, h / 2, 0], s: [w, h, Math.max(0.02, d)], r: 0.012 },
        { p: [0, h / 2, Math.max(0.02, d) / 2 + 0.002], s: [w - 0.08, h - 0.08, 0.004], color: '#d9e3ea', mat: 'glass' },
      ]
    case 'curtain': {
      // two drapes in soft folds either side of a window, on a pole across the top
      const half = w / 2 - 0.05, folds = Math.max(3, Math.round(half / 0.12))
      const parts: Part[] = [{ p: [0, h - 0.03, 0], s: [w + 0.1, 0.025, 0.025], shape: 'cyl', rot: [0, 0, Math.PI / 2], color: '#2a2b2e', mat: 'metal' }]
      for (const side of [-1, 1]) for (let k = 0; k < folds; k++) {
        const x = side * (w / 2 - 0.05 - (k + 0.5) * (half * 0.55) / folds)
        parts.push({ p: [x, (h - 0.06) / 2, (k % 2 ? 0.02 : -0.02)], s: [(half * 0.55) / folds + 0.03, h - 0.06, d * 0.5], shape: 'cyl' })
      }
      return parts
    }
    case 'railing': {
      // glass panels between slim posts, a flat metal rail along the top
      const posts = Math.max(2, Math.round(w / 1.2) + 1), gap = w / (posts - 1)
      const parts: Part[] = [{ p: [0, h / 2 + 0.02, 0], s: [w - 0.02, h - 0.08, 0.012], color: '#dbe8ee', mat: 'glass' }, { p: [0, h - 0.015, 0], s: [w + 0.04, 0.03, Math.max(0.05, d)], r: 0.008 }]
      for (let k = 0; k < posts; k++) parts.push({ p: [-w / 2 + gap * k, h / 2, 0], s: [0.04, h, 0.04], r: 0.006 })
      return parts
    }
    case 'stove': {
      // a freestanding cooker: oven with a window, four rings on black glass, a row of knobs
      const top = 0.03
      const ring = (x: number, z: number, r: number): Part => ({ p: [x, h + 0.003, z], s: [r, 0.006, r], shape: 'cyl', color: '#3a3d42', mat: 'metal' })
      return [
        { p: [0, (h - top) / 2, 0], s: [w, h - top, d], r: 0.012 },
        { p: [0, h - top / 2, 0], s: [w, top, d], r: 0.006, color: '#16181b', mat: 'glass' },
        ring(-w / 4, -d / 4, 0.2), ring(w / 4, -d / 4, 0.16), ring(-w / 4, d / 5, 0.16), ring(w / 4, d / 5, 0.2),
        { p: [0, h * 0.42, d / 2 + 0.004], s: [w - 0.08, h * 0.5, 0.006], r: 0.01, color: '#22262b', mat: 'glass' },
        { p: [0, h * 0.72, d / 2 + 0.03], s: [w - 0.16, 0.018, 0.018], shape: 'cyl', rot: [0, 0, Math.PI / 2], color: CHROME, mat: 'metal' },
        ...[-0.36, -0.12, 0.12, 0.36].map((f): Part => ({ p: [f * w, h - top - 0.05, d / 2 + 0.012], s: [0.035, 0.024, 0.035], shape: 'cyl', rot: [Math.PI / 2, 0, 0], color: '#2a2b2e', mat: 'metal' })),
      ]
    }
    case 'wallcabinet': {
      // hung on the wall (its height off the floor is the piece's elevation): a box with doors, handles low
      const n = Math.max(1, Math.round(w / 0.6)), dw = w / n
      const parts: Part[] = [{ p: [0, h / 2, -0.01], s: [w, h, d - 0.02], r: 0.006 }]
      for (let k = 0; k < n; k++) {
        const x = -w / 2 + dw * (k + 0.5)
        parts.push({ p: [x, h / 2, d / 2 - 0.01], s: [dw - 0.006, h - 0.01, 0.02], r: 0.004 })
        parts.push({ p: [x + (k % 2 ? -1 : 1) * (dw / 2 - 0.05), 0.06, d / 2 + 0.008], s: [0.012, 0.1, 0.014], r: 0.005, color: CHROME, mat: 'metal' })
      }
      return parts
    }
    case 'cylinder':
      return [{ p: [0, h / 2, 0], s: [w, h, d], shape: 'cyl' }]
    default:
      return [{ p: [0, h / 2, 0], s: [w, h, d], r: Math.min(0.02, w / 8, d / 8, h / 8) }]
  }
}
