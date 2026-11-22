import { useEffect, useMemo, useRef } from 'react'
import { Group, Vector3 } from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { eyePoint, levelBase, levelOf, levelsOf, roomArea, roomCenter } from '../model'
import { useStore, viewRoom } from '../store'
import { clearFraction, collide, furnitureBoxes, onStairs, wallSegments } from '../walk'
import { Gait, Person } from './Person'
import { pressing } from './useFloorDrag'

const RADIUS = 0.22, WALK = 1.4, RUN = 3.4 // m and m/s
const EYE = { man: 1.66, woman: 1.55 }

const keys = new Set<string>()

/** The touch pad's arrows press and release the same keys WASD does. */
export const walkKey = (k: 'w' | 'a' | 's' | 'd', down: boolean) => (down ? keys.add(k) : keys.delete(k))

/** Walk mode: WASD (or the arrows) to walk, Shift to run, drag to look round. */
export function Walk() {
  const walker = useStore((s) => s.walker)
  const project = useStore((s) => s.project)
  const { camera, gl } = useThree()
  const body = useRef<Group>(null)
  const gait = useRef<Gait>({ speed: 0 })

  // each floor's walls, furniture and height, so the walker bumps only into what is on its own floor
  const floors = useMemo(() => levelsOf(project.rooms), [project.rooms])
  const wallsBy = useMemo(() => floors.map((k) => wallSegments(project.rooms, k)), [project.rooms, floors])
  const boxesBy = useMemo(() => floors.map((k) => furnitureBoxes(project.items, k)), [project.items, floors])
  const bases = useMemo(() => floors.map((k) => levelBase(project.rooms, k)), [project.rooms, floors])

  // where the walker stands and looks; set once on entering walk mode
  // yaw/pitch: where the drag points; lookYaw/lookPitch: where the view is (easing after it); vx/vz: velocity;
  // lv: the floor it is on; y: how high its feet are (between floors while on the stairs)
  const state = useRef<{ x: number; z: number; yaw: number; pitch: number; lookYaw: number; lookPitch: number; face: number; vx: number; vz: number; lv: number; y: number } | null>(null)
  if (!state.current) {
    // start in the room you were working on, else the biggest on this floor (the living room, usually), by a wall
    const lv = useStore.getState().level
    const onThis = project.rooms.filter((r) => levelOf(r) === lv)
    const r = viewRoom(project) ?? [...(onThis.length ? onThis : project.rooms)].sort((a, b) => roomArea(b) - roomArea(a))[0]
    const start = r ? eyePoint(r, project.items) : { x: 0, z: 0 }
    const c = r ? roomCenter(r) : { x: 0, z: 1 }
    const yaw = Math.atan2(c.x - start.x, c.z - start.z)
    const k = r ? levelOf(r) : 0
    state.current = { x: start.x, z: start.z, yaw, pitch: -0.08, lookYaw: yaw, lookPitch: -0.08, face: yaw, vx: 0, vz: 0, lv: k, y: levelBase(project.rooms, k) }
    if (import.meta.env.DEV) (window as any).__walker = state.current // development only: lets a test steer the walk
  }

  // keys and drag-to-look
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { keys.add(k); e.preventDefault() }
    }
    const up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase())
    const blur = () => keys.clear()
    let dragging = false, lx = 0, ly = 0
    const el = gl.domElement
    const pd = (e: PointerEvent) => { dragging = true; lx = e.clientX; ly = e.clientY; try { el.setPointerCapture(e.pointerId) } catch { /* not capturable */ } }
    const pm = (e: PointerEvent) => {
      if (!dragging || !state.current || pressing.on) return // a piece of furniture is being moved
      state.current.yaw -= (e.clientX - lx) * 0.005
      state.current.pitch = Math.max(-1.1, Math.min(0.9, state.current.pitch - (e.clientY - ly) * 0.004))
      lx = e.clientX; ly = e.clientY
    }
    const pu = (e: PointerEvent) => { dragging = false; try { el.releasePointerCapture(e.pointerId) } catch { /* was not held */ } }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur)
    el.addEventListener('pointerdown', pd); el.addEventListener('pointermove', pm); el.addEventListener('pointerup', pu)
    el.style.cursor = 'grab'
    el.style.touchAction = 'none' // a finger drag looks round instead of scrolling the page
    return () => {
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur)
      el.removeEventListener('pointerdown', pd); el.removeEventListener('pointermove', pm); el.removeEventListener('pointerup', pu)
      el.style.cursor = ''
      keys.clear()
    }
  }, [gl])

  const look = useMemo(() => new Vector3(), [])
  useFrame((_, dtRaw) => {
    const s = state.current!
    const dt = Math.min(dtRaw, 0.05)
    const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0)
    const side = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0)
    const running = keys.has('shift')
    let moved = 0
    // the view eases toward where the drag points, so looking round glides instead of stepping
    s.lookYaw += (s.yaw - s.lookYaw) * Math.min(1, dt * 18)
    s.lookPitch += (s.pitch - s.lookPitch) * Math.min(1, dt * 18)
    // forward is where the camera looks, flattened onto the floor
    const fx = Math.sin(s.lookYaw), fz = Math.cos(s.lookYaw)
    let mx = fx * f - fz * side, mz = fz * f + fx * side
    const l = Math.hypot(mx, mz) || 1
    const speed = running ? RUN : WALK
    // the walker speeds up and slows down over a fraction of a second, never jumping to full speed
    s.vx += ((mx / l) * speed * (f || side ? 1 : 0) - s.vx) * Math.min(1, dt * 9)
    s.vz += ((mz / l) * speed * (f || side ? 1 : 0) - s.vz) * Math.min(1, dt * 9)
    const walls = wallsBy[s.lv] ?? [], boxes = boxesBy[s.lv] ?? []
    const was = { x: s.x, z: s.z }
    if (Math.hypot(s.vx, s.vz) > 0.01) {
      const next = collide({ x: s.x + s.vx * dt, z: s.z + s.vz * dt }, RADIUS, walls, boxes)
      moved = Math.hypot(next.x - s.x, next.z - s.z)
      s.x = next.x; s.z = next.z
      // the body turns toward where it walks, smoothly
      let d = Math.atan2(s.vx, s.vz) - s.face
      d = Math.atan2(Math.sin(d), Math.cos(d))
      s.face += d * Math.min(1, dt * 10)
    } else { s.vx = 0; s.vz = 0 }
    // the legs follow how fast the walker really moves: pressed against a wall, they slow and stop
    const actual = dt > 0 ? moved / dt : 0
    gait.current.speed += (actual - gait.current.speed) * Math.min(1, dt * 12)

    // Stairs: on a flight (this floor's going up, or the one below's coming up into this floor) the feet
    // follow the steps; past halfway you count as on the floor it leads to, whose walls then hold you.
    // You only step onto a flight where its step is about at your feet: walking into the tall end from below,
    // or into the stairwell from beside it upstairs, it stops you like a wall or a railing would.
    const stairY = (p: { x: number; z: number }) => {
      const st = onStairs(project.items, s.lv, p) ?? (s.lv > 0 ? onStairs(project.items, s.lv - 1, p) : null)
      if (!st) return null
      const from = levelOf(st.item), up = from + 1 < floors.length ? from + 1 : from
      return { y: (bases[from] ?? 0) + st.t * Math.min(st.item.size.h, (bases[up] ?? 0) - (bases[from] ?? 0) || st.item.size.h), lv: st.t > 0.5 ? up : from }
    }
    let st = stairY(s)
    if (st && Math.abs(st.y - s.y) > 0.45) { s.x = was.x; s.z = was.z; moved = 0; st = stairY(s) }
    let floorY = bases[s.lv] ?? 0
    if (st) {
      floorY = st.y
      if (st.lv !== s.lv) { s.lv = st.lv; useStore.getState().set({ level: st.lv }) }
    }
    s.y += (floorY - s.y) * Math.min(1, dt * 14)
    if (body.current) { body.current.position.set(s.x, s.y, s.z); body.current.rotation.y = s.face }

    const eye = s.y + EYE[walker.person]
    const dir = new Vector3(Math.sin(s.lookYaw) * Math.cos(s.lookPitch), Math.sin(s.lookPitch), Math.cos(s.lookYaw) * Math.cos(s.lookPitch))
    if (walker.camera === 'first') {
      camera.position.set(s.x, eye, s.z)
      camera.lookAt(look.set(s.x + dir.x, eye + dir.y, s.z + dir.z))
    } else {
      // behind and a little above the head, pulled in so a wall never comes between camera and walker;
      // pulled in close, it rises and looks down over the shoulder instead of sitting in the head
      // the wall lines run down the middle of each wall, so the camera stops 30 cm short of one: clear of its
      // inside face. Right up against a wall it rises over the walker's head instead of going through.
      const dist = 2.4
      const k = Math.max(0, clearFraction({ x: s.x, z: s.z }, { x: s.x - dir.x * dist, z: s.z - dir.z * dist }, walls) * dist - 0.3) / dist
      const lift = (1 - k) * 0.7
      // kept under the ceiling of the floor the walker counts as on, so climbing never lifts the camera through it
      camera.position.set(s.x - dir.x * dist * k, Math.min((bases[s.lv] ?? 0) + 2.55, eye + 0.35 + lift - dir.y * dist * k), s.z - dir.z * dist * k)
      camera.lookAt(look.set(s.x + dir.x * 0.6, eye - 0.25 - lift * 0.5, s.z + dir.z * 0.6))
    }
  })

  return (
    <group ref={body} visible={walker.camera === 'third'}>
      <Person key={walker.person} kind={walker.person} gait={gait} />
    </group>
  )
}
