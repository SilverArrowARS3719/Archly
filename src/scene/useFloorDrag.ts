import { useRef } from 'react'
import { Plane, Vector3 } from 'three'
import { ThreeEvent, useThree } from '@react-three/fiber'
import { useStore } from '../store'

const FLOOR = new Plane(new Vector3(0, 1, 0), 0)
const hit = new Vector3()
const plane = (h: number) => { FLOOR.constant = -h; return FLOOR } // the level plane y = h

type Pt = { x: number; z: number }

/** True while a press on an object is held: walk mode's drag-to-look leaves that drag alone. */
export const pressing = { on: false }

/** Press on an object and slide it across the floor. A plain click (no movement) just selects.
 *  `move` also gets where the drag started (so callers can keep things in the room they began in) and
 *  whether Alt is held (no snapping). `canDrag` false leaves the press to the camera (orbit, pan). */
export function useFloorDrag(
  select: (e: ThreeEvent<PointerEvent>) => void,
  getPos: () => Pt,
  move: (x: number, z: number, from: Pt, free: boolean) => void,
  canDrag: () => boolean = () => true,
  onEnd?: () => void,
  height = 0, // slide on a level plane this high: a ceiling light is dragged along the ceiling
) {
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null
  const drag = useRef<{ dx: number; dz: number; moved: boolean; from: Pt } | null>(null)
  // the pointer can report several moves a frame; only the latest is applied, once per frame, so a heavy
  // move (a room and everything in it) never queues up behind the pointer
  const pending = useRef<{ x: number; z: number; from: Pt; free: boolean } | null>(null)
  const frame = useRef(0)
  const flush = () => { frame.current = 0; const p = pending.current; pending.current = null; if (p) move(p.x, p.z, p.from, p.free) }

  const end = (e: ThreeEvent<PointerEvent>) => {
    pressing.on = false
    if (!drag.current) return
    cancelAnimationFrame(frame.current)
    flush() // the last move lands where the pointer let go
    drag.current = null
    try { (e.target as any).releasePointerCapture?.(e.pointerId) } catch { /* was never captured */ }
    if (controls) controls.enabled = true
    useStore.getState().set({ dragging: false })
    document.body.style.cursor = 'grab'
    onEnd?.()
  }

  return {
    onPointerDown: (e: ThreeEvent<PointerEvent>) => {
      if (e.button !== 0 || !canDrag()) return
      e.stopPropagation()
      select(e)
      if (!e.ray.intersectPlane(plane(height), hit)) return
      const p = getPos()
      drag.current = { dx: p.x - hit.x, dz: p.z - hit.z, moved: false, from: { x: p.x, z: p.z } }
      pressing.on = true
      if (controls) controls.enabled = false
      // keep the drag when the pointer runs ahead of the object; a pointer the browser no longer
      // tracks (a pen lifted, a test's event) cannot be captured, and the drag goes on without it
      try { (e.target as any).setPointerCapture?.(e.pointerId) } catch { /* not capturable */ }
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      const d = drag.current
      if (!d) return
      e.stopPropagation()
      if (!e.ray.intersectPlane(plane(height), hit)) return
      if (!d.moved) {
        d.moved = true
        useStore.getState().commit() // one undo step for the whole drag
        useStore.getState().set({ dragging: true })
        document.body.style.cursor = 'grabbing'
      }
      pending.current = { x: Math.round((hit.x + d.dx) * 100) / 100, z: Math.round((hit.z + d.dz) * 100) / 100, from: d.from, free: e.nativeEvent.altKey } // 1 cm steps
      if (!frame.current) frame.current = requestAnimationFrame(flush)
    },
    onPointerUp: end,
    onPointerCancel: end,
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { if (!canDrag()) return; e.stopPropagation(); if (!drag.current) document.body.style.cursor = 'grab' },
    onPointerOut: () => { if (!drag.current) document.body.style.cursor = '' },
  }
}
