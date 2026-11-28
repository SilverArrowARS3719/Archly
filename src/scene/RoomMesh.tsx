import { memo, useMemo, useRef, useState } from 'react'
import { CanvasTexture, DoubleSide, OrthographicCamera, Path, RepeatWrapping, Shape, SRGBColorSpace } from 'three'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import { DOOR_OPEN, doorLeaves, FloorStyle, inRoom, isStairs, levelOf, Opening, SLAB, outwardNormal, Pt, Room, roomArea, sharedSpans, snapRoomOrigin, wallOpenings, WallPiece, wallPieces, wallPoints } from '../model'
import { roomContents, shiftRoom, useStore, WallMode } from '../store'
import { cm } from './ItemMesh'
import { useFloorDrag } from './useFloorDrag'

/** The middle of a room's corners (room space), a little above the floor, for its name tag. */
const centroid = (pts: Pt[]) => {
  const n = pts.length - 1 || 1
  let x = 0, z = 0
  for (let i = 0; i < n; i++) { x += pts[i].x; z += pts[i].z }
  return [x / n, 0.05, z / n]
}

const LOW = 0.25 // height of a cut-away wall, m
const CAP = '#30363d' // dark wall tops, like the cut walls on an architect's plan
const WINDOW_CAP = '#5b9bd5'
const isWindowSpan = (ops: Opening[], from: number, to: number) =>
  ops.some((o) => o.kind === 'window' && Math.abs(o.offset - from) < 1e-6 && Math.abs(o.offset + o.width - to) < 1e-6)

/** Screen pixels per metre on the 2D plan, in 10% steps so zooming re-renders rarely; Infinity in 3D. */
function usePlanScale(plan: boolean) {
  const [px, setPx] = useState(60)
  useFrame(({ camera }) => {
    if (!plan || !(camera instanceof OrthographicCamera)) return
    const step = Math.pow(1.1, Math.round(Math.log(camera.zoom) / Math.log(1.1)))
    if (Math.abs(step - px) > 1e-6) setPx(step)
  })
  return plan ? px : Infinity
}

/** The stairwells in a room's floor or ceiling: the footprint of each flight of stairs on floor `level`
 *  whose middle is in the room, in the room's own shape coordinates (x, −z). */
function useStairwells(room: Room, level: number): Path[] {
  const key = useStore((s) => s.project.items.filter((i) => isStairs(i.kind) && levelOf(i) === level)
    .map((i) => [i.pos.x, i.pos.z, i.rotY, i.size.w, i.size.d].join(',')).join(';'))
  return useMemo(() => !key ? [] : key.split(';').map((k) => k.split(',').map(Number)).filter(([x, z]) => inRoom(room, { x, z })).map(([x, z, r, w, d]) => {
    const cos = Math.cos(r), sin = Math.sin(r)
    const at = (lx: number, lz: number) => [x + lx * cos + lz * sin - room.origin.x, -(z - lx * sin + lz * cos - room.origin.z)] as const
    const hole = new Path()
    const c = [at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2)]
    c.forEach(([u, v], k) => (k ? hole.lineTo(u, v) : hole.moveTo(u, v)))
    return hole
  }), [key, room.origin.x, room.origin.z, room.walls, room.heading])
}

const SLAB_COLOR = '#e4ded3'

export function RoomMesh({ room, base = 0, ghost = false, active = true }: { room: Room; base?: number; ghost?: boolean; active?: boolean }) {
  const { pts, winding } = useMemo(() => wallPoints(room), [room.walls, room.heading])
  const level = levelOf(room)
  const below = useStairwells(room, level - 1) // stairs coming up from the floor below open this floor
  const up = useStairwells(room, level) // stairs going up open this room's ceiling
  const showLabels = useStore((s) => s.showLabels)
  const rooms = useStore((s) => s.project.rooms)
  const plan = useStore((s) => s.view.name === 'plan')
  const drawing = useStore((s) => !!s.drawing)
  // standing in a room (eye level, walking) the walls are always up: you are inside them, not looking in
  const wallMode = useStore((s) => s.view.name === 'walk' || s.view.name === 'eye' ? 'up' : s.wallMode)
  const selected = useStore((s) => s.selected?.kind === 'room' && s.selected.id === room.id)
  const walking = useStore((s) => s.view.name === 'walk')
  const inside = useStore((s) => s.view.name === 'walk' || s.view.name === 'eye')
  // wall lengths: always on the plan; in 3D on the selected room only once a plan has more than two
  // rooms (a whole flat's labels pile up); never while walking
  const wallLabels = showLabels && !inside && (plan || selected || rooms.length <= 2)
  // on the plan a label only shows when it fits: a wall shorter on screen than its label gets none, a small
  // room's tag drops its area and then its name, so zooming out never piles text up
  const px = usePlanScale(plan)
  const box = useMemo(() => {
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z)
    return { w: Math.max(...xs) - Math.min(...xs), d: Math.max(...zs) - Math.min(...zs) }
  }, [pts])
  // the tag must fit inside the room on screen: its name's width across (about 7.6 px a letter) and its height
  const nameFits = box.w * px >= room.name.length * 7.6 + 22
  const tag = selected ? 'full' : nameFits && box.d * px >= 58 ? 'full' : nameFits && box.d * px >= 34 ? 'name' : null
  const outlineShape = (holes: Path[]) => {
    const s = new Shape()
    pts.slice(0, -1).forEach((p, i) => (i ? s.lineTo(p.x, -p.z) : s.moveTo(p.x, -p.z)))
    s.holes = holes
    return s
  }
  const floor = useMemo(() => outlineShape(below), [pts, below])
  const ceiling = useMemo(() => outlineShape(up), [pts, up])
  const n = room.walls.length
  const shared = useMemo(() => room.walls.map((_, i) => sharedSpans(rooms, room, i)), [rooms, room])
  const outline = useMemo(() => new Float32Array(pts.flatMap((p) => [p.x, 0.03, p.z])), [pts])

  // On the 2D plan a selected room drags across the floor, its furniture with it, snapping its edges to
  // the other rooms (Alt: no snap). In 3D a press on the floor stays the camera's; a click selects.
  const contents = useRef<ReturnType<typeof roomContents> | null>(null)
  const drag = useFloorDrag(
    () => {},
    () => room.origin,
    (x, z, _from, free) => {
      const s = useStore.getState()
      const cur = s.project.rooms.find((r) => r.id === room.id)
      if (!cur) return
      contents.current ??= roomContents(s.project, room.id)
      const snap = free ? { origin: { x, z }, guides: {} } : snapRoomOrigin(s.project.rooms, cur, { x, z })
      s.update((p) => shiftRoom(p, room.id, snap.origin.x - cur.origin.x, snap.origin.z - cur.origin.z, contents.current!), false)
      s.set({ guides: snap.guides })
    },
    () => plan && !drawing && useStore.getState().selected?.id === room.id,
    () => { contents.current = null; useStore.getState().set({ guides: null }) },
  )

  // a floor below the one being planned shows on the 2D plan as a faint outline, to line the new floor up on
  if (ghost) return (
    <group position={[room.origin.x, base, room.origin.z]}>
      <lineLoop>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[outline, 3]} /></bufferGeometry>
        <lineBasicMaterial color="#8a94a3" transparent opacity={0.7} />
      </lineLoop>
    </group>
  )

  const hands = active && !walking // only the floor being worked on answers to the pointer
  return (
    <group position={[room.origin.x, base, room.origin.z]}>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        {...(hands ? drag : {})}
        onClick={hands ? (e) => {
          if (drawing || e.delta > 4) return
          e.stopPropagation()
          useStore.getState().select({ kind: 'room', id: room.id })
        } : undefined}
      >
        <shapeGeometry args={[floor]} />
        <meshStandardMaterial color={room.floorColor} map={floorTexture(room.floorStyle)} roughness={0.7} />
      </mesh>
      {/* upstairs stands on a slab: the floor's own outline, a storey's floor thick, stairwells cut through */}
      {level > 0 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -SLAB - 0.002, 0]} castShadow receiveShadow>
          <extrudeGeometry args={[floor, { depth: SLAB, bevelEnabled: false }]} />
          <meshStandardMaterial color={SLAB_COLOR} roughness={0.9} />
        </mesh>
      )}
      {/* a ceiling when you stand in the room (walking, eye level); from above it would hide the room */}
      {inside && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, room.height, 0]}>
          <shapeGeometry args={[ceiling]} />
          <meshStandardMaterial color={room.ceilingColor ?? '#fbfaf7'} roughness={0.95} side={DoubleSide} />
        </mesh>
      )}
      {selected && !inside && (
        <lineLoop renderOrder={10}>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[outline, 3]} /></bufferGeometry>
          <lineBasicMaterial color="#1a73e8" depthTest={false} transparent />
        </lineLoop>
      )}
      {(plan || selected) && showLabels && !inside && tag && (
        <Html position={[...centroid(pts)] as [number, number, number]} center zIndexRange={[12, 0]} style={{ pointerEvents: 'none' }}>
          <div className={'roomtag' + (selected ? ' on' : '')}>
            <b>{room.name}</b>
            {tag === 'full' && <span>{roomArea(room).toFixed(1)} m²</span>}
          </div>
        </Html>
      )}
      {room.walls.map((w, i) => (
        // a corner whose other wall is shared stops this wall's corner fill halfway across the gap, where
        // the neighbour's own fill takes over; two rooms never paint the same corner square
        <SameWall
          ends={[cornerFill(shared[(i - 1 + n) % n], room.walls[(i - 1 + n) % n].length, 'end', room.wallThickness),
            cornerFill(shared[(i + 1) % n], 0, 'start', room.wallThickness)]}
          key={i}
          a={pts[i]}
          b={pts[i + 1]}
          n={outwardNormal(pts[i], pts[i + 1], winding)}
          inside={winding}
          room={room}
          mode={plan ? 'up' : wallMode}
          openings={wallOpenings(rooms, room, i)}
          shared={shared[i]}
          plan={plan}
          solid={hands}
          under={level > 0 ? SLAB : 0}
          // a wall shared end to end with an equally long one next door is labelled once, by one of the two rooms
          label={wallLabels && (selected || w.length * px >= 66) && (selected || !shared[i].some((s) => s.from < 0.01 && s.to > w.length - 0.01 && Math.abs(s.theirs - w.length) < 0.01 && s.with < room.id)) ? `${cm(w.length)} cm` : null}
        />
      ))}
    </group>
  )
}

type Span = ReturnType<typeof sharedSpans>[number]

/** In 3D a wall is solid to the pointer: a press or click on it never reaches the furniture behind it.
 *  A click on a wall drops the selection, like a click on empty space. Moves pass through, so a drag
 *  that runs over a wall keeps going. */
const SOLID = {
  onPointerDown: (e: ThreeEvent<PointerEvent>) => e.stopPropagation(),
  onPointerOver: (e: ThreeEvent<PointerEvent>) => e.stopPropagation(),
  onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta <= 4 && !useStore.getState().dragging) useStore.getState().select(null) },
  onDoubleClick: (e: ThreeEvent<MouseEvent>) => e.stopPropagation(),
}

/** How far a wall fills past a corner: its thickness, or half the gap when the wall meeting it there is
 *  shared right up to that corner (`at` is where the corner sits along that other wall). */
function cornerFill(spans: Span[], at: number, side: 'start' | 'end', t: number) {
  const s = spans.find((s) => Math.abs((side === 'start' ? s.from : s.to) - at) < 0.005)
  return s ? Math.min(t, s.gap / 2) : t
}
type Slab = WallPiece & { t: number; z: number }

/** Cut wall pieces where they run back to back with a neighbour: there this room draws only the half of
 *  the gap on its own side (`z` moves the slab towards the room, `t` is its thickness). */
function slabs(pieces: WallPiece[], spans: Span[], t: number, inside: number): Slab[] {
  const out: Slab[] = []
  for (const p of pieces) {
    let cur = p.from
    for (const s of spans) {
      if (s.to <= cur || s.from >= p.to) continue
      if (s.from > cur) out.push({ ...p, from: cur, to: s.from, t, z: 0 })
      const half = Math.min(t, s.gap / 2)
      out.push({ ...p, from: Math.max(cur, s.from), to: Math.min(p.to, s.to), t: half, z: inside * (t / 2 - half / 2) })
      cur = Math.min(p.to, s.to)
    }
    if (p.to > cur) out.push({ ...p, from: cur, to: p.to, t, z: 0 })
  }
  return out
}

const LEAF = '#f3efe8', HANDLE = '#b9b8b3'

/** A door: its hinged leaves standing open into the room (one, or two for a double door) with their swing
 *  arcs on the plan, the way an architect draws a door; or a sliding panel parked beside the opening.
 *  `face` is the room-side face of the wall in the wall's own z. */
function Door({ o, face, inside, plan }: { o: Opening; face: number; inside: number; plan: boolean }) {
  if (o.hinge === 'sliding') {
    // the panel has slid along the room side of the wall, past the end of the opening
    const w = o.width, lt = 0.035, x = o.offset + o.width * 1.5 - 0.04, z = face + inside * (lt / 2 + 0.015)
    return (
      <>
        <mesh position={[x, (o.height - 0.01) / 2, z]} castShadow receiveShadow>
          <boxGeometry args={[w, o.height - 0.01, lt]} />
          <meshStandardMaterial color={LEAF} roughness={0.5} />
        </mesh>
        <mesh position={[o.offset + o.width, o.height + 0.02, z]}>
          <boxGeometry args={[w * 2, 0.03, 0.05]} />
          <meshStandardMaterial color={HANDLE} metalness={0.8} roughness={0.35} />
        </mesh>
        {plan && <Line points={[[o.offset, o.height + 0.02, z], [o.offset + o.width * 2 - 0.04, o.height + 0.02, z]]} color={CAP} lineWidth={3} />}
      </>
    )
  }
  return <>{doorLeaves(o, inside).map((l, i) => <DoorLeaf key={i} o={o} hx={l.at} sx={l.dir} w={l.w} face={face} inside={inside} plan={plan} />)}</>
}

function DoorLeaf({ o, hx, sx, w, face, inside, plan }: { o: Opening; hx: number; sx: number; w: number; face: number; inside: number; plan: boolean }) {
  const lt = 0.04, open = plan ? Math.PI / 2 : DOOR_OPEN
  const arc = useMemo(() => Array.from({ length: 25 }, (_, k): [number, number, number] => {
    const t = (k / 24) * (Math.PI / 2)
    return [hx + sx * w * Math.cos(t), 0.02, face + inside * w * Math.sin(t)]
  }), [hx, sx, w, face, inside])
  return (
    <>
      <group position={[hx, 0, face]} rotation={[0, -sx * inside * open, 0]}>
        <mesh position={[sx * (w / 2), (o.height - 0.01) / 2, inside * (lt / 2)]} castShadow receiveShadow>
          <boxGeometry args={[w, o.height - 0.01, lt]} />
          <meshStandardMaterial color={LEAF} roughness={0.5} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[sx * (w - 0.07), 1.0, inside * (lt / 2 + side * 0.035)]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 0.05, 12]} />
            <meshStandardMaterial color={HANDLE} metalness={0.9} roughness={0.3} />
          </mesh>
        ))}
      </group>
      {/* from above a pale leaf vanishes into a pale floor: the plan draws it as a dark line, like a drawing */}
      {plan && <Line points={arc} color={CAP} lineWidth={1.2} dashed dashSize={0.06} gapSize={0.04} />}
      {plan && <Line points={[[hx, o.height + 0.02, face], [hx, o.height + 0.02, face + inside * w]]} color={CAP} lineWidth={3} />}
    </>
  )
}

const SKIRT = { h: 0.08, t: 0.014 }
const TRIM = '#fbfaf7' // skirting, door casings and window frames

/** `inside`: which way the room is in the wall's own z (the wall's group turns x along the wall). */
/** A wall redraws only when something about it changed: dragging one room leaves every other room's walls alone. */
const SameWall = memo(Wall, (p, q) => JSON.stringify(p) === JSON.stringify(q))

function Wall({ a, b, n, inside, room, mode, openings, shared, ends, plan, solid, under, label }: { a: Pt; b: Pt; n: Pt; inside: number; room: Room; mode: WallMode; openings: Opening[]; shared: Span[]; ends: [number, number]; plan: boolean; solid: boolean; under: number; label: string | null }) {
  const t = room.wallThickness
  const len = Math.hypot(b.x - a.x, b.z - a.z)
  const angle = Math.atan2(-(b.z - a.z), b.x - a.x)

  // Cutaway: walls between the camera and the room drop low so they never block the view.
  const [near, setNear] = useState(false)
  const nearRef = useRef(false)
  useFrame(({ camera }) => {
    if (mode !== 'cutaway') return
    const out = (camera.position.x - room.origin.x - a.x) * n.x + (camera.position.z - room.origin.z - a.z) * n.z > t
    if (out !== nearRef.current) { nearRef.current = out; setNear(out) }
  })
  // a wall shared with a next-door room is inside the house: cut away it always drops, like a dollhouse,
  // so rooms behind rooms show; only the outside walls on the far side stay up
  const h = mode === 'down' || (mode === 'cutaway' && (near || shared.length > 0)) ? Math.min(LOW, room.height) : room.height

  // shortcut: corners are filled by extending each wall by its thickness; exact for 90° corners, slightly off for other angles.
  // a shared stretch that reaches a corner runs on through the corner fill, so that fill is halved too
  const spans = shared.map((s) => ({ ...s, from: s.from < 0.005 ? -t : s.from, to: s.to > len - 0.005 ? len + t : s.to }))
  const pieces = slabs(wallPieces(len, h, t, openings), spans, t, inside)
    .map((p) => ({ ...p, from: Math.max(p.from, -ends[0]), to: Math.min(p.to, len + ends[1]) }))
    .filter((p) => p.to - p.from > 1e-4)
  const ox = a.x + (n.x * t) / 2, oz = a.z + (n.z * t) / 2
  const spanAt = (x: number) => shared.find((s) => x >= s.from && x <= s.to)
  // the length label sits on the longest solid stretch of wall, never over a doorway or a window
  const labelX = useMemo(() => {
    const solid = wallPieces(len, 1, 0, openings).filter((p) => p.bottom === 0 && p.top === 1)
    const best = solid.reduce<WallPiece | null>((b, p) => (!b || p.to - p.from > b.to - b.from ? p : b), null)
    return best && best.to - best.from > 0.4 ? (best.from + best.to) / 2 : len / 2
  }, [len, openings])

  return (
    <group position={[ox, 0, oz]} rotation={[0, angle, 0]}>
      {pieces.map((p, i) => (
        <group key={i}>
          {/* upstairs a wall reaches down through the slab to meet the wall below, so no gap shows outside */}
          <mesh position={[(p.from + p.to) / 2, (p.bottom - (p.bottom === 0 ? under : 0) + p.top) / 2, p.z]} castShadow receiveShadow {...(plan || !solid ? {} : SOLID)}>
            <boxGeometry args={[p.to - p.from, p.top - p.bottom + (p.bottom === 0 ? under : 0), p.t]} />
            <meshStandardMaterial color={room.wallColor} roughness={0.95} />
          </mesh>
          {/* top cap: dark over solid wall, blue over windows, none over doors, so openings read on the plan */}
          {p.top === h && (p.bottom === 0 || isWindowSpan(openings, p.from, p.to)) && (
            <mesh position={[(p.from + p.to) / 2, h + 0.004, p.z]}>
              <boxGeometry args={[p.to - p.from, 0.008, p.t + 0.002]} />
              <meshBasicMaterial color={p.bottom === 0 ? CAP : WINDOW_CAP} />
            </mesh>
          )}
        </group>
      ))}
      {/* skirting board along the inside face, wherever the wall reaches the floor */}
      {pieces.filter((p) => p.bottom === 0 && p.top > SKIRT.h).map((p, i) => {
        const from = Math.max(p.from, 0), to = Math.min(p.to, len)
        return to - from > 0.01 && (
          <mesh key={'s' + i} position={[(from + to) / 2, SKIRT.h / 2, inside * (t / 2 + SKIRT.t / 2)]} receiveShadow>
            <boxGeometry args={[to - from, SKIRT.h, SKIRT.t]} />
            <meshStandardMaterial color={TRIM} roughness={0.45} />
          </mesh>
        )
      })}
      {/* a neighbour's door through a shared wall is framed and hung by the room that owns it */}
      {h === room.height && openings.filter((o) => !o.id.includes('@')).map((o) => {
        const s = spanAt(o.offset + o.width / 2), depth = s ? s.gap : t
        return (
          <group key={o.id}>
            <OpeningTrim o={o} t={depth} z={inside * (t / 2 - depth / 2)} inside={inside} />
            {o.kind === 'door' && <Door o={o} face={inside * (t / 2)} inside={inside} plan={plan} />}
          </group>
        )
      })}
      {label && (
        <Html position={[labelX, h + 0.15, 0]} center className="label" zIndexRange={[10, 0]}>
          {label}
        </Html>
      )}
    </group>
  )
}

/** A frame round each door and window; a window also gets glass, a middle bar and a sill inside. */
function OpeningTrim({ o, t, z, inside }: { o: Opening; t: number; z: number; inside: number }) {
  const f = 0.05, depth = t + 0.02, cx = o.offset + o.width / 2
  const top = o.sill + o.height
  const bars: { p: [number, number, number]; s: [number, number, number] }[] = [
    { p: [o.offset - f / 2, o.sill + o.height / 2 + (o.kind === 'door' ? f / 2 : 0), 0], s: [f, o.height + (o.kind === 'door' ? f : f * 2), depth] },
    { p: [o.offset + o.width + f / 2, o.sill + o.height / 2 + (o.kind === 'door' ? f / 2 : 0), 0], s: [f, o.height + (o.kind === 'door' ? f : f * 2), depth] },
    { p: [cx, top + f / 2, 0], s: [o.width, f, depth] },
  ]
  if (o.kind === 'window') bars.push({ p: [cx, o.sill - f / 2, 0], s: [o.width, f, depth] })
  return (
    <group position={[0, 0, z]}>
      {bars.map((b, i) => (
        <mesh key={i} position={b.p} castShadow receiveShadow>
          <boxGeometry args={b.s} />
          <meshStandardMaterial color={TRIM} roughness={0.4} />
        </mesh>
      ))}
      {o.kind === 'window' && (
        <>
          <mesh position={[cx, o.sill + o.height / 2, 0]}>
            <boxGeometry args={[o.width, o.height, 0.008]} />
            <meshPhysicalMaterial color="#cfe6ff" transparent opacity={0.22} roughness={0.03} metalness={0.1} />
          </mesh>
          <mesh position={[cx, o.sill + o.height / 2, 0]} castShadow>
            <boxGeometry args={[0.03, o.height, 0.04]} />
            <meshStandardMaterial color={TRIM} roughness={0.4} />
          </mesh>
          <mesh position={[cx, o.sill - 0.012, inside * (t / 2 + 0.03)]} castShadow receiveShadow>
            <boxGeometry args={[o.width + 0.12, 0.024, 0.07]} />
            <meshStandardMaterial color={TRIM} roughness={0.35} />
          </mesh>
        </>
      )}
    </group>
  )
}

// Floor textures are drawn once in code (no image files) and tinted by the floor color.
const textures: Partial<Record<FloorStyle, CanvasTexture | null>> = {}
const TILE_M = 1.2 // one texture covers 1.2 m × 1.2 m

function floorTexture(style: FloorStyle) {
  if (style === 'plain') return null
  if (textures[style] !== undefined) return textures[style]!
  const size = 1024, px = size / TILE_M
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  if (style === 'wood') {
    const plank = 0.15 * px
    for (let y = 0; y < size; y += plank) {
      let x = -rnd() * size * 0.6
      while (x < size) {
        const len = (0.6 + rnd() * 0.6) * px
        const v = 228 + Math.floor(rnd() * 27)
        g.fillStyle = `rgb(${v},${v},${v})`
        g.fillRect(x, y, len, plank)
        g.strokeStyle = 'rgba(0,0,0,0.05)'
        for (let k = 0; k < 4; k++) {
          const gy = y + rnd() * plank
          g.beginPath(); g.moveTo(x, gy); g.lineTo(x + len, gy + (rnd() - 0.5) * 6); g.stroke()
        }
        g.fillStyle = 'rgba(0,0,0,0.2)'
        g.fillRect(x, y, 2, plank)
        x += len
      }
      g.fillStyle = 'rgba(0,0,0,0.2)'
      g.fillRect(0, y, size, 2)
    }
  } else {
    const tile = 0.6 * px
    for (let y = 0; y < size; y += tile) for (let x = 0; x < size; x += tile) {
      const v = 240 + Math.floor(rnd() * 15)
      g.fillStyle = `rgb(${v},${v},${v})`
      g.fillRect(x, y, tile, tile)
    }
    g.fillStyle = 'rgba(0,0,0,0.22)'
    for (let i = 0; i <= size; i += tile) { g.fillRect(i - 2, 0, 4, size); g.fillRect(0, i - 2, size, 4) }
  }
  const tex = new CanvasTexture(c)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(1 / TILE_M, 1 / TILE_M)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  textures[style] = tex
  return tex
}
