// Models from Poly Pizza (poly.pizza) for the pieces the other kits lack, each sized to real life. CC-BY ones
// must name their author: credits.html lists every one (keep it in step with this list).
import type { ItemKind, Variant } from './model'

const p = (id: string, name: string, w: number, d: number, h: number, turn = 0): Variant =>
  ({ id: `pp-${id}`, name, note: '3D model', size: { w, d, h }, color: '#ffffff', model: `pp/${id}.glb`, ...(turn ? { turn } : {}) })

export const POLYPIZZA: Partial<Record<ItemKind, Variant[]>> = {
  piano: [
    p('7U-93vxPOER', 'Black grand piano', 1.42, 1.7, 1.43, 3),
    p('5vbJ5vildOq', 'Wooden grand piano', 1.34, 1.7, 1.47, 3),
  ],
  fireplace: [
    p('fueH4_5W9Ug', 'Brick fireplace', 1.5, 0.51, 1.2),
    p('fBHV3AYiitX', 'Wooden fireplace', 1.4, 0.37, 1.1, 3),
    p('nzxZYIOCIr', 'Stone fireplace, carved', 1.5, 0.53, 1.18),
  ],
  railing: [
    p('4APZeLcSRuI', 'Metal railing', 2.0, 0.15, 1.1),
  ],
  curtain: [
    p('kkeII96j9N', 'Dark curtains on a rail', 2.08, 0.15, 2.6),
    p('aFWefo0cEFo', 'Light blue curtains', 2.0, 0.14, 2.6, 1),
    p('9bI1TGwmvzD', 'Blue curtains', 2.29, 0.1, 2.6),
  ],
  bed: [
    p('rXo5Rkl5LC', 'Modern bed, dark frame', 1.6, 2.1, 0.88),
    p('8qxEypin78N', 'Modern platform bed', 1.81, 2.1, 0.79),
  ],
  bunkbed: [
    p('XpysaEDXJQ', 'Metal bunk bed', 1.11, 2.05, 1.55),
    p('9SLXF-5abrQ', 'Wooden bunk bed with ladder', 1.23, 2.05, 2.1, 1),
    p('CuUYyXA9ki', 'Bunk bed with stair drawers', 0.8, 2.05, 1.66),
  ],
}
