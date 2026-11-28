import { memo, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { DrawTool, PlaceTool, SnapGuides } from './DrawTool'
import { Archie } from '../Archie'
import { Walk } from './Walk'
import { ACESFilmicToneMapping, MOUSE, Object3D, OrthographicCamera as OrthoCam, Vector3 } from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Grid, Lightformer, OrbitControls, OrthographicCamera, PerformanceMonitor, PerspectiveCamera } from '@react-three/drei'
import { toast } from '../ui/Dialog'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { bounds, eyePoint, levelBase, levelOf, levelsOf, Project, roomCenter } from '../model'
import { useStore, viewRoom } from '../store'
import { derive, mix, paletteById } from '../themes'
import { EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { RoomMesh } from './RoomMesh'
import { ItemMesh } from './ItemMesh'
import { LightMesh } from './LightMesh'

// an edit hands back the same object for everything it did not touch (keepUnchanged), so memo skips them
const Room = memo(RoomMesh), Item = memo(ItemMesh), Lamp = memo(LightMesh)

export function Scene() {
  const project = useStore((s) => s.project)
  const plan = useStore((s) => s.view.name === 'plan')
  const walk = useStore((s) => s.view.name === 'walk')
  const quality = useStore((s) => s.quality)
  const level = useStore((s) => s.level)
  // how high each floor sits; a stable array while the rooms do not change, so memoised meshes stay put
  const bases = useMemo(() => levelsOf(project.rooms).map((k) => levelBase(project.rooms, k)), [project.rooms])
  const theme = derive(paletteById(useStore((s) => s.palette)))
  // the space around the rooms: a cool mid grey with a touch of the palette, darker than any floor or wall
  // colour, so cream walls and wooden floors always stand out from it, on every combo
  const sky = mix('#aab1bd', theme.bg, 0.12)
  const gridLine = mix(sky, '#000000', 0.16)
  // the first frame compiles every shader and can take a few seconds: show the plan is on its way
  const [ready, setReady] = useState(false)
  return (
    <>
    <div className={'loading' + (ready ? ' done' : '')} aria-hidden={ready} role="status" style={{ background: sky }}>
      <Archie className="loading__archie" />
      <span>Archie is setting up your rooms…</span>
    </div>
    <Canvas
      shadows // standard soft-edged shadow maps: the "soft" (PCSS) kind samples every pixel dozens of times and was the main cause of lag
      frameloop={walk ? 'always' : 'demand'} // a walk animates every frame; the rest redraws only on change
      dpr={walk ? [1, 1.25] : [1, 1.5]} // past 1.5× the extra pixels cost far more than they show; walking redraws every frame
      gl={{ toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.95 }} // filmic: richer colour and soft highlights, like a photo
      // walking, every drag to look round ends in a "missed" click; it must not drop what you picked
      onPointerMissed={() => { if (!walk) useStore.getState().select(null) }}
      // development only: lets a test work out where a floor point is on screen
      onCreated={(state) => { if (import.meta.env.DEV) (window as any).__three = state }}
    >
      {plan
        ? <OrthographicCamera makeDefault near={0.1} far={200} position={[0, 40, 0]} zoom={60} />
        : <PerspectiveCamera key={walk ? 'cam-walk' : 'cam-3d'} makeDefault fov={walk ? 70 : 50} near={0.05} far={300} position={[-4, 6, 8]} />}
      <color attach="background" args={[sky]} />
      {/* light as a room gets it: a bright sky above, tall warm windows on two sides, a cool bounce on the others */}
      <Environment frames={1} resolution={256} environmentIntensity={0.85}>
        <Lightformer intensity={2.2} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[14, 14, 1]} color="#fff8ef" />
        <Lightformer form="rect" intensity={3} position={[-9, 3, 2]} rotation-y={Math.PI / 2} scale={[6, 3.5, 1]} color="#ffe4c4" />
        <Lightformer form="rect" intensity={2.2} position={[2, 3, 9]} rotation-y={Math.PI} scale={[8, 3, 1]} color="#fff0dc" />
        <Lightformer intensity={0.8} position={[9, 3, 0]} rotation-y={-Math.PI / 2} scale={[12, 4, 1]} color="#dfeaff" />
        <Lightformer intensity={0.5} position={[0, 3, -9]} scale={[12, 4, 1]} color="#e8eef5" />
      </Environment>
      <hemisphereLight args={['#fff6ea', '#b89a78', 0.55]} />
      <Sun project={project} shadows={!plan} />
      {/* Floors: the one being worked on and those below show; higher ones are hidden so you can see in.
          On the 2D plan the floors below are only faint outlines, to line up on. Walking, the whole house is there. */}
      {project.rooms.filter((r) => walk || levelOf(r) <= level).map((r) => (
        <Room key={r.id} room={r} base={bases[levelOf(r)] ?? 0} ghost={plan && levelOf(r) < level} active={walk || levelOf(r) === level} />
      ))}
      {project.items.filter((i) => walk || (plan ? levelOf(i) === level : levelOf(i) <= level)).map((i) => (
        <Item key={i.id} item={i} base={bases[levelOf(i)] ?? 0} active={walk ? levelOf(i) === level : levelOf(i) === level} />
      ))}
      {/* a point light's shadow draws the scene six times over (one per cube face): worth it in a room or two,
          far too slow across a whole house, where the sun and the soft shading carry the shadows */}
      {project.lights.filter((l) => walk || (plan ? levelOf(l) === level : levelOf(l) <= level)).map((l, i) => (
        <Lamp key={l.id} light={l} castShadow={i === 0 && project.rooms.length <= 2} base={bases[levelOf(l)] ?? 0} active={levelOf(l) === level} />
      ))}
      <ShadowsOnChange />

      {/* planning an upper floor, the ground's soft shadows would draw the furniture below as ghosts */}
      <Ground project={project} line={gridLine} shadows={!(plan && level > 0)} />
      {quality === 'high' && (
        <EffectComposer multisampling={4} enableNormalPass={false}>
          <N8AO aoRadius={0.75} distanceFalloff={0.9} intensity={2.8} quality={walk ? 'performance' : 'medium'} halfRes />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
      {plan && <DrawTool />}
      {plan && <PlaceTool />}
      {plan && <SnapGuides />}
      {walk && <Suspense fallback={null}><Walk /></Suspense>}
      {!walk && <OrbitControls
        key={plan ? 'controls-plan' : 'controls-3d'}
        makeDefault
        enableRotate={!plan}
        zoomSpeed={plan ? 2.4 : 1.2}
        enableDamping={false} // with on-demand rendering, glide resumes on later redraws and the camera drifts
        screenSpacePanning
        minDistance={0.3}
        maxDistance={120}
        minZoom={5}
        maxZoom={800}
        maxPolarAngle={Math.PI / 2 - 0.02}
        mouseButtons={{ LEFT: plan ? MOUSE.PAN : MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
      />}
      {/* a computer that can't keep up gets the faster look by itself, once, and is told how to undo it */}
      <PerformanceMonitor onDecline={slowDown} flipflops={1} />
      <CameraRig />
      <RedrawOnChange />
      {!ready && <FirstFrame onDone={() => setReady(true)} />}
    </Canvas>
    </>
  )
}

let slowed = false // once only: if you turn soft shadows back on, that is your call
function slowDown() {
  const s = useStore.getState()
  if (slowed || s.quality !== 'high') return
  slowed = true
  s.set({ quality: 'fast' })
  toast('Archly switched off soft shading to keep things smooth on this computer. The Soft shadows button turns it back on.')
}

/** Shadows do not move when the camera does: redraw the shadow maps only when the plan changes, the view
 *  switches, or something is moving (a drag, a walk), not on every frame of an orbit. */
function ShadowsOnChange() {
  const gl = useThree((s) => s.gl)
  const live = useStore((s) => s.dragging || s.view.name === 'walk')
  useEffect(() => {
    gl.shadowMap.autoUpdate = live
    gl.shadowMap.needsUpdate = true
    if (live) return
    return useStore.subscribe((s, prev) => { if (s.project !== prev.project || s.view !== prev.view || s.quality !== prev.quality) gl.shadowMap.needsUpdate = true })
  }, [gl, live])
  return null
}

/** Calls back once the scene has drawn a frame. */
function FirstFrame({ onDone }: { onDone: () => void }) {
  const done = useRef(false)
  useFrame(() => { if (!done.current) { done.current = true; requestAnimationFrame(onDone) } })
  return null
}

let shadowVersion = 0

function Ground({ project, line, shadows }: { project: Project; line: string; shadows: boolean }) {
  const b = bounds(project)
  // the soft floor shadow is drawn once per change to the furniture or rooms, and live only while
  // something is dragged: orbiting, walking and idling never pay for it frame after frame
  const dragging = useStore((s) => s.dragging)
  const version = useMemo(() => ++shadowVersion, [project.items, project.rooms])
  const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) + 4
  return (
    <>
      <Grid position={[0, -0.002, 0]} infiniteGrid cellSize={0.1} sectionSize={1} cellThickness={0.5} cellColor={line} sectionColor={mix(line, '#000000', 0.12)} fadeDistance={45} />
      {/* the effects composer turns the renderer's auto-clear off, so the floor shadow's render target would
          keep every past frame: anything moving (a walker, a dragged chair) left smudged footprints */}
      <AutoClear on />
      {/* hidden while something is dragged: redrawn every frame it smeared marks over rugs and floors, and
          cost a frame's worth of work on every move; it is drawn again where the piece lands */}
      {shadows && !dragging && <ContactShadows
        key={version}
        frames={1}
        position={[(b.minX + b.maxX) / 2, 0.003, (b.minZ + b.maxZ) / 2]}
        scale={span}
        resolution={512}
        far={1.2}
        blur={2}
        opacity={0.55}
      />}
      <AutoClear />
    </>
  )
}

let clearWas = true
/** `on`: turn auto-clear on for the frame callbacks after it, remembering how it was; else put it back. */
function AutoClear({ on }: { on?: boolean }) {
  useFrame(({ gl }) => { if (on) { clearWas = gl.autoClear; gl.autoClear = true } else gl.autoClear = clearWas })
  return null
}

/** `shadows` is off on the 2D plan, where the walls' sun shadows would streak across the floor. */
function Sun({ project, shadows }: { project: Project; shadows: boolean }) {
  const { azimuth, elevation, intensity } = project.sun
  const [target, setTarget] = useState<Object3D | null>(null)
  const b = bounds(project)
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2
  const r = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2 + 3
  const az = (azimuth * Math.PI) / 180, el = (elevation * Math.PI) / 180
  const pos: [number, number, number] = [cx + Math.cos(el) * Math.cos(az) * 20, Math.sin(el) * 20, cz + Math.cos(el) * Math.sin(az) * 20]
  return (
    <>
      <object3D ref={setTarget} position={[cx, 0, cz]} />
      {target && (
        <directionalLight
          target={target}
          position={pos}
          intensity={intensity}
          color="#fff2dc"
          castShadow={shadows}
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0005}
          shadow-normalBias={0.02}
          shadow-camera-left={-r}
          shadow-camera-right={r}
          shadow-camera-top={r}
          shadow-camera-bottom={-r}
          shadow-camera-near={1}
          shadow-camera-far={50}
        />
      )}
    </>
  )
}

/** The scene redraws only when asked; taking something away (the pen's lines when a room closes)
 *  does not ask, so any change to the plan or the tools asks for a fresh frame. */
function RedrawOnChange() {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => useStore.subscribe(() => invalidate()), [invalidate])
  return null
}

/** Moves the camera when a view button is pressed or an object is double-clicked. */
function CameraRig() {
  const view = useStore((s) => s.view)
  const focus = useStore((s) => s.focus)
  const { camera, invalidate, size } = useThree()
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null

  const lens = (fov: number) => {
    if ('fov' in camera && camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
  }
  // Moves glide (about half a second, easing out) instead of jumping, so you keep track of where you are. A camera
  // that has just been made (plan ↔ 3D swap cameras) is placed at once; touching the view stops a glide.
  const glide = useRef<{ from: Vector3[]; to: Vector3[]; zoom?: [number, number]; t0: number } | null>(null)
  const placedCam = useRef<object | null>(null)
  const place = (pos: number[], target: number[], zoomTo?: number) => {
    if (!controls) return
    const to = [new Vector3(pos[0], pos[1], pos[2]), new Vector3(target[0], target[1], target[2])]
    const fresh = placedCam.current !== camera || matchMedia('(prefers-reduced-motion: reduce)').matches
    placedCam.current = camera
    const ortho = camera instanceof OrthoCam
    if (fresh) {
      camera.position.copy(to[0]); controls.target.copy(to[1])
      if (ortho && zoomTo) { camera.zoom = zoomTo; camera.updateProjectionMatrix() }
      glide.current = null
      controls.update(); invalidate()
      return
    }
    glide.current = { from: [camera.position.clone(), controls.target.clone()], to, zoom: ortho && zoomTo ? [camera.zoom, zoomTo] : undefined, t0: performance.now() }
    invalidate()
  }
  useEffect(() => {
    if (!controls) return
    const stop = () => { glide.current = null }
    ;(controls as any).addEventListener('start', stop)
    return () => (controls as any).removeEventListener('start', stop)
  }, [controls])
  useFrame(() => {
    const g = glide.current
    if (!g || !controls) return
    const k = Math.min(1, (performance.now() - g.t0) / 520), e = 1 - (1 - k) ** 3
    camera.position.lerpVectors(g.from[0], g.to[0], e)
    controls.target.lerpVectors(g.from[1], g.to[1], e)
    if (g.zoom && camera instanceof OrthoCam) { camera.zoom = g.zoom[0] + (g.zoom[1] - g.zoom[0]) * e; camera.updateProjectionMatrix() }
    controls.update()
    if (k < 1) invalidate(); else glide.current = null
  })

  useEffect(() => {
    if (!controls) return
    const p = useStore.getState().project
    const b = bounds(p)
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ, 2)
    if (view.name === 'plan' && camera instanceof OrthoCam) {
      // fit the whole plan with a margin; zoom = screen pixels per meter
      place([cx, 40, cz + 0.001], [cx, 0, cz], 0.75 * Math.min(size.width / (b.maxX - b.minX + 1), size.height / (b.maxZ - b.minZ + 1)))
    } else if (view.name === 'eye' && p.rooms[0]) {
      // stand at a clear spot by a wall of the room you are working on, at eye height, looking at its middle
      const r = viewRoom(p) ?? p.rooms.find((x) => levelOf(x) === useStore.getState().level) ?? p.rooms[0]
      const e = eyePoint(r, p.items)
      const c = roomCenter(r), y = levelBase(p.rooms, levelOf(r))
      useStore.getState().set({ level: levelOf(r) }) // standing in a room is standing on its floor
      place([e.x, y + 1.6, e.z], [c.x, y + 1.1, c.z])
      lens(62) // about a phone camera's view, so a room reads as a room and not a wall
    } else if (view.name === 'corner') {
      const y = levelBase(p.rooms, useStore.getState().level) // look at the floor being worked on
      place([cx - span * 0.9, y + span * 1.0 + 1.5, cz + span * 1.2], [cx, y + 0.5, cz]); lens(50)
    }
  }, [view, controls, camera])

  // the + and − buttons: closer or further by a quarter, on the plan and in 3D
  const zoom = useStore((s) => s.zoom)
  useEffect(() => {
    if (!zoom || !controls) return
    const k = zoom.dir > 0 ? 1.3 : 1 / 1.3
    if (camera instanceof OrthoCam) { camera.zoom = Math.min(800, Math.max(5, camera.zoom * k)); camera.updateProjectionMatrix() }
    else camera.position.lerp(controls.target, 1 - 1 / k)
    controls.update()
    invalidate()
  }, [zoom])

  useEffect(() => {
    if (!focus || !controls) return
    const dx = focus.x - controls.target.x, dy = focus.y - controls.target.y, dz = focus.z - controls.target.z
    place([camera.position.x + dx, camera.position.y + dy, camera.position.z + dz], [focus.x, focus.y, focus.z])
  }, [focus])

  return null
}
