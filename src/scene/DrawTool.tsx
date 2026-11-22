import { useEffect, useMemo, useRef, useState } from 'react'
import { OrthographicCamera } from 'three'
import { ThreeEvent, useThree } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import { levelBase, Pt, roomFromCorners, worldCorners } from '../model'
import { useStore } from '../store'
import { snapCorner } from '../draw'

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

  const tol = () => 12 / (camera instanceof OrthographicCamera ? camera.zoom : 60) // 12 screen pixels
  const snap = (raw: Pt, free: boolean) => snapCorner(raw, points ?? [], vertices, tol(), free)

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
      {preview && last && <Line points={[[last.x, y, last.z], [preview.x, y, preview.z]]} color={ACCENT} lineWidth={3} dashed dashSize={0.12} gapSize={0.08} />}
      {preview && points.length >= 2 && <Line points={[[preview.x, y, preview.z], [points[0].x, y, points[0].z]]} color={ACCENT} lineWidth={1} transparent opacity={0.35} />}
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

/** Finish the room drawn so far (three corners at least) and select it. */
export function drawClose() {
  const s = useStore.getState(), pts = s.drawing
  if (!pts || pts.length < 3) return
  const room = { ...roomFromCorners(pts, `Room ${s.project.rooms.length + 1}`), ...(s.level ? { level: s.level } : {}) }
  s.update((p) => { p.rooms.push(room) })
  s.set({ drawing: null })
  s.select({ kind: 'room', id: room.id })
}

/** Put down the next corner; landing on the first corner closes the room. */
export function drawPlace(p: Pt) {
  const s = useStore.getState(), pts = s.drawing ?? []
  const first = pts[0]
  if (first && pts.length >= 3 && Math.hypot(p.x - first.x, p.z - first.z) < 0.005) return drawClose()
  const last = pts[pts.length - 1]
  if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.01) return // a second click on the same spot
  s.set({ drawing: [...pts, p] })
}

/** The next wall at an exact length (cm) and direction (radians in plan space, 0 = right, π/2 = down). */
export function drawWall(cmLength: number, angle: number) {
  const pts = useStore.getState().drawing, last = pts?.[pts.length - 1]
  if (!last || !(cmLength > 0)) return
  drawPlace({ x: round(last.x + (Math.cos(angle) * cmLength) / 100), z: round(last.z + (Math.sin(angle) * cmLength) / 100) })
}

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

const round = (v: number) => Math.round(v * 1000) / 1000
