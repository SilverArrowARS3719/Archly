// The 15 colour combos. In each, the first two colours are the main pair (the ground and the second
// ground), the third is the accent that gives it some salt. Everything else (text, muted text,
// surfaces, button text) is derived so it stays readable on every combo.

export type Palette = { id: string; name: string; colors: [string, string, string] }

export const PALETTES: Palette[] = [
  { id: 'sapphire', name: 'Sapphire · Ocean Cyan · Neon Jade', colors: ['#0f3d91', '#18b4d8', '#1fe0a8'] },
  { id: 'petrol', name: 'Petrol · Ice White · Signal Lime', colors: ['#0b3a46', '#eef6f8', '#c6f432'] },
  { id: 'pool-ink', name: 'Pool Blue · Arcade Ink · Bubblegum', colors: ['#3fb6e6', '#16132b', '#ff6fb5'] },
  { id: 'dawn', name: 'Dawn Rose · Black Cherry · First Light', colors: ['#e7a3a6', '#3b0d1f', '#fff5e4'] },
  { id: 'midnight', name: 'Midnight Navy · Cloud White · Electric Lime', colors: ['#0b1a3a', '#f4f6fa', '#b8ff1f'] },
  { id: 'paper', name: 'Paper White · Ink Black · Cornflower', colors: ['#f8f6f1', '#121316', '#6495ed'] },
  { id: 'lemon', name: 'Lemon · Cobalt · Hot Pink', colors: ['#fff04d', '#0047ab', '#ff3d8b'] },
  { id: 'ice', name: 'Ice Blue · Midnight Ink · Vermilion', colors: ['#d9eefb', '#0e1a2b', '#e34234'] },
  { id: 'forest', name: 'Forest · Ivory · Coral', colors: ['#1f4d3a', '#fbf8ef', '#ff7f61'] },
  { id: 'sugar', name: 'Sugar Violet · Vanilla Cream · Cherry Red', colors: ['#b49ddb', '#fbf1d9', '#d2042d'] },
  { id: 'pool-cocoa', name: 'Pool Blue · Dark Cocoa · Solar Yellow', colors: ['#3fb6e6', '#3b2418', '#ffc727'] },
  { id: 'porcelain', name: 'Porcelain · Carbon · Ultramarine', colors: ['#f3f1ec', '#1c1c1e', '#2a3cff'] },
  { id: 'mandarin', name: 'Mandarin Orange · Forest Green · Crest Yellow', colors: ['#f58025', '#1f5a32', '#ffd23f'] },
  { id: 'onyx', name: 'Onyx Black · Electric Indigo · Tropical Mint', colors: ['#0f0f11', '#5b2bff', '#3ee6b4'] },
  { id: 'teal', name: 'Teal Blue · Navy Blue · Crimson Pink', colors: ['#1f7a8c', '#14213d', '#e0245e'] },
]

export const DEFAULT_PALETTE = 'paper'
export const THEME_KEY = 'room-planner:theme'

// --- colour maths (sRGB, WCAG contrast) ---
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
export const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)) }
const lum = (h: string) => {
  const [r, g, b] = hex(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
export const isDark = (h: string) => lum(h) < 0.18

/** The best text colour on a ground: the preferred colour when it reads at `need`:1, else a near-black or
 *  near-white tinted toward the preferred one (whichever reads better). */
function inkOn(ground: string, preferred: string, need: number) {
  if (contrast(preferred, ground) >= need) return preferred
  const dark = mix('#0d0e10', preferred, 0.12), light = mix('#ffffff', preferred, 0.06)
  return contrast(dark, ground) >= contrast(light, ground) ? dark : light
}
/** Muted text: as far toward the ground as it can go while still reading at `need`:1 (4.5 for labels;
 *  the home page asks 7 because its grey runs as body text: the hero's lead, a heading's second half). */
function mutedOn(ground: string, ink: string, need = 4.6) {
  for (let t = 0.45; t > 0; t -= 0.025) { const m = mix(ink, ground, t); if (contrast(m, ground) >= need) return m }
  return ink
}

export type Theme = {
  id: string
  bg: string; surface: string; ink: string; muted: string; line: string
  inv: string; invSurface: string; invInk: string; invMuted: string
  accent: string; accentInk: string
  action: string; actionInk: string // the filled main button: the accent when it stands out on the ground, else the second colour
  invAction: string; invActionInk: string
  dark: boolean
}

/** A mid-tone ground (teal, a mid blue) can be too light for white text and too dark for black: nudge it
 *  toward the side that reads better, a few percent at a time, until text on it reaches 4.5:1. */
function readableGround(g: string) {
  const toDark = contrast('#ffffff', g) >= contrast('#0d0e10', g)
  let out = g
  // 5:1 against pure white or black leaves room for the ink's slight tint (inkOn) to stay above 4.5:1
  for (let t = 0.03; t <= 0.4 && Math.max(contrast('#ffffff', out), contrast('#0d0e10', out)) < 5; t += 0.03) out = mix(g, toDark ? '#000000' : '#ffffff', t)
  return out
}

export function derive(p: Palette): Theme {
  const [g0, s0, acc] = p.colors
  const g = readableGround(g0), second = readableGround(s0)
  const ink = inkOn(g, second, 7)
  const invInk = inkOn(second, g, 7)
  const action = contrast(acc, g) >= 3 ? acc : second
  const invAction = contrast(acc, second) >= 3 ? acc : g
  const btnInk = (c: string) => (contrast('#ffffff', c) >= contrast('#0d0e10', c) ? '#ffffff' : '#0d0e10')
  return {
    id: p.id,
    bg: g, surface: mix(g, ink, 0.06), ink, muted: mutedOn(g, ink), line: mix(g, ink, 0.14),
    inv: second, invSurface: mix(second, invInk, 0.07), invInk, invMuted: mutedOn(second, invInk),
    accent: acc, accentInk: btnInk(acc),
    action, actionInk: btnInk(action),
    invAction, invActionInk: btnInk(invAction),
    dark: isDark(g),
  }
}

/** CSS variables for the planner app: the bar on the palette's own ground, the panel a soft tint of it. */
export function appTokens(t: Theme): Record<string, string> {
  const panel = t.dark ? mix(t.bg, '#0d0e10', 0.5) : mix(t.bg, '#ffffff', 0.84)
  const text = contrast('#15171b', panel) >= contrast('#f3f4f6', panel) ? '#15171b' : '#f3f4f6'
  const accent = contrast(t.action, panel) >= 3 ? t.action : contrast(t.inv, panel) >= 3 ? t.inv : text
  const accentInk = contrast('#ffffff', accent) >= contrast('#0d0e10', accent) ? '#ffffff' : '#0d0e10'
  return {
    '--bar': t.bg, '--bar-ink': t.ink, '--bar-muted': t.muted, '--bar-line': t.line,
    '--bar-btn': mix(t.bg, t.ink, 0.08), '--bar-btn-hover': mix(t.bg, t.ink, 0.14),
    '--bg': mix(panel, text, 0.03), '--panel': panel, '--text': text, '--muted': mutedOn(panel, text),
    '--line': mix(panel, text, 0.12), '--field': t.dark ? mix(panel, '#000000', 0.25) : '#ffffff',
    '--hover': mix(panel, text, 0.05),
    '--accent': accent, '--accent-ink': accentInk, '--accent-soft': mix(accent, panel, 0.86),
    '--bar-accent': t.action, '--bar-accent-ink': t.actionInk,
    '--spice': t.accent,
  }
}

/** The taste kit's page tokens (system.css --p-*) for the home page. `--spice` is the raw third colour,
 *  for small marks and the hero's lit frame; links and buttons use the accent only where it reads. */
export function landingTokens(t: Theme): Record<string, string> {
  const accent = contrast(t.accent, t.bg) >= 3 ? t.accent : t.action
  const invAccent = contrast(t.accent, t.inv) >= 3 ? t.accent : t.invAction
  const ink = (c: string) => (contrast('#ffffff', c) >= contrast('#0d0e10', c) ? '#ffffff' : '#0d0e10')
  return {
    '--p-bg': t.bg, '--p-surface': t.surface, '--p-ink': t.ink, '--p-muted': mutedOn(t.surface, t.ink, 7),
    '--p-accent': accent, '--p-accent-ink': ink(accent), '--p-action': t.action, '--p-action-ink': t.actionInk,
    '--p-inv-bg': t.inv, '--p-inv-surface': t.invSurface, '--p-inv-ink': t.invInk, '--p-inv-muted': mutedOn(t.invSurface, t.invInk, 7),
    '--p-inv-accent': invAccent, '--p-inv-accent-ink': ink(invAccent), '--p-inv-action': t.invAction, '--p-inv-action-ink': t.invActionInk,
    '--spice': t.accent, '--second': t.inv,
  }
}
export const VARS_KEY = 'room-planner:theme-vars' // the last tokens, applied before first paint (index.html head)

export const paletteById = (id: string | null | undefined) => PALETTES.find((p) => p.id === id) ?? PALETTES.find((p) => p.id === DEFAULT_PALETTE)!

export function savedPaletteId(): string {
  try { return localStorage.getItem(THEME_KEY) ?? DEFAULT_PALETTE } catch { return DEFAULT_PALETTE }
}
export function savePaletteId(id: string) {
  try { localStorage.setItem(THEME_KEY, id) } catch { /* storage blocked: the choice lasts this visit only */ }
}
