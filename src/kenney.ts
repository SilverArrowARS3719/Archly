// The simple-style 3D models from Kenney's Furniture Kit (kenney.nl, CC0), sized to real life (the kit's units x 1.85).
import type { ItemKind, Variant } from './model'

const k = (id: string, name: string, w: number, d: number, h: number, color = '#b48a62'): Variant => ({ id, name, note: '3D model, simple style', size: { w, d, h }, color, model: `kenney/${id}.glb` })
// the colour is the fabric's where the model has fabric (sofas, beds, chairs, rugs), else the wood's

export const KENNEY: Partial<Record<ItemKind, Variant[]>> = {
  bed: [
    k('bedDouble', 'Double bed', 1.77, 2.08, 0.69, '#4f6d8f'),
    k('bedSingle', 'Single bed', 1.06, 2.08, 0.69, '#7a9a7e'),
  ],
  bunkbed: [
    k('bedBunk', 'Bunk bed, simple', 1.06, 2.03, 1.57, '#4f6d8f'),
  ],
  sofa: [
    k('loungeSofa', 'Lounge sofa', 1.81, 0.76, 0.85, '#8f969c'),
    k('loungeSofaLong', 'Sofa with chaise', 1.81, 1.52, 0.85, '#b5a998'),
    k('loungeSofaCorner', 'Lounge corner sofa', 1.81, 1.81, 0.85, '#6b7378'),
    k('loungeDesignSofa', 'Design sofa', 2.07, 0.76, 0.74, '#c9b8a0'),
    k('loungeDesignSofaCorner', 'Design corner sofa', 2.5, 2.5, 0.74, '#8f969c'),
    k('benchCushion', 'Cushioned bench', 1.2, 0.4, 0.48, '#c9b8a0'),
  ],
  chair: [
    k('chairCushion', 'Cushioned dining chair', 0.45, 0.48, 0.88, '#c9b8a0'),
    k('chairModernCushion', 'Modern chair', 0.45, 0.48, 0.88, '#8f969c'),
    k('chairModernFrameCushion', 'Frame chair', 0.45, 0.48, 0.88, '#4f6d8f'),
    k('chairRounded', 'Rounded chair', 0.45, 0.48, 0.86, '#b5655b'),
    k('chairDesk', 'Desk chair', 0.62, 0.58, 1.12, '#2f2f2f'),
    k('loungeChair', 'Lounge armchair', 0.91, 0.76, 0.85, '#7a9a7e'),
    k('loungeChairRelax', 'Recliner', 0.91, 1.25, 1.17, '#6b4a32'),
    k('loungeDesignChair', 'Design armchair', 1.0, 0.76, 0.74, '#c9b8a0'),
    k('stoolBar', 'Round bar stool', 0.45, 0.4, 0.8, '#2f2f2f'),
    k('stoolBarSquare', 'Square bar stool', 0.38, 0.37, 0.75),
  ],
  table: [
    k('table', 'Simple table', 1.56, 0.83, 0.75),
    k('tableCloth', 'Table with cloth', 1.56, 0.83, 0.75, '#f2efe9'),
    k('tableCross', 'Cross-leg table', 1.58, 0.83, 0.75),
    k('tableGlass', 'Glass table', 1.56, 0.83, 0.75),
    k('tableRound', 'Round dining table', 1.2, 1.2, 0.75),
    k('tableCoffee', 'Wooden coffee table', 1.22, 0.74, 0.43),
    k('tableCoffeeGlass', 'Glass coffee table', 1.22, 0.74, 0.43),
    k('tableCoffeeSquare', 'Square coffee table', 0.74, 0.74, 0.43),
    k('sideTable', 'Console table with shelf', 0.99, 0.41, 0.75),
    k('sideTableDrawers', 'Console table with drawers', 0.99, 0.41, 0.75),
    k('desk', 'Desk', 1.36, 0.73, 0.75),
    k('cabinetBedDrawer', 'Nightstand', 0.49, 0.4, 0.55),
  ],
  ltable: [
    k('deskCorner', 'Corner desk', 1.6, 1.6, 0.75),
  ],
  cupboard: [
    k('bookcaseClosedDoors', 'Cabinet with doors', 0.74, 0.46, 1.57),
    k('bookcaseClosedWide', 'Wide cabinet', 1.48, 0.46, 1.46),
    k('cabinetTelevision', 'TV cabinet', 1.48, 0.46, 0.57),
  ],
  shelf: [
    k('bookcaseOpen', 'Open bookcase', 0.74, 0.46, 1.63),
    k('bookcaseOpenLow', 'Low bookcase', 0.74, 0.46, 0.74),
    k('bookcaseClosed', 'Closed bookcase', 0.74, 0.46, 1.57),
  ],
  rug: [
    k('rugRectangle', 'Rectangle rug', 2.0, 1.4, 0.02, '#c9b8a0'),
    k('rugRounded', 'Rounded rug', 2.0, 1.4, 0.02, '#8f969c'),
    k('rugRound', 'Round rug', 1.6, 1.6, 0.02, '#b5a998'),
    k('rugSquare', 'Square rug', 1.6, 1.6, 0.02, '#7a9a7e'),
    k('rugDoormat', 'Doormat', 0.79, 0.44, 0.02, '#6b4a32'),
  ],
  tv: [
    k('televisionModern', 'Modern TV', 1.27, 0.24, 0.84),
    k('televisionVintage', 'Vintage TV', 0.76, 0.5, 0.5),
  ],
  plant: [
    k('pottedPlant', 'Tall potted plant', 0.39, 0.45, 1.21),
    k('plantSmall1', 'Small plant', 0.18, 0.18, 0.26),
    k('plantSmall2', 'Small leafy plant', 0.18, 0.18, 0.26),
    k('plantSmall3', 'Small succulent', 0.18, 0.16, 0.27),
  ],
  counter: [
    k('kitchenCabinet', 'Base cabinet', 0.6, 0.6, 0.9),
    k('kitchenCabinetDrawer', 'Drawer unit', 0.6, 0.6, 0.9),
    k('kitchenSink', 'Sink unit', 0.6, 0.6, 0.98),
    k('kitchenBar', 'Breakfast bar', 0.8, 0.39, 0.9),
  ],
  stove: [
    k('kitchenStove', 'Gas cooker', 0.6, 0.6, 0.9),
    k('kitchenStoveElectric', 'Electric cooker', 0.6, 0.6, 0.9),
  ],
  wallcabinet: [
    k('kitchenCabinetUpper', 'Upper cabinet', 0.6, 0.35, 0.72),
    k('kitchenCabinetUpperDouble', 'Double upper cabinet', 0.8, 0.35, 0.72),
    k('kitchenCabinetUpperLow', 'Low upper cabinet', 0.8, 0.35, 0.36),
    k('bathroomCabinet', 'Bathroom wall cabinet', 0.43, 0.2, 0.72),
  ],
  fridge: [
    k('kitchenFridge', 'Fridge', 0.6, 0.65, 1.8),
    k('kitchenFridgeLarge', 'American fridge', 0.92, 0.72, 1.8),
    k('kitchenFridgeSmall', 'Under-counter fridge', 0.6, 0.6, 0.85),
    k('kitchenFridgeBuiltIn', 'Built-in fridge', 0.6, 0.6, 1.78),
  ],
  washer: [
    k('washer', 'Washing machine', 0.6, 0.6, 0.85),
    k('dryer', 'Tumble dryer', 0.6, 0.6, 0.85),
    k('washerDryerStacked', 'Washer and dryer stack', 0.6, 0.6, 1.7),
  ],
  toilet: [
    k('toilet', 'Round toilet', 0.4, 0.65, 0.78),
    k('toiletSquare', 'Square toilet', 0.4, 0.6, 0.78),
  ],
  basin: [
    k('bathroomSink', 'Pedestal sink', 0.55, 0.45, 0.9),
    k('bathroomSinkSquare', 'Square sink', 0.6, 0.45, 0.92),
    k('bathroomCabinetDrawer', 'Vanity unit', 0.8, 0.55, 0.85),
  ],
  shower: [
    k('shower', 'Square shower', 0.9, 0.9, 2.0),
    k('showerRound', 'Corner shower', 0.9, 0.9, 2.0),
  ],
  bathtub: [
    k('bathtub', 'Bathtub', 1.7, 0.75, 0.6),
  ],
  mirror: [
    k('bathroomMirror', 'Bathroom mirror', 0.56, 0.12, 0.8),
  ],
}
