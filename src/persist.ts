import { account, supabase } from './auth/account'
import { DEFAULT_LSHAPE, emptyProject, FLOOR_STYLES, HINGES, ITEM_KINDS, ItemKind, MATERIALS, Project, VARIANTS } from './model'

const APP = 'room-planner'
const VERSION = 1
export const AUTOSAVE_KEY = 'room-planner:autosave'

export function serialize(project: Project): string {
  return JSON.stringify({ app: APP, version: VERSION, project }, null, 2)
}

/** The biggest project file we open; a real house is well under 1 MB. */
export const MAX_FILE = 5 * 1024 * 1024

/** Parse a saved file. Throws an Error with a readable message if the file is not ours or is broken.
 *  A file is untrusted: every number must be in a sensible range and every colour a plain #hex, so a file
 *  can neither blank the view with absurd sizes nor make the browser fetch another site through `url(…)`. */
export function parseProject(text: string): Project {
  if (text.length > MAX_FILE) throw new Error('This file is too big to be an Archly project.')
  let data: any
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This file is not an Archly project (not valid JSON).')
  }
  if (data?.app !== APP) throw new Error('This file is not an Archly project.')
  if (typeof data.version !== 'number' || data.version > VERSION)
    throw new Error('This project was saved by a newer version of Archly.')
  const p = data.project
  const ok =
    p && name(p.name) &&
    Array.isArray(p.rooms) && p.rooms.length <= 200 && p.rooms.every(validRoom) &&
    Array.isArray(p.items) && p.items.length <= 3000 && p.items.every(validItem) &&
    Array.isArray(p.lights) && p.lights.length <= 100 && p.lights.every(validLight) &&
    p.sun && in_(p.sun.azimuth, -360, 360) && in_(p.sun.elevation, -90, 90) && in_(p.sun.intensity, 0, 50)
  if (!ok) throw new Error('This project file is damaged and could not be opened.')
  // keep only the fields the planner knows, so nothing smuggled in rides along into every later save
  return {
    name: p.name,
    sun: { azimuth: p.sun.azimuth, elevation: p.sun.elevation, intensity: p.sun.intensity },
    rooms: p.rooms.map((r: any) => ({
      id: r.id, name: r.name, origin: { x: r.origin.x, z: r.origin.z }, ...(r.heading === undefined ? {} : { heading: r.heading }),
      walls: r.walls.map((w: any) => ({ length: w.length, turn: w.turn })), height: r.height, wallThickness: r.wallThickness,
      floorColor: r.floorColor, floorStyle: r.floorStyle ?? 'wood', wallColor: r.wallColor, ...(r.ceilingColor ? { ceilingColor: r.ceilingColor } : {}), // floor styles came later: old files get wood
      openings: r.openings.map((o: any) => ({ id: o.id, wallIndex: o.wallIndex, kind: o.kind, offset: o.offset, width: o.width, height: o.height, sill: o.sill, ...(o.hinge === undefined ? {} : { hinge: o.hinge }) })),
      ...(r.level ? { level: r.level } : {}),
    })),
    items: p.items.map((i: any) => ({
      id: i.id, kind: i.kind, name: i.name, size: { w: i.size.w, d: i.size.d, h: i.size.h }, pos: { x: i.pos.x, z: i.pos.z }, rotY: i.rotY,
      color: i.color, material: i.material, ...(i.elevation ? { elevation: i.elevation } : {}), ...(i.frame ? { frame: i.frame } : {}), ...(i.variant ? { variant: i.variant } : {}), ...(i.level ? { level: i.level } : {}),
      ...(i.kind === 'ltable' ? { shape: i.shape ? { deskDepth: i.shape.deskDepth, returnWidth: i.shape.returnWidth, returnLeft: i.shape.returnLeft } : { ...DEFAULT_LSHAPE } } : {}),
    })),
    lights: p.lights.map((l: any) => ({ id: l.id, kind: l.kind, pos: { x: l.pos.x, y: l.pos.y, z: l.pos.z }, color: l.color, intensity: l.intensity, ...(l.level ? { level: l.level } : {}) })),
  } as Project
}

const num = (v: unknown): v is number => typeof v === 'number' && isFinite(v)
const in_ = (v: unknown, lo: number, hi: number) => num(v) && v >= lo && v <= hi
const id = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 64
const name = (v: unknown) => typeof v === 'string' && v.length <= 120
const hex = (v: unknown) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) // never url(…) or anything else CSS reads
const FAR = 1000 // m from the origin: room for any house, nowhere near where numbers break the drawing
const floor = (v: unknown) => v === undefined || (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 9)
const validRoom = (r: any) =>
  r && id(r.id) && name(r.name) && floor(r.level) && in_(r.origin?.x, -FAR, FAR) && in_(r.origin?.z, -FAR, FAR) && (r.heading === undefined || in_(r.heading, -360, 360)) &&
  Array.isArray(r.walls) && r.walls.length >= 3 && r.walls.length <= 64 && r.walls.every((w: any) => in_(w?.length, 0.01, 200) && in_(w?.turn, -180, 180)) &&
  in_(r.height, 0.3, 20) && in_(r.wallThickness, 0.01, 2) && hex(r.floorColor) && hex(r.wallColor) && (r.ceilingColor === undefined || hex(r.ceilingColor)) &&
  (r.floorStyle === undefined || (FLOOR_STYLES as readonly string[]).includes(r.floorStyle)) &&
  Array.isArray(r.openings) && r.openings.length <= 128 &&
  r.openings.every((o: any) => o && id(o.id) && (o.kind === 'door' || o.kind === 'window') &&
    Number.isInteger(o.wallIndex) && o.wallIndex >= 0 && o.wallIndex < r.walls.length &&
    in_(o.offset, 0, 200) && in_(o.width, 0.05, 50) && in_(o.height, 0.05, 20) && in_(o.sill, 0, 20) &&
    (o.hinge === undefined || (HINGES as readonly string[]).includes(o.hinge)))
const validItem = (i: any) =>
  i && id(i.id) && (ITEM_KINDS as readonly string[]).includes(i.kind) && name(i.name) && floor(i.level) &&
  in_(i.size?.w, 0.01, 50) && in_(i.size?.d, 0.01, 50) && in_(i.size?.h, 0.001, 20) &&
  in_(i.pos?.x, -FAR, FAR) && in_(i.pos?.z, -FAR, FAR) && in_(i.rotY, -10, 10) && (i.elevation === undefined || in_(i.elevation, 0, 20)) &&
  hex(i.color) && (i.frame === undefined || hex(i.frame)) && (i.variant === undefined || !!VARIANTS[i.kind as ItemKind]?.some((v) => v.id === i.variant)) && (MATERIALS as readonly string[]).includes(i.material) &&
  (i.shape === undefined || (in_(i.shape.deskDepth, 0.01, 50) && in_(i.shape.returnWidth, 0.01, 50) && typeof i.shape.returnLeft === 'boolean'))
const validLight = (l: any) =>
  l && id(l.id) && (l.kind === 'ceiling' || l.kind === 'lamp') && floor(l.level) &&
  in_(l.pos?.x, -FAR, FAR) && in_(l.pos?.y, 0, 20) && in_(l.pos?.z, -FAR, FAR) && in_(l.intensity, 0, 200) && hex(l.color)

/** Each account keeps its own plan, so someone logging in after you on this computer never sees yours. */
const userKey = () => { const s = account.session(); return s ? `${AUTOSAVE_KEY}:${s.email}` : AUTOSAVE_KEY }

function loadAutosaveText(key: string): string | null {
  let text = localStorage.getItem(key)
  // the plan made before accounts existed goes to the first account that logs in here, once
  if (!text && key !== AUTOSAVE_KEY && (text = localStorage.getItem(AUTOSAVE_KEY))) {
    localStorage.setItem(key, text)
    localStorage.removeItem(AUTOSAVE_KEY)
  }
  return text
}

export function loadAutosave(): Project {
  try {
    const key = userKey()
    const text = loadAutosaveText(key)
    if (text) {
      try { return parseProject(text) } catch (e) {
        // keep the unreadable copy aside instead of letting the next save overwrite it
        localStorage.setItem(key + ':unreadable', text)
        throw e
      }
    }
  } catch {
    // storage blocked or autosave damaged: start fresh rather than crash
  }
  return emptyProject()
}

export function writeAutosave(project: Project): boolean {
  const text = serialize(project)
  // never save what could not be opened again: a plan that fails its own checks would load as an empty one
  try { parseProject(text) } catch { return false }
  pushSoon(text)
  try {
    localStorage.setItem(userKey(), text)
    localStorage.setItem(userKey() + ':at', String(Date.now()))
    return true
  } catch {
    return false
  }
}

// Online copy: one row per account in Supabase's `plans` table, which row level security keeps to its owner.
// This browser's copy saves at once; the account's follows 2 s after the last change.
let pending: string | null = null
let pushTimer: ReturnType<typeof setTimeout> | undefined
/** Where the latest change is: 'saving' on its way, 'saved' in the account, 'offline' on this device only. */
export type CloudState = 'idle' | 'saving' | 'saved' | 'offline'
let cloud: CloudState = 'idle'
const cloudSubs = new Set<() => void>()
const setCloud = (c: CloudState) => { cloud = c; cloudSubs.forEach((f) => f()) }
export const cloudState = { get: () => cloud, subscribe: (f: () => void) => { cloudSubs.add(f); return () => { cloudSubs.delete(f) } } }
function pushSoon(text: string) {
  if (account.session()) setCloud('saving')
  pending = text
  clearTimeout(pushTimer)
  pushTimer = setTimeout(() => void flushCloud(), 2000)
}

/** Sends the latest change to the account now (before logging out, say). False when it could not get there. */
export async function flushCloud(): Promise<boolean> {
  clearTimeout(pushTimer)
  const s = account.session(), text = pending
  pending = null
  if (!s || text === null) return !!s
  const { error } = await supabase.from('plans').upsert({ user_id: s.id, data: JSON.parse(text), updated_at: new Date().toISOString() })
  if (error) pending ??= text // offline: the next change tries again, and the next visit sends this browser's copy
  setCloud(error ? 'offline' : pending ? 'saving' : 'saved')
  return !error
}

/** The Save button: this browser's copy and the account's, now. */
export async function saveNow(project: Project): Promise<boolean> {
  writeAutosave(project) // also queues the account's copy, which goes now instead of in 2 s
  return flushCloud()
}

/** Before the planner opens: whichever copy is newer wins, the account's or this browser's. */
export async function syncCloud() {
  const s = account.session()
  if (!s) return
  try {
    const key = userKey()
    const { data, error } = await supabase.from('plans').select('data, updated_at').eq('user_id', s.id).maybeSingle()
    if (error) return // offline: work from this browser's copy
    const cloudAt = data ? Date.parse(data.updated_at) : 0
    if (data && cloudAt > Number(localStorage.getItem(key + ':at') ?? 0)) {
      const text = JSON.stringify(data.data)
      parseProject(text) // a damaged online copy never replaces a good one here
      localStorage.setItem(key, text)
      localStorage.setItem(key + ':at', String(cloudAt))
    } else {
      // newer here, or nothing online yet (the plan made before this account): send it up
      const text = loadAutosaveText(key)
      if (text) { pending = text; await flushCloud() }
    }
  } catch {
    // storage blocked or a damaged online copy: keep this browser's plan
  }
}

export function downloadProject(project: Project) {
  const blob = new Blob([serialize(project)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${project.name.replace(/[\\/:*?"<>|]+/g, '_') || 'project'}.room.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function pickProjectFile(): Promise<Project> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      if (file.size > MAX_FILE) return reject(new Error('This file is too big to be an Archly project.')) // before reading a gigabyte into memory
      try {
        resolve(parseProject(await file.text()))
      } catch (e) {
        reject(e)
      }
    }
    input.click()
  })
}
