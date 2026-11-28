import { Suspense, useEffect, useMemo } from 'react'
import { BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, EdgesGeometry, MeshPhysicalMaterial, Object3D, RepeatWrapping, SphereGeometry, SRGBColorSpace } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Html } from '@react-three/drei'
import { clampToRoom, Item, MaterialKind, variantOf } from '../model'
import { hangOnWall } from '../draw'
import { ModelPiece } from './ModelPiece'
import { isDark, mix } from '../themes'
import { actions, pickedItems, toggleInGroup, useStore } from '../store'
import { useFloorDrag } from './useFloorDrag'
import { Part, parts } from './furniture'

const CYL = new CylinderGeometry(0.5, 0.5, 1, 40)
const TAPER = new CylinderGeometry(0.5, 0.34, 1, 20)
const SPHERE = new SphereGeometry(0.5, 16, 12)
const EDGES = new EdgesGeometry(new BoxGeometry(1, 1, 1))

// shortcut: geometries and materials are cached for the session and never freed; a session makes a few
// hundred at most. Free them on project switch if memory ever shows up in a profile.
const boxes = new Map<string, BufferGeometry>()
function boxGeometry(s: Part['s'], r = 0) {
  const k = s.map((v) => v.toFixed(3)).join('|') + '|' + r.toFixed(3)
  let g = boxes.get(k)
  if (!g) {
    const rr = Math.min(r, ...s.map((v) => v / 2 - 0.0005))
    g = rr > 0.0008 ? new RoundedBoxGeometry(s[0], s[1], s[2], 3, rr) : new BoxGeometry(s[0], s[1], s[2])
    boxes.set(k, g)
  }
  return g
}

const materials = new Map<string, MeshPhysicalMaterial>()
export function material(color: string, kind: MaterialKind | 'glass' | 'glow') {
  const k = color + kind
  let m = materials.get(k)
  if (m) return m
  m = new MeshPhysicalMaterial({ color })
  if (kind === 'matte') { m.roughness = 0.85 }
  if (kind === 'fabric') { m.roughness = 1; m.sheen = 0.6; m.sheenRoughness = 0.7; m.sheenColor.set(mix(color, '#ffffff', 0.35)) }
  if (kind === 'leather') { m.roughness = 0.42; m.clearcoat = 0.35; m.clearcoatRoughness = 0.45; m.sheen = 0.2; m.sheenRoughness = 0.5 }
  if (kind === 'wood') { m.roughness = 0.5; m.map = woodTexture(); m.clearcoat = 0.12; m.clearcoatRoughness = 0.5 }
  if (kind === 'gloss') { m.roughness = 0.18; m.clearcoat = 0.6; m.clearcoatRoughness = 0.15 }
  if (kind === 'metal') { m.roughness = 0.32; m.metalness = 0.9 }
  if (kind === 'glow') { m.emissive.set(color); m.emissiveIntensity = 2.2; m.toneMapped = false; m.roughness = 1 } // flames light themselves
  if (kind === 'glass') {
    // light glass (shower screens, mirrors) you see through; dark glass (a TV, a washer door) stays a shiny panel
    const dark = isDark(color)
    m.roughness = 0.04; m.clearcoat = 1; m.clearcoatRoughness = 0.03
    m.transparent = !dark; m.opacity = dark ? 1 : 0.32; m.depthWrite = dark
  }
  materials.set(k, m)
  return m
}

let wood: CanvasTexture | null = null
/** Light wood grain drawn once in code, tinted by each item's colour. */
function woodTexture() {
  if (wood) return wood
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 512, 512)
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 70; i++) {
    const y = rnd() * 512, a = 0.03 + rnd() * 0.07, amp = 2 + rnd() * 6, f = 0.004 + rnd() * 0.01
    g.strokeStyle = `rgba(70,40,15,${a})`
    g.lineWidth = 0.6 + rnd() * 1.8
    g.beginPath()
    for (let x = 0; x <= 512; x += 8) g.lineTo(x, y + Math.sin(x * f + i) * amp)
    g.stroke()
  }
  wood = new CanvasTexture(c)
  wood.wrapS = wood.wrapT = RepeatWrapping
  wood.colorSpace = SRGBColorSpace
  wood.anisotropy = 8
  return wood
}

const tmp = new Object3D()
/** All of a piece's parts that share a finish, baked into one geometry in the piece's own space. Parts too
 *  thin to throw a shadow (rugs, screens, handles) go in a group of their own that casts none. */
function mergeParts(list: Part[], item: Item) {
  const groups = new Map<string, { mat: MeshPhysicalMaterial; shadow: boolean; geos: BufferGeometry[] }>()
  for (const part of list) {
    const round = !part.shape || part.shape === 'box'
    const base = round ? boxGeometry(part.s, part.r) : part.shape === 'cyl' ? CYL : part.shape === 'sphere' ? SPHERE : TAPER
    tmp.position.set(...part.p)
    tmp.rotation.set(...(part.rot ?? [0, 0, 0]))
    if (round) tmp.scale.set(1, 1, 1); else tmp.scale.set(...part.s)
    tmp.updateMatrix()
    const g = (base.index ? base.toNonIndexed() : base.clone()).applyMatrix4(tmp.matrix)
    const color = part.color ?? item.color, kind = part.mat ?? item.material, shadow = part.s[1] > 0.02 && Math.min(...part.s) > 0.008
    const key = color + kind + shadow
    const grp = groups.get(key) ?? { mat: material(color, kind), shadow, geos: [] }
    grp.geos.push(g)
    groups.set(key, grp)
  }
  return [...groups.values()].map((g) => {
    const geometry = mergeGeometries(g.geos) ?? g.geos[0]
    if (geometry !== g.geos[0]) g.geos.forEach((x) => x.dispose())
    return { geometry, material: g.mat, shadow: g.shadow }
  })
}

export function ItemMesh({ item, base = 0, active = true }: { item: Item; base?: number; active?: boolean }) {
  const selected = useStore((s) => s.selected?.kind === 'item' && s.selected.id === item.id)
  const dragging = useStore((s) => s.dragging)
  const walking = useStore((s) => s.view.name === 'walk') // walking, a drag on a piece moves it; elsewhere it looks round
  const list = useMemo(() => parts(item), [item.id, item.kind, item.size.w, item.size.d, item.size.h, item.color, item.shape?.deskDepth, item.shape?.returnWidth, item.shape?.returnLeft, item.frame, item.variant])
  // one mesh per finish, not one per part: a whole house of furniture is a few hundred draw calls, not thousands
  const merged = useMemo(() => mergeParts(list, item), [list, item.color, item.material])
  useEffect(() => () => merged.forEach((m) => m.geometry.dispose()), [merged])
  const { w, d, h } = item.size
  const lift = item.elevation ?? 0
  const style = variantOf(item), model = style?.model // a real 3D model; the simple shapes show while it loads
  const shapes = merged.map((m, i) => <mesh key={i} geometry={m.geometry} material={m.material} castShadow={m.shadow} receiveShadow />)
  const grouped = useStore((s) => s.group.includes(item.id))
  const groupSize = useStore((s) => (s.selected?.id === item.id ? s.group.length : 0))
  const drag = useFloorDrag(
    (e) => {
      const s = useStore.getState()
      if (e.nativeEvent.shiftKey) return toggleInGroup(item.id) // Shift-click: one more, or one fewer
      if (!pickedItems(s).includes(item.id)) s.select({ kind: 'item', id: item.id }) // a picked piece keeps the group, to drag it
    },
    () => item.pos,
    (x, z, from, free) => useStore.getState().update((p) => {
      const it = p.items.find((i) => i.id === item.id)
      if (!it) return
      const was = it.pos
      it.pos = clampToRoom(p.rooms, it, from, x, z)
      // a piece hung on a wall (a wall cabinet, a shelf, a mirror) snaps flush to the nearest wall, facing the room,
      // so it can sit above a desk, a counter or a bed; Alt drags it freely
      if ((it.elevation ?? 0) > 0 && !free) { const w = hangOnWall(p.rooms, it); if (w) { it.pos = w.pos; it.rotY = w.rotY } }
      // the rest of the picked pieces follow by the same step
      const ids = pickedItems(useStore.getState())
      if (ids.includes(item.id)) for (const o of p.items) if (o.id !== item.id && ids.includes(o.id)) o.pos = { x: Math.round((o.pos.x + it.pos.x - was.x) * 1000) / 1000, z: Math.round((o.pos.z + it.pos.z - was.z) * 1000) / 1000 }
    }, false),
  )

  return (
    <group
      name={item.id}
      position={[item.pos.x, base + lift, item.pos.z]}
      rotation={[0, item.rotY, 0]}
      {...(active ? drag : {})} // furniture on another floor is scenery
      // the click must stop here: the floor under the piece would take it and select the whole room
      onClick={active ? (e) => e.stopPropagation() : undefined}
      onDoubleClick={walking || !active ? undefined : (e) => { e.stopPropagation(); useStore.getState().set({ focus: { x: item.pos.x, y: base + lift + h / 2, z: item.pos.z, n: Date.now() } }) }}
    >
      {model
        ? <Suspense fallback={shapes}><ModelPiece model={model} size={item.size} color={item.color} turn={style?.turn} frame={item.frame} /></Suspense>
        : shapes}
      {(selected || grouped) && (
        <lineSegments geometry={EDGES} position={[0, h / 2, 0]} scale={[w + 0.03, h + 0.03, d + 0.03]} renderOrder={10}>
          <lineBasicMaterial color="#1a73e8" depthTest={false} transparent />
        </lineSegments>
      )}
      {selected && (
        <Html position={[0, Math.max(h, 0.3) + 0.2, 0]} center zIndexRange={[30, 20]} style={{ pointerEvents: dragging ? 'none' : 'auto' }}>
          <div className="actionbar" onPointerDown={(e) => e.stopPropagation()}>
            <span className="dims">{groupSize > 0 ? `${groupSize + 1} pieces` : `${cm(w)} × ${cm(d)} × ${cm(h)} cm`}</span>
            <button title="Turn left 15° (Q)" aria-label="Turn left 15 degrees" onClick={() => actions.rotate(15)}><Icon d="M4 9a6 6 0 1 1 1.8 4.3M4 9V5m0 4h4" /></button>
            <button title="Turn right 15° (E)" aria-label="Turn right 15 degrees" onClick={() => actions.rotate(-15)}><Icon d="M16 9a6 6 0 1 0-1.8 4.3M16 9V5m0 4h-4" /></button>
            <button title="Turn 90° (R)" onClick={() => actions.rotate(-90)}>90°</button>
            <button title="Duplicate (Ctrl+D)" aria-label="Duplicate" onClick={() => actions.duplicate()}><Icon d="M7 7h9v9H7zM4 13V4h9" /></button>
            <button title="Delete (Del)" aria-label="Delete" className="danger" onClick={() => actions.remove()}><Icon d="M4 6h12M8 6V4h4v2m-6 0 1 10h6l1-10" /></button>
          </div>
        </Html>
      )}
    </group>
  )
}

export const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
)

export const cm = (m: number) => Math.round(m * 100)
