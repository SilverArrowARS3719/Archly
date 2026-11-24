import { useEffect, useMemo, useRef, useState } from 'react'
import { OrthographicCamera } from 'three'
import { ThreeEvent, useThree } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import { levelBase, Pt, roomFromCorners, uid, worldCorners } from '../model'
import { useStore } from '../store'
import { corridorOutline, snapCorner, wallAt } from '../draw'
import { toast } from '../ui/Dialog'

const PLANE_Y = 3.5 // above every wall, so the pen catches the pointer before furniture or floors do
const ACCENT = '#1a73e8'

/** Drawing a room on the 2D plan: click its inside corners; it closes on the first corner, a double
 *  click or Enter. Type a length (cm) and press Enter to place the next corner exactly. */
export function DrawTool() {
  const points = useStore((s) => s.drawing)
  const rooms = useStore((s) => s.project.rooms)
  const camera = useThree((s) => s.camera)
  const base = useStore((s) => levelBase(s.project.rooms, s.level)) // the pen draws on the floor being planned
  const [cursor, setCursor] = useState<{ p: Pt; guides: { x?: number; z?: number }; onFirst: boolean } | null>(null)
  const [typed, setTyped] = useState('')
  const vertices = useMemo(() => rooms.flatMap(worldCorners), [rooms])
  const snapOn = useStore((s) => s.snap)
  const corridor = useStore((s) => s.drawKind === 'corridor')
  const width = useStore((s) => s.corridorWidth)

  const tol = () => 12 / (camera instanceof OrthographicCamera ? camera.zoom : 60) // 12 screen pixels
  // Shift, or the snap switch off, draws exactly where you click; a corridor never closes on its first corner
  const snap = (raw: Pt, shift: boolean) => { const c = snapCorner(raw, points ?? [], vertices, tol(), shift || !snapOn); return corridor ? { ...c, onFirst: false } : c }

  const close = drawClose
  const place = (p: Pt) => { drawPlace(p); setTyped('') }
  useEffect(() => { if (!points) { setCursor(null); setTyped('') } }, [!points])

  // the keyboard while drawing: a typed length, Enter, Backspace, Escape. One listener for the whole
  // drawing, reading the latest length and pointer through refs, so fast typing never drops a digit.
  const typedRef = useRef(''), cursorRef = useRef(cursor)
  typedRef.current = typed
  cursorRef.current = cursor
  const active = !!points
  useEffect(() => {
    if (!active) return
    const setT = (t: string) => { typedRef.current = t; setTyped(t) }
    const onKey = (e: KeyboardEvent) => {
      const s = useStore.getState(), pts = s.drawing
      if (!pts || (e.target as HTMLElement).tagName === 'INPUT') return // the drawing bar's own length field
      const typed = typedRef.current, cursor = cursorRef.current
      if (/^[0-9.]$/.test(e.key)) { setT((typed + e.key).slice(0, 6)); e.preventDefault(); return }
      if (e.key === 'Backspace') {
        e.preventDefault()
        if (typed) setT(typed.slice(0, -1))
        else s.set({ drawing: pts.slice(0, -1) })
      } else if (e.key === 'Escape') {
        e.preventDefault()
        if (typed) setT('')
        else { s.set({ drawing: null }); setCursor(null) }
      } else if (e.key === 'Enter') {
        e.preventDefault()
        const cmTyped = parseFloat(typed)
        const last = pts[pts.length - 1]
        if (typed && isFinite(cmTyped) && cmTyped > 0 && last && cursor) {
          // the exact length, along the 15° step nearest the pointer: the pointer may sit on another
          // room's corner (snapped there), which must not tilt a wall typed as a straight length
          const step = Math.PI / 12
          drawWall(cmTyped, Math.round(Math.atan2(cursor.p.z - last.z, cursor.p.x - last.x) / step) * step)
          setT('')
        } else if (!typed) drawClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  if (!points) return null
  const last = points[points.length - 1]
  const preview = cursor && last ? cursor.p : null
  const len = preview && last ? Math.hypot(preview.x - last.x, preview.z - last.z) : 0
  const angle = preview && last ? Math.round((-Math.atan2(preview.z - last.z, preview.x - last.x) * 180) / Math.PI) : 0
  const y = base + 3.2

  return (
    <group>
      <mesh
        position={[0, base + PLANE_Y, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          const c = snap({ x: e.point.x, z: e.point.z }, e.nativeEvent.shiftKey)
          cursorRef.current = c // Enter right after a move uses this move, before React draws it
          setCursor(c)
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation()
          if (e.delta > 4) return // that was a drag to slide the plan, not a click
          const c = snap({ x: e.point.x, z: e.point.z }, e.nativeEvent.shiftKey)
          c.onFirst ? close() : place(c.p)
        }}
        onDoubleClick={(e) => { e.stopPropagation(); close() }}
      >
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* the corners placed so far, the wall being drawn, and the guide lines it snapped to */}
      {points.length > 1 && <Line points={points.map((p) => [p.x, y, p.z] as [number, number, number])} color={ACCENT} lineWidth={3} />}
      {/* a corridor shows the band it will be, around its middle line */}
      {corridor && (() => { const band = corridorOutline(preview ? [...points, preview] : points, width); return band.length > 2 && <Line points={[...band, band[0]].map((p) => [p.x, y, p.z] as [number, number, number])} color={ACCENT} lineWidth={1.5} transparent opacity={0.7} /> })()}
      {preview && last && <Line points={[[last.x, y, last.z], [preview.x, y, preview.z]]} color={ACCENT} lineWidth={3} dashed dashSize={0.12} gapSize={0.08} />}
      {preview && points.length >= 2 && !corridor && <Line points={[[preview.x, y, preview.z], [points[0].x, y, points[0].z]]} color={ACCENT} lineWidth={1} transparent opacity={0.35} />}
      {cursor?.guides.x !== undefined && <Line points={[[cursor.guides.x, y, -100], [cursor.guides.x, y, 100]]} color="#e8590c" lineWidth={1} dashed dashSize={0.1} gapSize={0.1} />}
      {cursor?.guides.z !== undefined && <Line points={[[-100, y, cursor.guides.z], [100, y, cursor.guides.z]]} color="#e8590c" lineWidth={1} dashed dashSize={0.1} gapSize={0.1} />}
      {points.map((p, i) => (
        <mesh key={i} position={[p.x, y + 0.01, p.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[i === 0 ? 0.09 : 0.06, 24]} />
          <meshBasicMaterial color={i === 0 && cursor?.onFirst ? '#e8590c' : ACCENT} />
        </mesh>
      ))}
      {cursor && (
        <mesh position={[cursor.p.x, y + 0.02, cursor.p.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.07, 0.1, 24]} />
          <meshBasicMaterial color={cursor.onFirst ? '#e8590c' : ACCENT} />
        </mesh>
      )}
      {preview && last && (
        <Html position={[(last.x + preview.x) / 2, y, (last.z + preview.z) / 2]} center zIndexRange={[40, 30]} style={{ pointerEvents: 'none' }}>
          <div className="drawtag">
            {typed ? <><b>{typed}</b> cm <em>Enter to place</em></> : <><b>{Math.round(len * 100)}</b> cm · {angle}°</>}
          </div>
        </Html>
      )}
    </group>
  )
}

// The pen's actions, shared by the plan (clicks, keys) and the drawing bar (taps, typed lengths).

/** Finish the room drawn so far (three corners at least; a corridor two points) and select it. */
export function drawClose() {
  const s = useStore.getState(), pts = s.drawing
  const corridor = s.drawKind === 'corridor'
  if (!pts || pts.length < (corridor ? 2 : 3)) return
  if ((corridor ? pts.length * 2 : pts.length) > 64) return toast('A room can have up to 64 corners. Undo a few, or draw it as two rooms.')
  const outline = corridor ? corridorOutline(pts, s.corridorWidth) : pts
  const count = s.project.rooms.filter((r) => /^Corridor/.test(r.name) === corridor).length + 1
  const name = corridor ? `Corridor${count > 1 ? ' ' + count : ''}` : nextRoomName ?? `Room ${s.project.rooms.length + 1}`
  nextRoomName = null
  const room = { ...roomFromCorners(outline, name), ...(corridor ? { floorStyle: 'tile' as const } : {}), ...(s.level ? { level: s.level } : {}) }
  s.update((p) => { p.rooms.push(room) })
  // straight on to its doors: the pen becomes the door tool, so the next click on a wall puts one in
  s.set({ drawing: null, placing: 'door' })
  s.select({ kind: 'room', id: room.id })
  toast(`${room.name} drawn. Now click one of its walls to put in a door.`)
}

/** Put down the next corner; landing on the first corner closes the room. */
export function drawPlace(p: Pt) {
  const s = useStore.getState(), pts = s.drawing ?? []
  const first = pts[0]
  if (first && pts.length >= 3 && s.drawKind === 'room' && Math.hypot(p.x - first.x, p.z - first.z) < 0.005) return drawClose()
  const last = pts[pts.length - 1]
  if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.01) return // a second click on the same spot
  s.set({ drawing: [...pts, p] })
}

/** The next wall at an exact length (cm) and direction (radians in plan space, 0 = right, π/2 = down). */
export function drawWall(cmLength: number, angle: number) {
  const pts = useStore.getState().drawing, last = pts?.[pts.length - 1]
  if (!last || !(cmLength > 0) || cmLength > 20000) return // walls up to 200 m: a plan must stay openable
  drawPlace({ x: round(last.x + (Math.cos(angle) * cmLength) / 100), z: round(last.z + (Math.sin(angle) * cmLength) / 100) })
}

/** The name the next drawn room takes (set by the welcome steps: "Bedroom", "Kitchen"…), once. */
let nextRoomName: string | null = null
export const nameNextRoom = (n: string | null) => { nextRoomName = n }

/** Take back the last corner. */
export function drawUndo() {
  const s = useStore.getState()
  if (s.drawing) s.set({ drawing: s.drawing.slice(0, -1) })
}

/** The lines a dragged room snapped to, across the plan. */
export function SnapGuides() {
  const guides = useStore((s) => s.guides)
  const base = useStore((s) => levelBase(s.project.rooms, s.level))
  if (!guides) return null
  const y = base + 3.2
  return (
    <>
      {guides.x !== undefined && <Line points={[[guides.x, y, -100], [guides.x, y, 100]]} color="#e8590c" lineWidth={1} dashed dashSize={0.1} gapSize={0.1} />}
      {guides.z !== undefined && <Line points={[[-100, y, guides.z], [100, y, guides.z]]} color="#e8590c" lineWidth={1} dashed dashSize={0.1} gapSize={0.1} />}
    </>
  )
}

const OPENING = {
  door: { width: 0.9, height: 2.1, sill: 0, hinge: 'left' as const },
  window: { width: 1.2, height: 1.2, sill: 0.9 },
}

/** Where a door or window clicked at p would go: centred on the click, kept 5 cm clear of the corners. */
function spotAt(p: Pt, kind: 'door' | 'window', tol: number) {
  const s = useStore.getState()
  const w = wallAt(s.project.rooms, s.level, p, tol)
  if (!w) return null
  const width = OPENING[kind].width
  if (w.len < width + 0.1) return { ...w, offset: -1, width }
  const offset = round(Math.min(w.len - width - 0.05, Math.max(0.05, w.t - width / 2)))
  return { ...w, offset, width }
}

/** The door and window tool on the plan: hover a wall to see where it goes, click to put it there. Through
 *  a wall two rooms share it opens both rooms (wallOpenings), so a corridor gets its doors in one click each. */
export function PlaceTool() {
  const kind = useStore((s) => s.placing)
  const camera = useThree((s) => s.camera)
  const base = useStore((s) => levelBase(s.project.rooms, s.level))
  const [hover, setHover] = useState<ReturnType<typeof spotAt>>(null)
  useEffect(() => { if (!kind) setHover(null) }, [kind])
  useEffect(() => {
    if (!kind) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') useStore.getState().set({ placing: null }) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [kind])
  if (!kind) return null
  const tol = () => 14 / (camera instanceof OrthographicCamera ? camera.zoom : 60)
  const y = base + 3.2
  const put = (p: Pt) => {
    const at = spotAt(p, kind, tol())
    if (!at) return
    if (at.offset < 0) return toast(`That wall is too short for a ${at.width * 100} cm ${kind}.`)
    const s = useStore.getState()
    const taken = s.project.rooms.flatMap((r) => r.id === at.room.id ? r.openings.filter((o) => o.wallIndex === at.wallIndex) : [])
    if (taken.some((o) => o.offset < at.offset + at.width && at.offset < o.offset + o.width)) return toast(`There is already a door or window there. Click another part of the wall.`)
    s.update((p) => { p.rooms.find((r) => r.id === at.room.id)?.openings.push({ id: uid(), wallIndex: at.wallIndex, kind, offset: at.offset, ...OPENING[kind] }) })
  }
  const ux = hover ? (hover.b.x - hover.a.x) / hover.len : 0, uz = hover ? (hover.b.z - hover.a.z) / hover.len : 0
  return (
    <group>
      <mesh position={[0, base + PLANE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(spotAt({ x: e.point.x, z: e.point.z }, kind, tol())); document.body.style.cursor = 'copy' }}
        onPointerOut={() => { setHover(null); document.body.style.cursor = '' }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta <= 4) put({ x: e.point.x, z: e.point.z }) }}>
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {hover && hover.offset >= 0 && (
        <Line points={[[hover.a.x + ux * hover.offset, y, hover.a.z + uz * hover.offset], [hover.a.x + ux * (hover.offset + hover.width), y, hover.a.z + uz * (hover.offset + hover.width)]]} color="#e8590c" lineWidth={7} />
      )}
    </group>
  )
}

const round = (v: number) => Math.round(v * 1000) / 1000
