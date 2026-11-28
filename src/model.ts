import { KENNEY } from './kenney'
import { POLYPIZZA } from './polypizza'
// All lengths are meters. 1 three.js unit = 1 m, so what you type is what you see.

export type WallSeg = { length: number; turn: number } // turn: degrees to turn after this wall
export type Opening = {
  id: string
  wallIndex: number
  kind: 'door' | 'window'
  offset: number // from the wall's start corner, along the inside face
  width: number
  height: number
  sill: number // height above floor (0 for doors)
  hinge?: Hinge // doors: which jamb the leaf hangs on, seen from inside the room; 'none' is an open doorway
}
export const HINGES = ['left', 'right', 'double', 'sliding', 'none'] as const
export type Hinge = (typeof HINGES)[number]
/** How far an open door stands in 3D, radians from shut (the plan draws it at 90°). 85°: nearly flat to the
 *  wall, so even a 70 cm door leaves room to walk through. */
export const DOOR_OPEN = (85 * Math.PI) / 180
/** Is a door hung on the jamb at the wall's start corner? `winding` is the room's (wallPoints). Seen from
 *  inside the room, the wall runs to the right when winding is positive, to the left otherwise. */
export const hingeAtStart = (o: Opening, winding: number) => (o.hinge === 'right') !== (winding > 0)
/** The swinging leaves of a door, along its wall: where each one's hinge is, which way it reaches (+1 along
 *  the wall, −1 back), and how wide it is. A double door has two half leaves; sliding and open doorways none. */
export function doorLeaves(o: Opening, winding: number): { at: number; dir: 1 | -1; w: number }[] {
  if (o.kind !== 'door' || o.hinge === 'none' || o.hinge === 'sliding') return []
  if (o.hinge === 'double') return [{ at: o.offset, dir: 1, w: o.width / 2 - 0.005 }, { at: o.offset + o.width, dir: -1, w: o.width / 2 - 0.005 }]
  const s = hingeAtStart(o, winding)
  return [{ at: s ? o.offset : o.offset + o.width, dir: s ? 1 : -1, w: o.width - 0.01 }]
}
export type Room = {
  id: string
  name: string
  origin: { x: number; z: number }
  heading?: number // degrees: the direction of the first wall (0 = along +x)
  walls: WallSeg[]
  height: number
  wallThickness: number
  floorColor: string
  floorStyle: FloorStyle
  wallColor: string
  ceilingColor?: string // #hex; none means warm white
  openings: Opening[]
  level?: number // which floor: 0 (or absent) the ground floor, 1 the first floor up
}
export const FLOOR_STYLES = ['wood', 'tile', 'plain'] as const
export type FloorStyle = (typeof FLOOR_STYLES)[number]
export const ITEM_KINDS = ['table', 'ltable', 'bed', 'sofa', 'chair', 'cupboard', 'shelf', 'rug', 'tv', 'plant', 'counter', 'stove', 'wallcabinet', 'fridge', 'washer', 'toilet', 'basin', 'shower', 'bathtub', 'stairs', 'stairsL', 'stairsU', 'spiral', 'railing', 'fireplace', 'piano', 'bunkbed', 'mirror', 'curtain', 'box', 'cylinder'] as const
/** The furniture tiles, grouped by room so the right piece is quick to find. */
export const ITEM_GROUPS: { name: string; kinds: ItemKind[] }[] = [
  { name: 'Living', kinds: ['sofa', 'chair', 'table', 'rug', 'tv', 'shelf', 'plant', 'fireplace', 'piano', 'curtain'] },
  { name: 'Bedroom', kinds: ['bed', 'bunkbed', 'cupboard', 'ltable', 'mirror'] },
  { name: 'Kitchen', kinds: ['counter', 'stove', 'wallcabinet', 'fridge', 'washer'] },
  { name: 'Bathroom', kinds: ['toilet', 'basin', 'shower', 'bathtub'] },
  { name: 'Stairs and structure', kinds: ['stairs', 'stairsL', 'stairsU', 'spiral', 'railing'] },
  { name: 'Shapes', kinds: ['box', 'cylinder'] },
]
export type ItemKind = (typeof ITEM_KINDS)[number]
export const MATERIALS = ['matte', 'fabric', 'leather', 'wood', 'gloss', 'metal'] as const
export type MaterialKind = (typeof MATERIALS)[number]
/** L-shaped table: a main top along the back, and a return running forward on one side. */
export type LShape = { deskDepth: number; returnWidth: number; returnLeft: boolean }
export type Item = {
  id: string
  kind: ItemKind
  name: string
  size: { w: number; d: number; h: number } // w along x, d along z, h up (the whole footprint for an L)
  pos: { x: number; z: number }
  rotY: number // radians
  color: string
  material: MaterialKind
  shape?: LShape // only on 'ltable'
  elevation?: number // m off the floor: wall cabinets, mirrors, shelves hung on a wall
  variant?: string // which style of the piece (VARIANTS): an office chair, a corner sofa…; none is the first style
  frame?: string // beds: a wooden frame in this colour (#hex); none means an upholstered frame in the bed's colour
  level?: number // which floor it stands on
}
export type Light = {
  id: string
  kind: 'ceiling' | 'lamp'
  pos: { x: number; y: number; z: number } // y is from its own floor
  color: string
  intensity: number
  level?: number
}
export type Sun = { azimuth: number; elevation: number; intensity: number } // degrees
export type Project = { name: string; rooms: Room[]; items: Item[]; lights: Light[]; sun: Sun }

export const uid = () => crypto.randomUUID()

export const ITEM_DEFAULTS: Record<ItemKind, { name: string; size: Item['size']; color: string; material: MaterialKind; elevation?: number }> = {
  stairs: { name: 'Stairs', size: { w: 1.0, d: 3.3, h: 3.0 }, color: '#a47551', material: 'wood' }, // one storey: 2.7 m ceiling + the slab
  stairsL: { name: 'L-shaped stairs', size: { w: 2.4, d: 2.6, h: 3.0 }, color: '#a47551', material: 'wood' },
  stairsU: { name: 'U-shaped stairs', size: { w: 2.0, d: 2.8, h: 3.0 }, color: '#c49a6c', material: 'wood' },
  spiral: { name: 'Spiral stairs', size: { w: 1.7, d: 1.7, h: 3.0 }, color: '#2f2f2f', material: 'metal' },
  fireplace: { name: 'Fireplace', size: { w: 1.4, d: 0.45, h: 1.15 }, color: '#e9e5dd', material: 'matte' },
  piano: { name: 'Upright piano', size: { w: 1.5, d: 0.6, h: 1.25 }, color: '#16181b', material: 'gloss' },
  bunkbed: { name: 'Bunk bed', size: { w: 1.0, d: 2.05, h: 1.7 }, color: '#c49a6c', material: 'wood' },
  mirror: { name: 'Wall mirror', size: { w: 0.8, d: 0.04, h: 1.1 }, color: '#c9b18f', material: 'wood', elevation: 0.9 },
  curtain: { name: 'Curtains', size: { w: 1.8, d: 0.12, h: 2.5 }, color: '#e8e1d5', material: 'fabric' },
  railing: { name: 'Glass railing', size: { w: 2.4, d: 0.06, h: 1.05 }, color: '#2f2f2f', material: 'metal' },
  stove: { name: 'Cooker', size: { w: 0.6, d: 0.6, h: 0.9 }, color: '#e6e5e1', material: 'gloss' },
  wallcabinet: { name: 'Wall cabinet or shelf', size: { w: 1.2, d: 0.35, h: 0.7 }, color: '#ffffff', material: 'gloss', elevation: 1.45 },
  table: { name: 'Table', size: { w: 1.6, d: 0.9, h: 0.75 }, color: '#a47551', material: 'wood' },
  ltable: { name: 'L-shaped table', size: { w: 1.6, d: 1.4, h: 0.75 }, color: '#c9b18f', material: 'wood' },
  bed: { name: 'Bed', size: { w: 1.6, d: 2.0, h: 1.0 }, color: '#4f6d8f', material: 'fabric' },
  sofa: { name: 'Sofa', size: { w: 2.0, d: 0.92, h: 0.84 }, color: '#8f969c', material: 'fabric' },
  chair: { name: 'Chair', size: { w: 0.46, d: 0.52, h: 0.86 }, color: '#a47551', material: 'wood' },
  cupboard: { name: 'Cupboard', size: { w: 1.2, d: 0.6, h: 2.0 }, color: '#ffffff', material: 'gloss' },
  shelf: { name: 'Shelf', size: { w: 0.8, d: 0.3, h: 1.8 }, color: '#c49a6c', material: 'wood' },
  rug: { name: 'Rug', size: { w: 2.0, d: 1.4, h: 0.012 }, color: '#c9b8a0', material: 'fabric' },
  tv: { name: 'TV', size: { w: 1.4, d: 0.08, h: 1.35 }, color: '#1c1c1e', material: 'gloss' },
  plant: { name: 'Plant', size: { w: 0.45, d: 0.45, h: 1.1 }, color: '#c9b18f', material: 'matte' },
  counter: { name: 'Kitchen counter', size: { w: 2.4, d: 0.6, h: 0.9 }, color: '#ffffff', material: 'gloss' },
  fridge: { name: 'Fridge', size: { w: 0.7, d: 0.7, h: 1.85 }, color: '#e6e5e1', material: 'gloss' },
  washer: { name: 'Washing machine', size: { w: 0.6, d: 0.6, h: 0.85 }, color: '#ffffff', material: 'gloss' },
  toilet: { name: 'Toilet', size: { w: 0.4, d: 0.65, h: 0.78 }, color: '#ffffff', material: 'gloss' },
  basin: { name: 'Basin', size: { w: 0.6, d: 0.45, h: 0.85 }, color: '#e8e1d5', material: 'matte' },
  shower: { name: 'Shower', size: { w: 0.9, d: 0.9, h: 2.0 }, color: '#ffffff', material: 'gloss' },
  bathtub: { name: 'Bathtub', size: { w: 1.7, d: 0.75, h: 0.58 }, color: '#ffffff', material: 'gloss' },
  box: { name: 'Box', size: { w: 0.5, d: 0.5, h: 0.5 }, color: '#9aa5a0', material: 'matte' },
  cylinder: { name: 'Round', size: { w: 0.5, d: 0.5, h: 0.75 }, color: '#b0a090', material: 'matte' },
}

export const DEFAULT_LSHAPE: LShape = { deskDepth: 0.6, returnWidth: 0.6, returnLeft: false }

export const PRESETS: Record<string, WallSeg[]> = {
  Rectangle: [
    { length: 4, turn: 90 }, { length: 3, turn: 90 }, { length: 4, turn: 90 }, { length: 3, turn: 90 },
  ],
  'L-shape': [
    { length: 5, turn: 90 }, { length: 2, turn: 90 }, { length: 2, turn: -90 },
    { length: 2, turn: 90 }, { length: 3, turn: 90 }, { length: 4, turn: 90 },
  ],
  'U-shape': [
    { length: 5, turn: 90 }, { length: 4, turn: 90 }, { length: 1.5, turn: 90 }, { length: 2, turn: -90 },
    { length: 2, turn: -90 }, { length: 2, turn: 90 }, { length: 1.5, turn: 90 }, { length: 4, turn: 90 },
  ],
}

export function newRoom(name = 'Room', origin = { x: 0, z: 0 }): Room {
  return {
    id: uid(), name, origin, walls: structuredClone(PRESETS.Rectangle),
    height: 2.7, wallThickness: 0.12, floorColor: '#c39a72', floorStyle: 'wood', wallColor: '#f4f2ee', openings: [],
  }
}

/** The styles a piece comes in. The first is the plain one; each may bring its own name, size, colour and finish. */
export type Variant = { id: string; name: string; note: string; size?: Item['size']; color?: string; material?: MaterialKind; frame?: string; model?: string /* a real 3D model in public/models */; turn?: number /* quarter turns, for a model that faces sideways */ }
export const VARIANTS: Partial<Record<ItemKind, Variant[]>> = {
  chair: [
    { id: 'dining', name: 'Dining chair', note: 'Wooden, upright, with a seat pad' },
    { id: 'armchair', name: 'Armchair', note: 'Deep, padded, with arms', size: { w: 0.82, d: 0.84, h: 0.86 }, color: '#8f969c', material: 'fabric' },
    { id: 'office', name: 'Office chair', note: 'Swivel base, high back, armrests', size: { w: 0.62, d: 0.62, h: 1.05 }, color: '#2f2f2f', material: 'fabric' },
    { id: 'stool', name: 'Bar stool', note: 'Round seat, tall legs', size: { w: 0.4, d: 0.4, h: 0.75 }, color: '#a47551', material: 'wood' },
    { id: 'lounge', name: 'Mid-century lounge chair', note: 'Detailed 3D model, with footstool', size: { w: 1.01, d: 1.19, h: 1.17 }, color: '#ffffff', model: 'mid_century_lounge_chair' },
    { id: 'dining3d', name: 'Wooden dining chair', note: 'Detailed 3D model', size: { w: 0.43, d: 0.58, h: 0.97 }, color: '#ffffff', model: 'dining_chair_02' },
    { id: 'arm3d', name: 'Upholstered armchair', note: 'Detailed 3D model', size: { w: 0.85, d: 0.77, h: 1.07 }, color: '#ffffff', model: 'ArmChair_01' },
    { id: 'green3d', name: 'Green velvet chair', note: 'Detailed 3D model', size: { w: 0.67, d: 0.66, h: 1.06 }, color: '#ffffff', model: 'GreenChair_01' },
    { id: 'rocking3d', name: 'Rocking chair', note: 'Detailed 3D model', size: { w: 0.71, d: 0.83, h: 1 }, color: '#ffffff', model: 'Rockingchair_01' },
    { id: 'painted3d', name: 'Painted wooden chair', note: 'Detailed 3D model', size: { w: 0.43, d: 0.54, h: 0.96 }, color: '#ffffff', model: 'painted_wooden_chair_01' },
  ],
  sofa: [
    { id: 'modern', name: 'Sofa', note: 'Three seats, straight arms' },
    { id: 'loveseat', name: 'Two-seater', note: 'Smaller, for two', size: { w: 1.5, d: 0.88, h: 0.84 } },
    { id: 'sectional', name: 'Corner sofa', note: 'L-shaped, with a long chaise', size: { w: 2.6, d: 1.6, h: 0.84 } },
    { id: 'modern3d', name: 'Tufted leather sofa', note: 'Detailed 3D model, buttoned black leather', size: { w: 1.81, d: 0.82, h: 0.71 }, color: '#ffffff', model: 'sofa_02' },
    { id: 'classic3d', name: 'Classic sofa', note: 'Detailed 3D model', size: { w: 1.57, d: 0.66, h: 0.8 }, color: '#ffffff', model: 'Sofa_01' },
    { id: 'chesterfield', name: 'Chesterfield', note: 'Rolled arms, leather look', size: { w: 2.1, d: 0.95, h: 0.78 }, color: '#6b3a22', material: 'leather' },
    { id: 'daybed3d', name: 'Vintage daybed', note: 'Detailed 3D model', size: { w: 1.97, d: 0.86, h: 1.13 }, color: '#ffffff', model: 'vintage_day_bed' },
  ],
  bed: [
    { id: 'classic', name: 'Bed', note: 'Upholstered frame and headboard' },
    { id: 'wooden', name: 'Wooden bed', note: 'Solid wood frame', frame: '#8b5e3c' },
    { id: 'platform', name: 'Low platform bed', note: 'Low wooden base, slim headboard', frame: '#c49a6c', size: { w: 1.6, d: 2.05, h: 0.85 } },
    { id: 'canopy', name: 'Four-poster bed', note: 'Posts and a canopy frame', frame: '#4a3324', size: { w: 1.7, d: 2.1, h: 2.1 } },
    { id: 'carved3d', name: 'Carved wooden bed', note: 'Detailed 3D model', size: { w: 1.49, d: 2.04, h: 1.53 }, color: '#ffffff', model: 'GothicBed_01' },
  ],
  table: [
    { id: 'rect', name: 'Table', note: 'Rectangular, four legs' },
    { id: 'round', name: 'Round table', note: 'Round top on one pedestal', size: { w: 1.1, d: 1.1, h: 0.75 } },
    { id: 'coffee', name: 'Coffee table', note: 'Low, with a shelf underneath', size: { w: 1.1, d: 0.6, h: 0.42 } },
    { id: 'wood3d', name: 'Wooden table', note: 'Detailed 3D model', size: { w: 1.13, d: 0.71, h: 0.8 }, color: '#ffffff', model: 'wooden_table_02' },
    { id: 'round3d', name: 'Small round dining table', note: 'Detailed 3D model', size: { w: 0.8, d: 0.8, h: 0.75 }, color: '#ffffff', model: 'round_wooden_table_02' },
    { id: 'dining3d', name: 'Large dining table', note: 'Detailed 3D model', size: { w: 2.26, d: 1.39, h: 0.88 }, color: '#ffffff', model: 'dining_table' },
    { id: 'side3d', name: 'Side table', note: 'Detailed 3D model', size: { w: 0.55, d: 0.45, h: 0.55 }, color: '#ffffff', model: 'side_table_01' },
    { id: 'bedside3d', name: 'Bedside table', note: 'Detailed 3D model', size: { w: 0.57, d: 0.42, h: 0.7 }, color: '#ffffff', model: 'ClassicNightstand_01' },
    { id: 'desk3d', name: 'Metal office desk', note: 'Detailed 3D model', size: { w: 2, d: 0.95, h: 0.79 }, color: '#ffffff', model: 'metal_office_desk' },
    { id: 'coffee3d', name: 'Modern coffee table', note: 'Detailed 3D model', size: { w: 1.2, d: 0.6, h: 0.39 }, color: '#ffffff', model: 'modern_coffee_table_01', turn: 1 },
    { id: 'roundcoffee3d', name: 'Round coffee table', note: 'Detailed 3D model', size: { w: 1.3, d: 1.3, h: 0.49 }, color: '#ffffff', model: 'coffee_table_round_01' },
  ],
  cupboard: [
    { id: 'hinged', name: 'Cupboard', note: 'Hinged doors' },
    { id: 'sliding', name: 'Sliding wardrobe', note: 'Two big sliding doors', size: { w: 2.0, d: 0.65, h: 2.2 } },
    { id: 'drawers3d', name: 'Tall drawer cabinet', note: 'Detailed 3D model', size: { w: 1.14, d: 0.49, h: 1.88 }, color: '#ffffff', model: 'drawer_cabinet' },
    { id: 'painted3d', name: 'Painted wooden wardrobe', note: 'Detailed 3D model', size: { w: 1, d: 0.73, h: 2.57 }, color: '#ffffff', model: 'painted_wooden_cabinet_02' },
  ],
  shelf: [
    { id: 'plain', name: 'Shelf', note: 'Wooden shelves with books' },
    { id: 'tall3d', name: 'Tall bookshelf', note: 'Detailed 3D model', size: { w: 1, d: 0.26, h: 2.08 }, color: '#ffffff', model: 'Shelf_01' },
    { id: 'display3d', name: 'Display shelves', note: 'Detailed 3D model', size: { w: 1.08, d: 0.37, h: 1.56 }, color: '#ffffff', model: 'wooden_display_shelves_01', turn: 1 },
  ],
  plant: [
    { id: 'plain', name: 'Plant', note: 'Simple potted plant' },
    { id: 'leafy3d', name: 'Leafy potted plant', note: 'Detailed 3D model', size: { w: 0.7, d: 0.66, h: 0.84 }, color: '#ffffff', model: 'potted_plant_02' },
  ],
  mirror: [
    { id: 'plain', name: 'Wall mirror', note: 'Wooden frame' },
    { id: 'ornate3d', name: 'Ornate mirror', note: 'Detailed 3D model', size: { w: 0.49, d: 0.03, h: 0.74 }, color: '#ffffff', model: 'ornate_mirror_01' },
  ],
  tv: [
    { id: 'plain', name: 'TV', note: 'Flat screen' },
    { id: 'retro3d', name: 'Retro TV', note: 'Detailed 3D model', size: { w: 0.6, d: 0.47, h: 0.46 }, color: '#ffffff', model: 'Television_01' },
  ],
}
// Kinds with no ready-made 3D model get a few ready sizes and colours of their own shape
const SHAPES: Partial<Record<ItemKind, Variant[]>> = {
  curtain: [
    { id: 'plain', name: 'Curtains', note: 'Floor-length, linen' },
    { id: 'sheer', name: 'Sheer curtains', note: 'Light and see-through', color: '#f6f3ee', size: { w: 2.0, d: 0.08, h: 2.6 } },
    { id: 'blackout', name: 'Blackout curtains', note: 'Heavy, dark', color: '#3b4250', size: { w: 2.0, d: 0.14, h: 2.6 } },
    { id: 'cafe', name: 'Short curtains', note: 'Window length', size: { w: 1.4, d: 0.1, h: 1.4 } },
  ],
  piano: [
    { id: 'plain', name: 'Upright piano', note: 'Black, gloss' },
    { id: 'wood', name: 'Wooden upright piano', note: 'Warm wood', color: '#6b4a32', material: 'wood' },
    { id: 'digital', name: 'Digital piano', note: 'Slim and low', size: { w: 1.36, d: 0.4, h: 0.95 }, color: '#2f2f2f', material: 'matte' },
  ],
  fireplace: [
    { id: 'plain', name: 'Fireplace', note: 'Classic white surround' },
    { id: 'stone', name: 'Stone fireplace', note: 'Grey stone', color: '#9a958c', material: 'matte' },
    { id: 'modern', name: 'Modern fireplace', note: 'Wide and black', size: { w: 1.8, d: 0.4, h: 0.9 }, color: '#1f2023', material: 'matte' },
  ],
  wallcabinet: [
    { id: 'floatshelf', name: 'Floating shelf', note: 'A plank on the wall, for above a desk', size: { w: 1.2, d: 0.25, h: 0.2 }, color: '#e8d3b0', material: 'wood' },
    { id: 'glass', name: 'Glass-front cabinet', note: 'Glass doors, lit shelves', size: { w: 1.2, d: 0.35, h: 0.75 }, color: '#cfe3cf', material: 'matte' },
  ],
  railing: [
    { id: 'plain', name: 'Glass railing', note: 'Black metal frame' },
    { id: 'wood', name: 'Wooden railing', note: 'Wood rail and posts', color: '#8b5e3c', material: 'wood' },
  ],
}
for (const src of [KENNEY, SHAPES, POLYPIZZA]) for (const [kind, list] of Object.entries(src) as [ItemKind, Variant[]][]) {
  // every kind's first style is its own simple shape, so plans made before the styles keep their look
  const vs = (VARIANTS[kind] ??= list[0].id === 'plain' ? [] : [{ id: 'plain', name: ITEM_DEFAULTS[kind].name, note: 'Simple shape' }])
  vs.push(...list)
}
export const variantOf = (i: Pick<Item, 'kind' | 'variant'>) => VARIANTS[i.kind]?.find((v) => v.id === i.variant) ?? VARIANTS[i.kind]?.[0]

export function newItem(kind: ItemKind, pos = { x: 0, z: 0 }, variant?: string): Item {
  const d = ITEM_DEFAULTS[kind]
  const item: Item = { id: uid(), kind, name: d.name, size: { ...d.size }, pos, rotY: 0, color: d.color, material: d.material }
  const v = VARIANTS[kind]?.find((x) => x.id === variant)
  if (v && v !== VARIANTS[kind]![0]) Object.assign(item, { variant: v.id, name: v.name, ...(v.size ? { size: { ...v.size } } : {}), ...(v.color ? { color: v.color } : {}), ...(v.material ? { material: v.material } : {}) })
  if (v?.frame) item.frame = v.frame
  if (kind === 'ltable') item.shape = { ...DEFAULT_LSHAPE }
  if (d.elevation) item.elevation = d.elevation
  return item
}

/** Keep an L-table's arms inside its footprint (each arm at least 20 cm, never wider than the whole). */
export function fitLShape(size: Item['size'], s: LShape): LShape {
  const c = (v: number, hi: number) => Math.min(Math.max(v, 0.2), Math.max(0.2, hi))
  return { ...s, deskDepth: c(s.deskDepth, size.d - 0.2), returnWidth: c(s.returnWidth, size.w - 0.2) }
}

export function defaultProject(): Project {
  const room = newRoom('Bedroom')
  room.openings.push(
    { id: uid(), wallIndex: 0, kind: 'door', offset: 0.3, width: 0.9, height: 2.1, sill: 0 },
    { id: uid(), wallIndex: 1, kind: 'window', offset: 0.75, width: 1.5, height: 1.2, sill: 0.9 },
  )
  const bed = newItem('bed', { x: 2, z: 1.9 })
  bed.rotY = Math.PI
  return {
    name: 'My home',
    rooms: [room],
    items: [bed],
    lights: [{ id: uid(), kind: 'ceiling', pos: { x: 2, y: 2.6, z: 1.5 }, color: '#fff1dc', intensity: 6 }],
    sun: { azimuth: 135, elevation: 45, intensity: 2 },
  }
}

/** A plan with nothing in it yet: where a new account and the New button start, ready to draw the first room. */
export const emptyProject = (): Project => ({ ...defaultProject(), rooms: [], items: [], lights: [] })

/** The furnished living room the home page shows (app.html?demo). Never saved. */
export function demoProject(): Project {
  const room: Room = {
    ...newRoom('Living room'),
    walls: [{ length: 5.4, turn: 90 }, { length: 4.2, turn: 90 }, { length: 5.4, turn: 90 }, { length: 4.2, turn: 90 }],
    floorColor: '#c39a72',
  }
  room.openings.push(
    { id: uid(), wallIndex: 0, kind: 'window', offset: 3.2, width: 1.6, height: 1.4, sill: 0.8 },
    { id: uid(), wallIndex: 1, kind: 'window', offset: 1.0, width: 1.4, height: 1.4, sill: 0.8 },
    { id: uid(), wallIndex: 3, kind: 'door', offset: 0.35, width: 0.9, height: 2.1, sill: 0 },
  )
  const at = (kind: ItemKind, x: number, z: number, rotY = 0, patch: Partial<Item> = {}): Item => ({ ...newItem(kind, { x, z }), rotY, ...patch })
  return {
    name: 'Living room',
    rooms: [room],
    items: [
      at('rug', 2.0, 1.7, 0, { size: { w: 2.6, d: 1.8, h: 0.012 }, color: '#d9ccb4' }),
      at('sofa', 2.0, 0.47, 0, { size: { w: 2.3, d: 0.92, h: 0.84 }, color: '#7d8b84' }),
      at('table', 2.0, 1.75, 0, { name: 'Coffee table', size: { w: 1.1, d: 0.6, h: 0.42 }, color: '#8a5d3b', material: 'wood' }),
      at('ltable', 4.6, 3.5, Math.PI, { shape: { deskDepth: 0.6, returnWidth: 0.55, returnLeft: true } }),
      at('chair', 4.25, 3.3, 0, { color: '#2f2f2f' }),
      at('shelf', 5.24, 1.2, -Math.PI / 2, { size: { w: 0.9, d: 0.32, h: 1.9 } }),
      at('cupboard', 0.31, 0.9, Math.PI / 2, { size: { w: 1.2, d: 0.6, h: 2.1 } }),
    ],
    lights: [
      { id: uid(), kind: 'ceiling', pos: { x: 2.2, y: 2.6, z: 1.8 }, color: '#fff1dc', intensity: 7 },
      { id: uid(), kind: 'lamp', pos: { x: 3.45, y: 1.5, z: 0.3 }, color: '#ffe2b8', intensity: 3 },
    ],
    sun: { azimuth: 120, elevation: 42, intensity: 2.2 },
  }
}

export type Pt = { x: number; z: number }

/** Walk the walls like a turtle. Returns corner points (in room space, n+1 of them),
 *  the closing gap (m) between the end and the start, and +1/-1 for the turning direction. */
export function wallPoints(room: { walls: WallSeg[]; heading?: number }): { pts: Pt[]; gap: number; winding: number } {
  let x = 0, z = 0, h = ((room.heading ?? 0) * Math.PI) / 180
  const pts: Pt[] = [{ x, z }]
  for (const w of room.walls) {
    x += w.length * Math.cos(h)
    z += w.length * Math.sin(h)
    pts.push({ x: round(x), z: round(z) })
    h += (w.turn * Math.PI) / 180
  }
  const last = pts[pts.length - 1]
  const gap = round(Math.hypot(last.x, last.z))
  let area = 0
  for (let i = 0; i < pts.length - 1; i++) area += pts[i].x * pts[i + 1].z - pts[i + 1].x * pts[i].z
  return { pts, gap, winding: area >= 0 ? 1 : -1 }
}

const round = (v: number) => Math.round(v * 1e6) / 1e6

/** Unit vector pointing out of the room for wall i. */
export function outwardNormal(a: Pt, b: Pt, winding: number): Pt {
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1
  // positive winding turns x→z, so the inside is the +90° side of travel and outside is (dz, -dx)
  return { x: (winding * (b.z - a.z)) / len, z: (-winding * (b.x - a.x)) / len }
}

export type WallPiece = { from: number; to: number; bottom: number; top: number }

/** Split one wall into solid boxes around its doors and windows. Positions run along the wall,
 *  0 = start corner, `length` = end corner. `ext` extends both ends so corners are filled. */
export function wallPieces(length: number, height: number, ext: number, openings: Opening[]): WallPiece[] {
  const ops = openings
    .map((o) => ({ ...o, a: clamp(o.offset, 0, length), b: clamp(o.offset + o.width, 0, length) }))
    .filter((o) => o.b > o.a)
    .sort((p, q) => p.a - q.a)
  const out: WallPiece[] = []
  let cursor = -ext
  for (const o of ops) {
    if (o.a > cursor) out.push({ from: cursor, to: o.a, bottom: 0, top: height })
    const bottom = clamp(o.sill, 0, height)
    const top = clamp(o.sill + o.height, 0, height)
    if (bottom > 0) out.push({ from: o.a, to: o.b, bottom: 0, top: bottom })
    if (top < height) out.push({ from: o.a, to: o.b, bottom: top, top: height })
    cursor = Math.max(cursor, o.b)
  }
  if (length + ext > cursor) out.push({ from: cursor, to: length + ext, bottom: 0, top: height })
  return out
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Center of a room's floor in world space (average of corners). */
export function roomCenter(room: Room): Pt {
  const { pts } = wallPoints(room)
  const n = pts.length - 1 || 1
  let x = 0, z = 0
  for (let i = 0; i < n; i++) { x += pts[i].x; z += pts[i].z }
  return { x: room.origin.x + x / n, z: room.origin.z + z / n }
}

/** Keep furniture inside the room it is in: pushing it into a wall leaves it flush against the wall, and
 *  in an L or U room it slides along the inner corner instead of going through it. `item.pos`, when
 *  given, is where it is now: the piece slides on from there along whichever wall stops it. */
export function clampToRoom(rooms: Room[], item: Pick<Item, 'size' | 'rotY'> & { pos?: Pt; level?: number }, from: Pt, x: number, z: number): Pt {
  const c = Math.abs(Math.cos(item.rotY)), s = Math.abs(Math.sin(item.rotY))
  const hx = (c * item.size.w + s * item.size.d) / 2, hz = (s * item.size.w + c * item.size.d) / 2
  // the room it is being moved into, else the one it started in: furniture carries across into other rooms
  const here = (p: Pt) => rooms.find((r) => levelOf(r) === levelOf(item) && inRoom(r, p))
  const into = here({ x, z }) ?? here(from)
  for (const r of into ? [into] : []) {
    const pts = wallPoints(r).pts
    const minX = Math.min(...pts.map((p) => p.x)) + r.origin.x, maxX = Math.max(...pts.map((p) => p.x)) + r.origin.x
    const minZ = Math.min(...pts.map((p) => p.z)) + r.origin.z, maxZ = Math.max(...pts.map((p) => p.z)) + r.origin.z
    const fit = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)))
    const box = { x: round(fit(x, minX + hx, maxX - hx)), z: round(fit(z, minZ + hz, maxZ - hz)) }
    if (fitsIn(r, item, box)) return box // a rectangle room always ends here
    // the room's outline cuts into its bounding box: slide from where the piece fits toward where it was sent
    const ok = [item.pos, from].find((p): p is Pt => !!p && fitsIn(r, item, p))
    if (!ok) return box // it fits nowhere near (bigger than the arm it is in): leave it to the bounding box
    const slides = [{ x: box.x, z: ok.z }, { x: ok.x, z: box.z }].filter((p) => fitsIn(r, item, p))
    if (slides.length) return slides.reduce((a, b) => (Math.hypot(a.x - box.x, a.z - box.z) <= Math.hypot(b.x - box.x, b.z - box.z) ? a : b))
    let lo = 0, hi = 1 // otherwise as far toward it as it goes, to the centimetre
    for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; fitsIn(r, item, { x: ok.x + (box.x - ok.x) * m, z: ok.z + (box.z - ok.z) * m }) ? (lo = m) : (hi = m) }
    return { x: round(ok.x + (box.x - ok.x) * lo), z: round(ok.z + (box.z - ok.z) * lo) }
  }
  return { x, z } // started outside every room: move freely
}

/** Does a piece's footprint, centred at `p`, lie on the room's floor? Its corners and side middles must be
 *  inside, and no corner of the room may poke into it (an L's inner corner between two of its corners). */
export function fitsIn(room: Room, item: Pick<Item, 'size' | 'rotY'>, p: Pt): boolean {
  const cos = Math.cos(item.rotY), sin = Math.sin(item.rotY), w = item.size.w / 2 - 0.001, d = item.size.d / 2 - 0.001
  // three.js turns +x toward -z for a positive rotY
  const at = (lx: number, lz: number) => ({ x: p.x + lx * cos + lz * sin, z: p.z - lx * sin + lz * cos })
  for (const [lx, lz] of [[-w, -d], [w, -d], [w, d], [-w, d], [0, -d], [w, 0], [0, d], [-w, 0]]) if (!inRoom(room, at(lx, lz))) return false
  return worldCorners(room).every((q) => {
    const dx = q.x - p.x, dz = q.z - p.z
    const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos // the room corner in the piece's own frame
    return Math.abs(lx) >= w || Math.abs(lz) >= d
  })
}

/** Where to stand for the eye-level view: 45 cm in from a wall's middle or a corner, never inside or
 *  against furniture, as far from the room's centre as possible so the most of the room is in view. */
export function eyePoint(room: Room, all: Pick<Item, 'pos' | 'size' | 'rotY' | 'level'>[]): Pt {
  const items = all.filter((i) => levelOf(i) === levelOf(room))
  const { pts, winding } = wallPoints(room)
  const c = roomCenter(room)
  const n = pts.length - 1
  const cands: Pt[] = []
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[i + 1], o = outwardNormal(a, b, winding)
    cands.push({ x: room.origin.x + (a.x + b.x) / 2 - o.x * 0.45, z: room.origin.z + (a.z + b.z) / 2 - o.z * 0.45 })
    const prev = outwardNormal(pts[(i - 1 + n) % n], a, winding)
    cands.push({ x: room.origin.x + a.x - (o.x + prev.x) * 0.45, z: room.origin.z + a.z - (o.z + prev.z) * 0.45 })
  }
  // how far a point is from the nearest piece you could not stand in (a rug is walked on; negative: inside one)
  const solid = items.filter((it) => it.size.h >= 0.05 && !((it as Item).elevation ?? 0))
  const room_ = (p: Pt) => solid.reduce((m, it) => {
    const co = Math.abs(Math.cos(it.rotY)), si = Math.abs(Math.sin(it.rotY))
    const hx = (co * it.size.w + si * it.size.d) / 2, hz = (si * it.size.w + co * it.size.d) / 2
    return Math.min(m, Math.max(Math.abs(p.x - it.pos.x) - hx, Math.abs(p.z - it.pos.z) - hz))
  }, Infinity)
  // nor where a door swings open: its leaf would stand right in front of you
  const doors = room.openings.filter((o) => o.kind === 'door' && pts[o.wallIndex + 1]).map((o) => {
    const a = pts[o.wallIndex], b = pts[o.wallIndex + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, m = o.offset + o.width / 2
    return { x: room.origin.x + a.x + ((b.x - a.x) / l) * m, z: room.origin.z + a.z + ((b.z - a.z) / l) * m, r: o.width + 0.35 }
  })
  const free = cands.filter((p) => inRoom(room, p) && room_(p) > 0.25 && doors.every((d) => Math.hypot(p.x - d.x, p.z - d.z) > d.r))
  // far from the middle to see the most, and with space around you, so no piece fills the view
  const score = (p: Pt) => Math.hypot(p.x - c.x, p.z - c.z) + 1.5 * Math.min(room_(p), 1.2)
  if (free.length) return free.reduce((best, p) => (score(p) > score(best) ? p : best))
  // a full room: every spot by the walls is taken, so stand wherever on the floor there is most space
  const cs = worldCorners(room), xs = cs.map((p) => p.x), zs = cs.map((p) => p.z)
  let best = roomMiddle(room), bestD = room_(best)
  for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) {
    const p = { x: Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * i) / 16, z: Math.min(...zs) + ((Math.max(...zs) - Math.min(...zs)) * j) / 16 }
    const d = room_(p)
    if (inRoom(room, p) && d > bestD) { best = p; bestD = d }
  }
  return best
}

/** A room's corners in world space (closed: the first corner is not repeated). */
export function worldCorners(room: Room): Pt[] {
  return wallPoints(room).pts.slice(0, -1).map((p) => ({ x: round(p.x + room.origin.x), z: round(p.z + room.origin.z) }))
}

/** Is a world point on a room's floor (inside its outline)? */
export function inRoom(room: Room, p: Pt): boolean {
  const c = worldCorners(room)
  let inside = false
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    if ((c[i].z > p.z) !== (c[j].z > p.z) && p.x < ((c[j].x - c[i].x) * (p.z - c[i].z)) / (c[j].z - c[i].z) + c[i].x) inside = !inside
  }
  return inside
}

/** The roomiest spot on a room's floor (world space): the point inside it furthest from every wall. For a
 *  rectangle that is its centre; for an L or U it is in the widest arm, never in the cut-out corner. */
export function roomMiddle(room: Room): Pt {
  const c = worldCorners(room)
  const xs = c.map((p) => p.x), zs = c.map((p) => p.z)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs)
  const edge = (p: Pt) => {
    let d = Infinity
    for (let i = 0; i < c.length; i++) {
      const a = c[i], b = c[(i + 1) % c.length], dx = b.x - a.x, dz = b.z - a.z
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
      d = Math.min(d, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t))
    }
    return d
  }
  // shortcut: a 24×24 sample of the floor, about 20 cm apart in a normal room; plenty to drop furniture into
  let best = roomCenter(room), bestD = inRoom(room, best) ? edge(best) : -1
  const N = 24
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const p = { x: x0 + ((x1 - x0) * i) / N, z: z0 + ((z1 - z0) * j) / N }
    if (!inRoom(room, p)) continue
    const d = edge(p)
    if (d > bestD + 1e-6) { best = p; bestD = d }
  }
  return { x: round(best.x), z: round(best.z) }
}

/** Floor area in m². */
export function roomArea(room: Room): number {
  const c = worldCorners(room)
  let a = 0
  for (let i = 0; i < c.length; i++) { const p = c[i], q = c[(i + 1) % c.length]; a += p.x * q.z - q.x * p.z }
  return Math.abs(a) / 2
}

const normDeg = (d: number) => { const t = ((d + 180) % 360 + 360) % 360 - 180; return t === -180 ? 180 : t }

/** A room from its inside corners, clicked in order (world space). The first corner becomes its origin,
 *  the first wall's direction its heading, and each corner a length and a turn, so the wall list edits it. */
export function roomFromCorners(corners: Pt[], name = 'Room'): Room {
  const n = corners.length
  const ang = (i: number) => { const a = corners[i], b = corners[(i + 1) % n]; return Math.atan2(b.z - a.z, b.x - a.x) }
  const walls: WallSeg[] = corners.map((a, i) => {
    const b = corners[(i + 1) % n]
    const turn = normDeg(((ang((i + 1) % n) - ang(i)) * 180) / Math.PI)
    return { length: Math.round(Math.hypot(b.x - a.x, b.z - a.z) * 1000) / 1000, turn: Math.round(turn * 100) / 100 }
  })
  return { ...newRoom(name, { x: corners[0].x, z: corners[0].z }), walls, heading: Math.round(((ang(0) * 180) / Math.PI) * 100) / 100 }
}

/** A new room on the far side of wall `i`: as long as that wall, `depth` deep, one wall's thickness away so
 *  the two rooms share a single wall. Building a house becomes "next room here" instead of placing each
 *  rectangle by hand. */
export function roomBeside(room: Room, i: number, depth = 3, name = 'Room'): Room {
  const { pts, winding } = wallPoints(room)
  const a = { x: pts[i].x + room.origin.x, z: pts[i].z + room.origin.z }, b = { x: pts[i + 1].x + room.origin.x, z: pts[i + 1].z + room.origin.z }
  const n = outwardNormal(a, b, winding), t = room.wallThickness
  const at = (p: Pt, k: number) => ({ x: round(p.x + n.x * k), z: round(p.z + n.z * k) })
  return { ...roomFromCorners([at(b, t), at(a, t), at(a, t + depth), at(b, t + depth)], name), wallThickness: t, height: room.height }
}

/** Where a dragged room lands: a corner or edge within `tol` of another room's lines its edge up with it,
 *  either flush (the same line) or one wall apart (the two rooms then share one wall). x and z snap apart. */
export function snapRoomOrigin(rooms: Room[], moving: Room, origin: Pt, tol = 0.15): { origin: Pt; guides: { x?: number; z?: number } } {
  const mine = worldCorners({ ...moving, origin })
  const others = rooms.filter((r) => r.id !== moving.id).flatMap((r) => worldCorners(r).map((p) => ({ ...p, t: r.wallThickness })))
  let bx: { d: number; to: number } | null = null, bz: { d: number; to: number } | null = null
  for (const m of mine) for (const o of others) {
    for (const off of [0, moving.wallThickness, -moving.wallThickness]) {
      const dx = o.x + off - m.x, dz = o.z + off - m.z
      if (Math.abs(dx) < tol && (!bx || Math.abs(dx) < Math.abs(bx.d))) bx = { d: dx, to: o.x + off }
      if (Math.abs(dz) < tol && (!bz || Math.abs(dz) < Math.abs(bz.d))) bz = { d: dz, to: o.z + off }
    }
  }
  return {
    origin: { x: round(origin.x + (bx?.d ?? 0)), z: round(origin.z + (bz?.d ?? 0)) },
    guides: { x: bx?.to, z: bz?.to },
  }
}

/** Turn a room by `deg` about its own centre; returns the new heading and origin. */
export function turnRoom(room: Room, deg: number): Pick<Room, 'heading' | 'origin'> {
  const c = roomCenter(room)
  const r = (deg * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r)
  const ox = room.origin.x - c.x, oz = room.origin.z - c.z
  return {
    heading: normDeg((room.heading ?? 0) + deg),
    origin: { x: round(c.x + ox * cos - oz * sin), z: round(c.z + ox * sin + oz * cos) },
  }
}

/** The openings in wall `i` of a room: its own, plus any door or window of a neighbouring room whose
 *  wall runs back to back with this one (parallel, within both walls' thickness). So a door added on
 *  one side of a shared wall goes right through, and nobody has to add it twice. */
export function wallOpenings(rooms: Room[], room: Room, i: number): Opening[] {
  const own = room.openings.filter((o) => o.wallIndex === i)
  const mine = wallPoints(room).pts
  const a = { x: mine[i].x + room.origin.x, z: mine[i].z + room.origin.z }
  const b = { x: mine[i + 1].x + room.origin.x, z: mine[i + 1].z + room.origin.z }
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  if (len < 1e-6) return own
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
  const borrowed: Opening[] = []
  for (const other of rooms) {
    if (other.id === room.id || !other.openings.length || levelOf(other) !== levelOf(room)) continue
    const op = wallPoints(other).pts
    for (const o of other.openings) {
      const p = op[o.wallIndex], q = op[o.wallIndex + 1]
      if (!p || !q) continue
      const pa = { x: p.x + other.origin.x, z: p.z + other.origin.z }, qa = { x: q.x + other.origin.x, z: q.z + other.origin.z }
      const ol = Math.hypot(qa.x - pa.x, qa.z - pa.z)
      if (ol < 1e-6) continue
      const vx = (qa.x - pa.x) / ol, vz = (qa.z - pa.z) / ol
      if (Math.abs(ux * vz - uz * vx) > 0.01) continue // not parallel
      // how far apart the two wall lines are, and where the opening's ends fall along this wall
      const gap = Math.abs((pa.x - a.x) * -uz + (pa.z - a.z) * ux)
      if (gap > room.wallThickness + other.wallThickness + 0.03) continue
      const s0 = pa.x + vx * o.offset, z0 = pa.z + vz * o.offset
      const s1 = pa.x + vx * (o.offset + o.width), z1 = pa.z + vz * (o.offset + o.width)
      const t0 = (s0 - a.x) * ux + (z0 - a.z) * uz, t1 = (s1 - a.x) * ux + (z1 - a.z) * uz
      const from = Math.max(0, Math.min(t0, t1)), to = Math.min(len, Math.max(t0, t1))
      if (to - from < 0.05) continue
      borrowed.push({ ...o, id: `${o.id}@${room.id}`, wallIndex: i, offset: round(from), width: round(to - from) })
    }
  }
  return [...own, ...borrowed]
}

/** Stretches of wall `i` that run back to back with a neighbour's wall (the neighbour on the outside,
 *  facing back, within both walls' thickness). Each room then draws only its half of the gap, so a
 *  shared wall is one wall, painted each room's colour on its own side, never two walls fighting. */
export function sharedSpans(rooms: Room[], room: Room, i: number): { from: number; to: number; gap: number; with: string; theirs: number }[] {
  const { pts, winding } = wallPoints(room)
  const a = { x: pts[i].x + room.origin.x, z: pts[i].z + room.origin.z }
  const b = { x: pts[i + 1].x + room.origin.x, z: pts[i + 1].z + room.origin.z }
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  if (len < 1e-6) return []
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len
  const n = outwardNormal(a, b, winding)
  const out: { from: number; to: number; gap: number; with: string; theirs: number }[] = []
  for (const other of rooms) {
    if (other.id === room.id || levelOf(other) !== levelOf(room)) continue // a room upstairs shares no wall with one below
    const o = wallPoints(other)
    for (let j = 0; j < other.walls.length; j++) {
      const p = { x: o.pts[j].x + other.origin.x, z: o.pts[j].z + other.origin.z }
      const q = { x: o.pts[j + 1].x + other.origin.x, z: o.pts[j + 1].z + other.origin.z }
      const m = outwardNormal(p, q, o.winding)
      if (n.x * m.x + n.z * m.z > -0.999) continue // must face back at this wall
      const gap = (p.x - a.x) * n.x + (p.z - a.z) * n.z
      if (gap < 0.02 || gap > room.wallThickness + other.wallThickness + 0.03) continue
      const t0 = (p.x - a.x) * ux + (p.z - a.z) * uz, t1 = (q.x - a.x) * ux + (q.z - a.z) * uz
      const from = Math.max(0, Math.min(t0, t1)), to = Math.min(len, Math.max(t0, t1))
      if (to - from > 0.01) out.push({ from: round(from), to: round(to), gap: round(gap), with: other.id, theirs: round(Math.hypot(q.x - p.x, q.z - p.z)) })
    }
  }
  return out.sort((p, q) => p.from - q.from)
}

/** Where a new door or window of `width` fits: the middle of the longest free stretch of wall (on wall
 *  `only` if given), 10 cm clear of corners and other openings. Null when no wall has room. */
export function freeSpot(room: Room, width: number, only?: number, rooms: Room[] = [room]): { wallIndex: number; offset: number } | null {
  let best = { wallIndex: -1, offset: 0, free: -1 }
  for (let i = 0; i < room.walls.length; i++) {
    if (only !== undefined && i !== only) continue
    const len = room.walls[i].length
    // a neighbour's door or window through a shared wall takes its place on this side too
    const taken = wallOpenings(rooms, room, i).map((o) => [o.offset, o.offset + o.width]).sort((a, b) => a[0] - b[0])
    let cur = 0
    for (const [a, b] of [...taken, [len, len]]) {
      const free = a - cur - 0.2
      if (free >= width && free > best.free) best = { wallIndex: i, offset: round(cur + 0.1 + (free - width) / 2), free }
      cur = Math.max(cur, b)
    }
  }
  return best.wallIndex < 0 ? null : { wallIndex: best.wallIndex, offset: best.offset }
}

// ---------- stairs ----------
export const STAIR_KINDS = ['stairs', 'stairsL', 'stairsU', 'spiral'] as const
export const isStairs = (kind: string) => (STAIR_KINDS as readonly string[]).includes(kind)

/** A flight in a staircase's own frame (front = +z): a rectangle you climb along one axis, `t` (0 at the
 *  foot, 1 at the top) going from t0 at coordinate `from` to t1 at `to`. A landing is a flight with t0 = t1. */
export type Flight = { x0: number; x1: number; z0: number; z1: number; axis: 'x' | 'z'; from: number; to: number; t0: number; t1: number }
export type StairPlan = { flights: Flight[]; spiral?: { R: number; r: number; sweep: number } }

/** How each kind of staircase is laid out in its footprint. The 3D steps and the walk up them both come
 *  from this, so what you see is what you climb.
 *  - straight: one flight up toward the back (−z)
 *  - L: up the right side, a square landing in the back corner, then left along the back
 *  - U: up the right half, a landing across the back, then up the left half toward the front again
 *  - spiral: round a central pole, foot facing the front, 315° to the top */
export function stairPlan(kind: string, size: Item['size']): StairPlan {
  const { w, d } = size, W = w / 2, D = d / 2
  if (kind === 'stairsL') {
    const fw = Math.min(1.0, W, D), L1 = d - fw, L2 = w - fw, f = L1 / (L1 + L2)
    return { flights: [
      { x0: W - fw, x1: W, z0: -D + fw, z1: D, axis: 'z', from: D, to: -D + fw, t0: 0, t1: f },
      { x0: W - fw, x1: W, z0: -D, z1: -D + fw, axis: 'z', from: 0, to: 0, t0: f, t1: f }, // the landing
      { x0: -W, x1: W - fw, z0: -D, z1: -D + fw, axis: 'x', from: W - fw, to: -W, t0: f, t1: 1 },
    ] }
  }
  if (kind === 'stairsU') {
    const ld = Math.min(W, 1.0)
    return { flights: [
      { x0: 0.03, x1: W, z0: -D + ld, z1: D, axis: 'z', from: D, to: -D + ld, t0: 0, t1: 0.5 },
      { x0: -W, x1: W, z0: -D, z1: -D + ld, axis: 'z', from: 0, to: 0, t0: 0.5, t1: 0.5 }, // the landing
      { x0: -W, x1: -0.03, z0: -D + ld, z1: D, axis: 'z', from: -D + ld, to: D, t0: 0.5, t1: 1 },
    ] }
  }
  if (kind === 'spiral') return { flights: [], spiral: { R: Math.min(W, D), r: 0.09, sweep: (315 * Math.PI) / 180 } }
  return { flights: [{ x0: -W, x1: W, z0: -D, z1: D, axis: 'z', from: D, to: -D, t0: 0, t1: 1 }] }
}

/** How far up a staircase a point in its own frame is (0 at the foot, 1 at the top), or null when the
 *  point is not on it. A little past the foot and the top still counts: those are where you step on and off. */
export function stairT(kind: string, size: Item['size'], lx: number, lz: number): number | null {
  const plan = stairPlan(kind, size)
  if (plan.spiral) {
    const { R, sweep } = plan.spiral, rr = Math.hypot(lx, lz)
    if (rr > R + 0.05 || rr < 0.12) return null
    const a = (Math.atan2(lx, lz) + 2 * Math.PI) % (2 * Math.PI) // 0 at the front, turning toward +x
    return a <= sweep ? a / sweep : null // the open wedge between top and foot is floor
  }
  const last = plan.flights.length - 1
  for (let i = 0; i <= last; i++) {
    const f = plan.flights[i], m = 0.25
    // the first flight reaches out past its foot, the last past its top: stepping on and off
    const grow = (lo: number, hi: number, at: number, by: number) => [Math.min(lo, at - (at === lo ? by : 0)), Math.max(hi, at + (at === hi ? by : 0))]
    let [x0, x1] = [f.x0, f.x1], [z0, z1] = [f.z0, f.z1]
    if (f.axis === 'z') {
      if (i === 0 && f.t1 > f.t0) [z0, z1] = grow(z0, z1, f.from, m)
      if (i === last && f.t1 > f.t0) [z0, z1] = grow(z0, z1, f.to, m)
    } else {
      if (i === 0 && f.t1 > f.t0) [x0, x1] = grow(x0, x1, f.from, m)
      if (i === last && f.t1 > f.t0) [x0, x1] = grow(x0, x1, f.to, m)
    }
    if (lx < x0 || lx > x1 || lz < z0 || lz > z1) continue
    if (f.t1 === f.t0) return f.t0
    const c = f.axis === 'z' ? lz : lx
    return f.t0 + (f.t1 - f.t0) * Math.max(0, Math.min(1, (c - f.from) / (f.to - f.from)))
  }
  return null
}

// ---------- floors ----------
/** Thickness of the floor between two storeys, m. */
export const SLAB = 0.3
/** Which floor something is on: 0 is the ground floor, 1 the one above, and so on. */
export const levelOf = (x: { level?: number }) => x.level ?? 0
/** How high floor `level` sits: every floor below it, at its tallest ceiling, plus a slab each. */
export function levelBase(rooms: Pick<Room, 'level' | 'height'>[], level: number): number {
  let y = 0
  for (let k = 0; k < level; k++) {
    const hs = rooms.filter((r) => levelOf(r) === k).map((r) => r.height)
    y += (hs.length ? Math.max(...hs) : 2.7) + SLAB
  }
  return Math.round(y * 1000) / 1000
}
/** The floors a project has, from the ground up (always the ground floor). */
export const levelsOf = (rooms: Pick<Room, 'level'>[]) => Array.from({ length: Math.max(0, ...rooms.map(levelOf)) + 1 }, (_, k) => k)

/** The floor-plan outline of the floor below, copied up as empty rooms: an upper storey usually stands on
 *  the same walls, so you start from those and change what differs. */
export function copyFloorUp(rooms: Room[], from: number): Room[] {
  return rooms.filter((r) => levelOf(r) === from).map((r) => ({
    ...structuredClone(r), id: uid(), level: from + 1,
    openings: r.openings.filter((o) => o.kind === 'window').map((o) => ({ ...o, id: uid() })), // windows line up; doors differ upstairs
  }))
}

/** World-space bounding box of all rooms. */
export function bounds(project: Project) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity, maxH = 0
  for (const r of project.rooms) {
    for (const p of wallPoints(r).pts) {
      minX = Math.min(minX, p.x + r.origin.x); maxX = Math.max(maxX, p.x + r.origin.x)
      minZ = Math.min(minZ, p.z + r.origin.z); maxZ = Math.max(maxZ, p.z + r.origin.z)
    }
    maxH = Math.max(maxH, r.height)
  }
  if (!isFinite(minX)) return { minX: -2, minZ: -2, maxX: 2, maxZ: 2, maxH: 2.7 }
  return { minX, minZ, maxX, maxZ, maxH }
}
