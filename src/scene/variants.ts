// The other styles of a piece (model.VARIANTS), built from the same parts as furniture.ts. Each scales from its
// footprint (w along x, d along z, h up; front = +z), so any size still looks right.
import type { Item, MaterialKind } from '../model'
import { mix } from '../themes'
import { parts, type Part } from './furniture'

const shade = (c: string, t: number) => mix(c, '#000000', t)
const tint = (c: string, t: number) => mix(c, '#ffffff', t)
const DARK_METAL = '#2a2b2e', WOOD_LEG = '#3a3027', LINEN = '#f4f1ea'
const leg = (x: number, z: number, h: number, r = 0.02, color?: string, mat?: MaterialKind): Part => ({ p: [x, h / 2, z], s: [r * 2, h, r * 2], shape: 'taper', color, mat })
const legs4 = (w: number, d: number, inset: number, h: number, r: number, color?: string, mat?: MaterialKind) =>
  [-1, 1].flatMap((sx) => [-1, 1].map((sz) => leg(sx * (w / 2 - inset), sz * (d / 2 - inset), h, r, color, mat)))

type P = Pick<Item, 'id' | 'kind' | 'size' | 'color' | 'shape' | 'frame' | 'variant' | 'material'>

/** The parts of a piece in a non-default style, or null for the default style. */
export function variantParts(item: P): Part[] | null {
  const { w, d, h } = item.size, c = item.color
  switch (`${item.kind}:${item.variant}`) {
    case 'chair:armchair': {
      const legH = 0.09, arm = Math.min(0.16, w * 0.2), back = Math.min(0.18, d * 0.24), seatH = Math.min(0.44, h * 0.5), cushT = 0.13
      const baseTop = seatH - cushT, body = shade(c, 0.08), innerW = w - arm * 2
      return [
        ...legs4(w, d, 0.06, legH, 0.02, WOOD_LEG, 'wood'),
        { p: [0, legH + (baseTop - legH) / 2, 0], s: [w, baseTop - legH, d], r: 0.04, color: body, mat: 'fabric' },
        { p: [0, baseTop + (h - baseTop) / 2, -d / 2 + back / 2], s: [innerW + 0.02, h - baseTop, back], r: 0.06, color: body, mat: 'fabric' },
        ...[-1, 1].map((sx): Part => ({ p: [sx * (w / 2 - arm / 2), legH + (h * 0.72 - legH) / 2, 0], s: [arm, h * 0.72 - legH, d], r: 0.06, color: body, mat: 'fabric' })),
        { p: [0, baseTop + cushT / 2, back / 2 + 0.01], s: [innerW - 0.01, cushT, d - back - 0.02], r: 0.05, color: c, mat: 'fabric' },
        { p: [0, seatH + (h - seatH) * 0.45, -d / 2 + back + 0.07], s: [innerW - 0.02, (h - seatH) * 0.8, 0.15], r: 0.06, color: c, mat: 'fabric', rot: [-0.14, 0, 0] },
      ]
    }
    case 'chair:office': {
      const seatH = Math.min(0.48, h * 0.46), seatT = 0.08, gasH = seatH - 0.12
      const out: Part[] = [{ p: [0, 0.06 + gasH / 2, 0], s: [0.05, gasH, 0.05], shape: 'cyl', color: DARK_METAL, mat: 'metal' }]
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2, r = Math.min(w, d) * 0.42
        out.push({ p: [Math.sin(a) * r / 2, 0.055, Math.cos(a) * r / 2], s: [0.05, 0.035, r], r: 0.01, rot: [0, a, 0], color: DARK_METAL, mat: 'metal' })
        out.push({ p: [Math.sin(a) * r, 0.025, Math.cos(a) * r], s: [0.05, 0.05, 0.05], shape: 'sphere', color: '#111214', mat: 'gloss' })
      }
      const backH = h - seatH - 0.08
      out.push(
        { p: [0, seatH - seatT / 2, 0.02], s: [w * 0.88, seatT, d * 0.82], r: 0.035, color: c, mat: 'fabric' },
        { p: [0, seatH + 0.08 + backH / 2, -d / 2 + 0.08], s: [w * 0.8, backH, 0.07], r: 0.035, color: c, mat: 'fabric', rot: [-0.1, 0, 0] },
        { p: [0, seatH + 0.04, -d / 2 + 0.1], s: [0.06, 0.16, 0.03], r: 0.01, color: DARK_METAL, mat: 'metal' },
        ...[-1, 1].flatMap((sx): Part[] => [
          { p: [sx * (w * 0.44), seatH + 0.11, 0], s: [0.05, 0.03, d * 0.42], r: 0.012, color: '#1c1d20', mat: 'matte' },
          { p: [sx * (w * 0.44), seatH + 0.04, -0.02], s: [0.025, 0.13, 0.025], color: DARK_METAL, mat: 'metal' },
        ]),
      )
      return out
    }
    case 'chair:stool': {
      const t = 0.05, r = Math.min(w, d) / 2
      return [
        { p: [0, h - t / 2, 0], s: [w, t, d], shape: 'cyl', color: c },
        ...[0, 1, 2, 3].map((k): Part => { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; return { p: [Math.sin(a) * r * 0.62, (h - t) / 2, Math.cos(a) * r * 0.62], s: [0.03, h - t, 0.03], shape: 'taper', color: shade(c, 0.15) } }),
        { p: [0, h * 0.3, 0], s: [r * 1.35, 0.018, r * 1.35], shape: 'cyl', color: DARK_METAL, mat: 'metal' },
      ]
    }
    case 'sofa:sectional': {
      // the main run along the back, a chaise on the right running the full depth
      const legH = 0.09, seatH = Math.min(0.44, h * 0.53), cushT = 0.14, baseTop = seatH - cushT, back = 0.2, arm = 0.17
      const md = Math.min(0.95, d * 0.6), chW = Math.min(0.9, w * 0.38), body = shade(c, 0.08)
      const mainW = w - chW, out: Part[] = [
        ...[[-w / 2 + 0.07, -d / 2 + 0.07], [w / 2 - 0.07, -d / 2 + 0.07], [-w / 2 + 0.07, -d / 2 + md - 0.07], [w / 2 - 0.07, d / 2 - 0.07], [w / 2 - chW + 0.07, d / 2 - 0.07]].map(([x, z]) => leg(x, z, legH, 0.02, WOOD_LEG, 'wood')),
        { p: [0, legH + (baseTop - legH) / 2, -d / 2 + md / 2], s: [w, baseTop - legH, md], r: 0.04, color: body, mat: 'fabric' },
        { p: [w / 2 - chW / 2, legH + (baseTop - legH) / 2, -d / 2 + md + (d - md) / 2], s: [chW, baseTop - legH, d - md], r: 0.04, color: body, mat: 'fabric' },
        { p: [0, baseTop + (h - baseTop) / 2, -d / 2 + back / 2], s: [w, h - baseTop, back], r: 0.06, color: body, mat: 'fabric' },
        { p: [-w / 2 + arm / 2, legH + (h * 0.72 - legH) / 2, -d / 2 + md / 2], s: [arm, h * 0.72 - legH, md], r: 0.06, color: body, mat: 'fabric' },
      ]
      const seats = Math.max(1, Math.round((mainW - arm) / 0.7)), sw = (mainW - arm) / seats
      for (let k = 0; k < seats; k++) {
        const x = -w / 2 + arm + sw * (k + 0.5)
        out.push({ p: [x, baseTop + cushT / 2, -d / 2 + back + (md - back) / 2], s: [sw - 0.012, cushT, md - back - 0.02], r: 0.055, color: c, mat: 'fabric' })
        out.push({ p: [x, seatH + (h - seatH) * 0.45, -d / 2 + back + 0.08], s: [sw - 0.02, (h - seatH) * 0.82, 0.16], r: 0.07, color: c, mat: 'fabric', rot: [-0.14, 0, 0] })
      }
      out.push(
        { p: [w / 2 - chW / 2, baseTop + cushT / 2, -d / 2 + back + (d - back) / 2], s: [chW - 0.02, cushT, d - back - 0.02], r: 0.055, color: c, mat: 'fabric' },
        { p: [w / 2 - chW / 2, seatH + (h - seatH) * 0.45, -d / 2 + back + 0.08], s: [chW - 0.03, (h - seatH) * 0.82, 0.16], r: 0.07, color: c, mat: 'fabric', rot: [-0.14, 0, 0] },
      )
      return out
    }
    case 'sofa:chesterfield': {
      // arms as high as the back, both rolled over at the top; low and deep seat
      const legH = 0.07, seatH = Math.min(0.42, h * 0.55), cushT = 0.12, baseTop = seatH - cushT, back = 0.22, arm = Math.min(0.2, w * 0.1)
      const body = shade(c, 0.05), roll = 0.14, innerW = w - arm * 2
      const out: Part[] = [
        ...legs4(w, d, 0.06, legH, 0.025, '#2b1d14', 'wood'),
        { p: [0, legH + (baseTop - legH) / 2, 0], s: [w, baseTop - legH, d], r: 0.03, color: body, mat: 'leather' },
        { p: [0, baseTop + (h - roll / 2 - baseTop) / 2, -d / 2 + back / 2], s: [w, h - roll / 2 - baseTop, back], r: 0.04, color: body, mat: 'leather' },
        { p: [0, h - roll / 2, -d / 2 + back / 2], s: [roll, w, roll], shape: 'cyl', rot: [0, 0, Math.PI / 2], color: body, mat: 'leather' },
        ...[-1, 1].flatMap((sx): Part[] => [
          { p: [sx * (w / 2 - arm / 2), legH + (h - roll / 2 - legH) / 2, 0], s: [arm, h - roll / 2 - legH, d], r: 0.04, color: body, mat: 'leather' },
          { p: [sx * (w / 2 - arm / 2), h - roll / 2, 0], s: [roll * 1.15, d, roll * 1.15], shape: 'cyl', rot: [Math.PI / 2, 0, 0], color: body, mat: 'leather' },
        ]),
      ]
      const n = innerW > 1.4 ? 3 : 2, cw = innerW / n
      for (let k = 0; k < n; k++) out.push({ p: [-innerW / 2 + cw * (k + 0.5), baseTop + cushT / 2, back / 2], s: [cw - 0.01, cushT, d - back - 0.03], r: 0.04, color: c, mat: 'leather' })
      // the buttoned back: rows of small dimples
      for (let row = 0; row < 2; row++) for (let k = 0; k < Math.round(innerW / 0.16); k++)
        out.push({ p: [-innerW / 2 + 0.08 + k * 0.16 + (row % 2) * 0.08, seatH + 0.12 + row * 0.14, -d / 2 + back + 0.003], s: [0.022, 0.022, 0.01], shape: 'sphere', color: shade(c, 0.35), mat: 'leather' })
      return out
    }
    case 'bed:platform': {
      const f = item.frame ?? '#c49a6c', base = 0.22, matt = 0.22, head = 0.05
      return [
        { p: [0, base / 2, 0.02], s: [w, base, d - 0.04], r: 0.01, color: f, mat: 'wood' },
        { p: [0, base + matt / 2, head / 2 + 0.03], s: [w - 0.08, matt, d - head - 0.1], r: 0.06, color: LINEN, mat: 'fabric' },
        { p: [0, base + matt + 0.03, d / 2 - (d - head) * 0.36 - 0.05], s: [w - 0.06, 0.07, (d - head) * 0.68], r: 0.035, color: c, mat: 'fabric' },
        { p: [0, h / 2, -d / 2 + head / 2], s: [w + 0.1, h, head], r: 0.01, color: f, mat: 'wood' },
        ...(w > 1.2 ? [-1, 1] : [0]).map((sx): Part => ({ p: [sx * Math.min(0.34, w / 4.5), base + matt + 0.07, -d / 2 + head + 0.25], s: [Math.min(0.62, w / 2.4), 0.14, 0.4], r: 0.07, color: '#ffffff', mat: 'fabric', rot: [-0.3, 0, 0] })),
      ]
    }
    case 'bed:canopy': {
      // the plain wooden bed under four posts joined by a canopy frame
      const f = item.frame ?? '#4a3324', post = 0.06, bedH = Math.min(1.1, h * 0.5)
      const bed = parts({ ...item, variant: undefined, frame: f, size: { w: w - post * 2, d: d - post * 2, h: bedH } })
      const top: Part[] = [
        ...[-1, 1].flatMap((sx) => [-1, 1].map((sz): Part => ({ p: [sx * (w / 2 - post / 2), h / 2, sz * (d / 2 - post / 2)], s: [post, h, post], r: 0.01, color: f, mat: 'wood' }))),
        ...[-1, 1].map((sz): Part => ({ p: [0, h - 0.03, sz * (d / 2 - post / 2)], s: [w, 0.06, 0.05], r: 0.01, color: f, mat: 'wood' })),
        ...[-1, 1].map((sx): Part => ({ p: [sx * (w / 2 - post / 2), h - 0.03, 0], s: [0.05, 0.06, d], r: 0.01, color: f, mat: 'wood' })),
      ]
      return [...bed, ...top]
    }
    case 'table:round': {
      const t = Math.min(0.035, h * 0.1)
      return [
        { p: [0, h - t / 2, 0], s: [w, t, d], shape: 'cyl' },
        { p: [0, (h - t) / 2, 0], s: [0.11, h - t - 0.03, 0.11], shape: 'cyl', color: shade(c, 0.1) },
        { p: [0, 0.015, 0], s: [Math.min(w, d) * 0.5, 0.03, Math.min(w, d) * 0.5], shape: 'cyl', color: shade(c, 0.1) },
      ]
    }
    case 'table:coffee': {
      const t = Math.min(0.05, h * 0.14), shelf = Math.min(0.12, h * 0.3)
      return [
        { p: [0, h - t / 2, 0], s: [w, t, d], r: 0.012 },
        { p: [0, shelf, 0], s: [w - 0.1, 0.02, d - 0.1], r: 0.004, color: shade(c, 0.12) },
        ...legs4(w, d, 0.05, h - t, 0.022, shade(c, 0.2)),
      ]
    }
    case 'cupboard:sliding': {
      const plinth = 0.06, gap = 0.006, half = w / 2
      return [
        { p: [0, plinth / 2, -0.01], s: [w - 0.02, plinth, d - 0.05], r: 0.004, color: shade(c, 0.4) },
        { p: [0, (h + plinth) / 2, -0.015], s: [w, h - plinth, d - 0.03], r: 0.006 },
        // two doors on two tracks, one a touch in front of the other
        { p: [-half / 2, (h + plinth) / 2, d / 2 - 0.02], s: [half + 0.02 - gap, h - plinth - 0.02, 0.022], r: 0.004, color: tint(c, 0.04) },
        { p: [half / 2, (h + plinth) / 2, d / 2 - 0.045], s: [half + 0.02 - gap, h - plinth - 0.02, 0.022], r: 0.004, color: tint(c, 0.04) },
        { p: [-0.05, h * 0.52, d / 2 - 0.007], s: [0.016, Math.min(0.6, h * 0.3), 0.012], r: 0.004, color: '#9a9a96', mat: 'metal' },
        { p: [0.05, h * 0.52, d / 2 - 0.032], s: [0.016, Math.min(0.6, h * 0.3), 0.012], r: 0.004, color: '#9a9a96', mat: 'metal' },
      ]
    }
    case 'wallcabinet:floatshelf': {
      // a plank with a few books and a pot on it; the footprint's height leaves room for them
      const t = 0.035, rnd = (n: number) => ((Math.sin(n * 91.7) + 1) / 2)
      const out: Part[] = [{ p: [0, t / 2, 0], s: [w, t, d], r: 0.004 }]
      let x = -w / 2 + 0.06
      for (let k = 0; k < 6 && x < -w / 2 + w * 0.45; k++) {
        const bw = 0.025 + rnd(k) * 0.02, bh = Math.min(h - t, 0.13 + rnd(k + 3) * 0.05)
        out.push({ p: [x + bw / 2, t + bh / 2, 0], s: [bw, bh, d * 0.7], r: 0.002, color: ['#7a4b3a', '#2f4858', '#c9a227', '#6b7f5e', '#8a3b3b', '#e8e1d5'][k], mat: 'matte' })
        x += bw + 0.004
      }
      out.push({ p: [w * 0.3, t + 0.05, 0], s: [0.1, 0.1, 0.1], shape: 'cyl', color: '#e9e5dd', mat: 'matte' }, { p: [w * 0.3, t + 0.14, 0], s: [0.14, 0.1, 0.14], shape: 'sphere', color: '#4d7a4a', mat: 'matte' })
      return out
    }
    case 'wallcabinet:glass': {
      // a frame with glass doors; a warm light strip under the top shelf shows through
      const t = 0.02, n = w > 0.8 ? 2 : 1, dw = w / n
      const out: Part[] = [
        { p: [0, h / 2, -d / 2 + 0.01], s: [w, h, 0.02], color: shade(c, 0.05) },
        { p: [0, t / 2, 0], s: [w, t, d], r: 0.003 }, { p: [0, h - t / 2, 0], s: [w, t, d], r: 0.003 },
        { p: [-w / 2 + t / 2, h / 2, 0], s: [t, h, d], r: 0.003 }, { p: [w / 2 - t / 2, h / 2, 0], s: [t, h, d], r: 0.003 },
        { p: [0, h * 0.5, 0], s: [w - t * 2, 0.015, d - 0.03], color: tint(c, 0.2) },
        { p: [0, h - t - 0.012, -d / 2 + 0.06], s: [w - t * 3, 0.012, 0.02], color: '#ffd9a0', mat: 'glow' },
        { p: [-w * 0.18, h * 0.5 + 0.09, -0.02], s: [0.1, 0.16, 0.1], shape: 'cyl', color: '#e9e5dd', mat: 'matte' },
        { p: [w * 0.2, t + 0.07, -0.02], s: [0.14, 0.14, 0.14], shape: 'sphere', color: '#4d7a4a', mat: 'matte' },
      ]
      for (let k = 0; k < n; k++) {
        const x = -w / 2 + dw * (k + 0.5)
        out.push({ p: [x, h / 2, d / 2 - 0.01], s: [dw - 0.012, h - 0.012, 0.008], color: '#dfeef2', mat: 'glass' })
        out.push({ p: [x + (k ? -1 : 1) * (dw / 2 - 0.05), h * 0.4, d / 2 + 0.005], s: [0.012, 0.12, 0.012], color: '#9a9a96', mat: 'metal' })
      }
      return out
    }
  }
  return null
}
