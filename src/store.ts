import { create } from 'zustand'
import { clampToRoom, demoProject, inRoom, levelOf, Project, Pt, roomCenter, turnRoom, uid } from './model'
import { loadAutosave } from './persist'
import { savedPaletteId, savePaletteId } from './themes'

export type Selection = { kind: 'item' | 'light' | 'room'; id: string } | null
export type ViewName = 'plan' | 'corner' | 'eye' | 'walk'
export type WallMode = 'up' | 'cutaway' | 'down'
export type Tab = 'furniture' | 'room' | 'lights'
export type Walker = { person: 'man' | 'woman'; camera: 'first' | 'third' }

type State = {
  project: Project
  selected: Selection
  /** More pieces picked with Shift-click, beside the selected one; they move, turn and go together. */
  group: string[]
  /** The floor being worked on: drawn rooms, added furniture and lights go on it; higher floors are hidden. */
  level: number
  past: Project[]
  future: Project[]
  view: { name: ViewName; n: number } // n changes on every click so the same view can be re-applied
  focus: { x: number; y: number; z: number; n: number } | null
  showLabels: boolean
  wallMode: WallMode
  dragging: boolean
  palette: string
  quality: 'high' | 'fast' // high adds soft corner shading (ambient occlusion); fast is for older laptops
  tab: Tab
  /** The room being drawn on the plan: the corners placed so far (null when not drawing). */
  drawing: Pt[] | null
  /** Drawing a closed room, or a corridor: a band of corridorWidth around the clicked middle line. */
  drawKind: 'room' | 'corridor'
  corridorWidth: number
  /** The pen snaps to angles, 5 cm lengths and other corners; off draws exactly where you click. */
  snap: boolean
  /** Clicking a wall on the plan puts this in it, centred where you click. */
  placing: 'door' | 'window' | null
  /** Lines a dragged room has snapped to, drawn on the plan while dragging. */
  guides: { x?: number; z?: number } | null
  walker: Walker
  zoom: { dir: 1 | -1; n: number } | null // a zoom button press (n tells two presses apart)
  /** Change the project. Edits within 400 ms of each other become one undo step,
   *  so typing "180" is one step, not three. Pass record=false while dragging. */
  update: (recipe: (p: Project) => void, record?: boolean) => void
  commit: () => void // save an undo point now (start of a drag)
  replace: (p: Project) => void
  undo: () => void
  redo: () => void
  select: (s: Selection) => void
  setView: (name: ViewName) => void
  set: (s: Partial<Pick<State, 'showLabels' | 'focus' | 'wallMode' | 'dragging' | 'quality' | 'tab' | 'drawing' | 'guides' | 'walker' | 'zoom' | 'group' | 'level' | 'drawKind' | 'corridorWidth' | 'snap' | 'placing'>>) => void
  setPalette: (id: string) => void
}

/** `app.html?demo`: the furnished sample room the home page embeds. It never reads or writes your saved project. */
const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '')
export const DEMO = params.has('demo')
// the demo can open on a view and with one kind of furniture selected (the home page's pictures use this)
const START_VIEW = (['plan', 'corner', 'eye'] as const).find((v) => v === params.get('view')) ?? 'corner'
const demo = DEMO ? demoProject() : null
const START_SELECT = demo?.items.find((i) => i.kind === params.get('select'))
const START_WALLS = (['up', 'cutaway', 'down'] as const).find((v) => v === params.get('walls')) ?? 'cutaway'

const MAX_HISTORY = 50
let lastRecord = 0

/** After an edit, give back the very same objects for every room, item and light that did not change,
 *  so only what changed redraws (a dragged chair moves; the walls and the other furniture stay put). */
export function keepUnchanged(prev: Project, next: Project): Project {
  const same = <T extends { id: string }>(a: T[], b: T[]): T[] => {
    const old = new Map(a.map((x) => [x.id, x]))
    const out = b.map((x) => { const o = old.get(x.id); return o && JSON.stringify(o) === JSON.stringify(x) ? o : x })
    return out.length === a.length && out.every((x, i) => x === a[i]) ? a : out
  }
  const rooms = same(prev.rooms, next.rooms), items = same(prev.items, next.items), lights = same(prev.lights, next.lights)
  const rest = (p: Project) => JSON.stringify({ ...p, rooms: 0, items: 0, lights: 0 })
  if (rooms === prev.rooms && items === prev.items && lights === prev.lights && rest(prev) === rest(next)) return prev
  return { ...next, rooms, items, lights }
}

/** The room you are working on: the selected room, or the room the selected piece or light stands in.
 *  Eye level and walking start there. */
export function workingRoom(p: Project, sel: Selection | null) {
  if (sel?.kind === 'room') return p.rooms.find((r) => r.id === sel.id)
  const o = sel?.kind === 'item' ? p.items.find((i) => i.id === sel.id) : sel?.kind === 'light' ? p.lights.find((l) => l.id === sel.id) : undefined
  return o ? p.rooms.find((r) => levelOf(r) === levelOf(o) && inRoom(r, o.pos)) : undefined
}
let lastWorking: string | null = null // remembered across the walk, which clears the selection
/** The room a view change should open in: the one you were working on when you switched, if any. */
export const viewRoom = (p: Project) => p.rooms.find((r) => r.id === lastWorking)

const startProject = demo ?? loadAutosave()

export const useStore = create<State>((set, get) => ({
  project: startProject,
  selected: START_SELECT ? { kind: 'item', id: START_SELECT.id } : null,
  group: [],
  level: 0,
  past: [],
  future: [],
  view: { name: DEMO || startProject.rooms.length ? START_VIEW : 'plan', n: 0 }, // an empty plan opens where you draw
  focus: null,
  showLabels: true,
  wallMode: START_WALLS,
  dragging: false,
  palette: savedPaletteId(),
  quality: 'high',
  tab: 'furniture',
  drawing: null,
  drawKind: 'room',
  corridorWidth: 1.2,
  snap: true,
  placing: null,
  guides: null,
  walker: { person: 'woman', camera: 'third' },
  zoom: null,

  update: (recipe, record = true) => {
    const { project, past } = get()
    const next = keepUnchanged(project, (() => { const n = structuredClone(project); recipe(n); return n })())
    if (next === project) return
    const now = Date.now()
    const push = record && now - lastRecord > 400
    if (record) lastRecord = now
    set({ project: next, future: [], ...(push ? { past: [...past, project].slice(-MAX_HISTORY) } : {}) })
  },
  commit: () => {
    lastRecord = 0
    set((s) => ({ past: [...s.past, s.project].slice(-MAX_HISTORY), future: [] }))
  },
  replace: (p) => set((s) => ({ project: p, selected: null, past: [...s.past, s.project].slice(-MAX_HISTORY), future: [] })),
  undo: () => {
    const { past, project, future } = get()
    if (!past.length) return
    lastRecord = 0
    set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future], selected: keepSel(get().selected, past[past.length - 1]) })
  },
  redo: () => {
    const { past, project, future } = get()
    if (!future.length) return
    lastRecord = 0
    set({ project: future[0], future: future.slice(1), past: [...past, project], selected: keepSel(get().selected, future[0]) })
  },
  // selecting a room opens its editor in the Rooms tab
  select: (selected) => set(selected?.kind === 'room' ? { selected, group: [], tab: 'room' } : { selected, group: [] }),
  // walking clears the selection: its editor and floating bar have no place in a walk
  setView: (name) => set((s) => {
    lastWorking = workingRoom(s.project, s.selected)?.id ?? lastWorking
    return { view: { name, n: s.view.n + 1 }, drawing: name === 'plan' ? s.drawing : null, placing: name === 'plan' ? s.placing : null, selected: name === 'walk' ? null : s.selected }
  }),
  set: (s) => set(s),
  setPalette: (id) => { savePaletteId(id); set({ palette: id }) },
}))

// development only: lets the browser console (and tests driving the page) read the state
if (import.meta.env?.DEV && typeof window !== 'undefined') (window as any).__store = useStore

// Drop the selection if undo/redo removed the selected thing.
function keepSel(sel: Selection, p: Project): Selection {
  if (!sel) return null
  const list = sel.kind === 'item' ? p.items : sel.kind === 'light' ? p.lights : p.rooms
  return list.some((x) => x.id === sel.id) ? sel : null
}

/** The furniture and lights standing in a room (by where their middle is), so they move with it. */
export function roomContents(p: Project, roomId: string) {
  const room = p.rooms.find((r) => r.id === roomId)
  if (!room) return { items: [] as string[], lights: [] as string[] }
  const here = (x: { level?: number }) => levelOf(x) === levelOf(room)
  return {
    items: p.items.filter((i) => here(i) && inRoom(room, i.pos)).map((i) => i.id),
    lights: p.lights.filter((l) => here(l) && inRoom(room, l.pos)).map((l) => l.id),
  }
}

/** Move a room and everything in it by (dx, dz). */
export function shiftRoom(p: Project, roomId: string, dx: number, dz: number, contents = roomContents(p, roomId)) {
  const room = p.rooms.find((r) => r.id === roomId)
  if (!room) return
  room.origin = { x: round(room.origin.x + dx), z: round(room.origin.z + dz) }
  for (const i of p.items) if (contents.items.includes(i.id)) i.pos = { x: round(i.pos.x + dx), z: round(i.pos.z + dz) }
  for (const l of p.lights) if (contents.lights.includes(l.id)) { l.pos.x = round(l.pos.x + dx); l.pos.z = round(l.pos.z + dz) }
}

/** The pieces an action works on: the selected one and any Shift-clicked with it. */
export function pickedItems(s: { selected: Selection; group: string[] }): string[] {
  return s.selected?.kind === 'item' ? [s.selected.id, ...s.group.filter((g) => g !== s.selected!.id)] : []
}

/** Shift-click: add a piece to the selection, or take it out again. */
export function toggleInGroup(id: string) {
  const s = useStore.getState()
  if (s.selected?.kind !== 'item') return s.select({ kind: 'item', id })
  if (s.selected.id === id) {
    // taking out the main one: the next in the group takes its place
    const [next, ...rest] = s.group
    return next ? useStore.setState({ selected: { kind: 'item', id: next }, group: rest }) : s.select(null)
  }
  s.set({ group: s.group.includes(id) ? s.group.filter((g) => g !== id) : [...s.group, id] })
}

/** Actions on whatever is selected. Shared by the keyboard, the floating bar and the side panel. */
export const actions = {
  rotate(deg: number) {
    const s = useStore.getState(), sel = s.selected
    if (sel?.kind === 'item') {
      const ids = pickedItems(s)
      s.update((p) => {
        for (const i of p.items) if (ids.includes(i.id)) { i.rotY = normAngle(i.rotY + (deg * Math.PI) / 180); i.pos = clampToRoom(p.rooms, i, i.pos, i.pos.x, i.pos.z) } // turned by a wall, it stays out of it
      })
    } else if (sel?.kind === 'room') {
      // turn the room about its middle, and its furniture and lights with it
      s.update((p) => {
        const room = p.rooms.find((r) => r.id === sel.id)
        if (!room) return
        const inside = roomContents(p, room.id)
        const c = roomCenter(room)
        // the planner's turns go from +x toward -z (three.js), the room's from +x toward +z
        const d = -deg, r = (d * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r)
        const spin = (pt: { x: number; z: number }) => {
          const ox = pt.x - c.x, oz = pt.z - c.z
          pt.x = round(c.x + ox * cos - oz * sin); pt.z = round(c.z + ox * sin + oz * cos)
        }
        Object.assign(room, turnRoom(room, d))
        for (const i of p.items) if (inside.items.includes(i.id)) { spin(i.pos); i.rotY = normAngle(i.rotY - r) }
        for (const l of p.lights) if (inside.lights.includes(l.id)) spin(l.pos)
      })
    }
  },
  nudge(dx: number, dz: number) {
    const s = useStore.getState(), sel = s.selected
    if (!sel) return
    const ids = pickedItems(s)
    s.update((p) => {
      if (sel.kind === 'room') return shiftRoom(p, sel.id, dx, dz)
      const os = sel.kind === 'item' ? p.items.filter((i) => ids.includes(i.id)) : p.lights.filter((l) => l.id === sel.id)
      for (const o of os) { o.pos.x = round(o.pos.x + dx); o.pos.z = round(o.pos.z + dz) }
    })
  },
  duplicate() {
    const s = useStore.getState(), sel = s.selected
    if (!sel) return
    if (sel.kind === 'room') {
      const src = s.project.rooms.find((r) => r.id === sel.id)
      if (!src) return
      const copy = { ...structuredClone(src), id: uid(), name: `${src.name} copy` }
      copy.openings = copy.openings.map((o) => ({ ...o, id: uid() }))
      copy.origin = { x: round(src.origin.x + 0.5), z: round(src.origin.z + 0.5) }
      s.commit()
      s.update((p) => { p.rooms.push(copy) }, false)
      s.select({ kind: 'room', id: copy.id })
      return
    }
    if (sel.kind === 'item') {
      // every picked piece is copied together, and the copies become the selection
      const ids = pickedItems(s)
      const copies = s.project.items.filter((i) => ids.includes(i.id)).map((src) => ({ ...structuredClone(src), id: uid(), pos: { x: round(src.pos.x + 0.3), z: round(src.pos.z + 0.3) } }))
      if (!copies.length) return
      s.commit()
      s.update((p) => { p.items.push(...copies) }, false)
      useStore.setState({ selected: { kind: 'item', id: copies[0].id }, group: copies.slice(1).map((c) => c.id) })
      return
    }
    const src = s.project.lights.find((l) => l.id === sel.id)
    if (!src) return
    const copy = { ...structuredClone(src), id: uid() }
    copy.pos.x = round(copy.pos.x + 0.3); copy.pos.z = round(copy.pos.z + 0.3)
    s.commit()
    s.update((p) => { p.lights.push(copy) }, false)
    s.select({ kind: 'light', id: copy.id })
  },
  remove() {
    const s = useStore.getState(), sel = s.selected
    if (!sel) return
    const ids = pickedItems(s)
    s.commit()
    s.update((p) => {
      if (sel.kind === 'item') p.items = p.items.filter((i) => !ids.includes(i.id))
      else if (sel.kind === 'light') p.lights = p.lights.filter((l) => l.id !== sel.id)
      else {
        // a room goes with everything standing in it (Undo brings it all back)
        const inside = roomContents(p, sel.id)
        p.items = p.items.filter((i) => !inside.items.includes(i.id))
        p.lights = p.lights.filter((l) => !inside.lights.includes(l.id))
        p.rooms = p.rooms.filter((r) => r.id !== sel.id)
      }
    }, false)
    s.select(null)
  },
}

/** Keep angles in -180°..180° so the rotation box shows sensible numbers. */
export const normAngle = (r: number) => {
  const t = ((r + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI
  return Math.round(t * 1e6) / 1e6
}
const round = (v: number) => Math.round(v * 1000) / 1000
