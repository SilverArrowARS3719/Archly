import { MutableRefObject, useMemo, useRef } from 'react'
import { DoubleSide, Group, LatheGeometry, MeshPhysicalMaterial, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { useFrame } from '@react-three/fiber'

// A man and a woman, modelled here in code (no downloaded files): rounded limbs on a jointed body,
// a shaped torso, a dress, hair and a face, with a walk, a run and an idle drawn every frame.
// Sizes in metres; both face +z, feet on y = 0.

export type PersonKind = 'man' | 'woman'
export type Gait = { speed: number } // metres a second along the floor; Walk.tsx writes it each frame

type Look = {
  height: number; shoulder: number; hip: number
  skin: string; hair: string; top: string; bottom: string; shoes: string; dress: boolean
}
const LOOKS: Record<PersonKind, Look> = {
  man: { height: 1.78, shoulder: 0.205, hip: 0.092, skin: '#d4a07c', hair: '#2a1c13', top: '#3d6a8c', bottom: '#2c323b', shoes: '#1c1c1e', dress: false },
  woman: { height: 1.66, shoulder: 0.172, hip: 0.1, skin: '#c58a68', hair: '#3b2417', top: '#b8574c', bottom: '#b8574c', shoes: '#5b3d2b', dress: true },
}

// one body plan, drawn at the man's 1.78 m and scaled for the woman
const HIP_Y = 0.93, THIGH = 0.44, SHIN = 0.42, UPPER = 0.29, FORE = 0.26

// Lathe profiles run from the bottom up (radius, height), so their faces point outward.
const lathe = (pts: [number, number][], seg = 48) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg)
/** A limb that tapers from `r0` at its joint to `r1` at its end, hanging down `len`, with round ends. */
const limb = (r0: number, r1: number, len: number) => {
  const pts: [number, number][] = []
  // the round end at the bottom, from its tip up to the shaft
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push([Math.sin(a) * r1, -len - Math.cos(a) * r1 * 0.9]) }
  for (let i = 1; i <= 8; i++) { const t = i / 8; pts.push([r1 + (r0 - r1) * t ** 0.8, -len + t * len]) }
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push([Math.cos(a) * r0, Math.sin(a) * r0 * 0.9]) }
  return lathe(pts.map(([r, y]) => [Math.max(r, 0.0005), y] as [number, number]), 28)
}

const GEO = {
  // a waist, a chest and rounded shoulders, from the hips up to the base of the neck
  torso: lathe([[0.001, -0.09], [0.12, -0.08], [0.13, -0.03], [0.132, 0.04], [0.122, 0.13], [0.128, 0.2], [0.152, 0.3], [0.165, 0.37], [0.162, 0.42], [0.138, 0.47], [0.09, 0.505], [0.05, 0.52], [0.001, 0.525]]),
  // the dress: open at the hem (no bottom), bodice, waist, then a skirt flaring to the knee
  dress: lathe([[0.25, -0.47], [0.24, -0.4], [0.205, -0.22], [0.172, -0.06], [0.15, 0.03], [0.122, 0.13], [0.13, 0.22], [0.155, 0.32], [0.16, 0.4], [0.14, 0.465], [0.09, 0.505], [0.05, 0.52], [0.001, 0.525]]),
  pelvis: new SphereGeometry(0.145, 32, 20),
  shoulder: new SphereGeometry(0.062, 24, 16),
  joint: new SphereGeometry(1, 20, 14),
  head: new SphereGeometry(0.105, 40, 30),
  jaw: new SphereGeometry(0.085, 32, 20),
  hairCap: new SphereGeometry(0.114, 40, 22, 0, Math.PI * 2, 0, Math.PI * 0.5),
  hairBack: new SphereGeometry(0.125, 36, 24),
  eye: new SphereGeometry(0.0125, 14, 10),
  nose: new SphereGeometry(0.016, 14, 10),
  ear: new SphereGeometry(0.021, 14, 10),
  hand: new SphereGeometry(0.046, 18, 14),
  neck: limb(0.05, 0.046, 0.1),
  upperArm: limb(0.057, 0.045, UPPER - 0.03),
  foreArm: limb(0.045, 0.034, FORE - 0.04),
  thigh: limb(0.088, 0.062, THIGH - 0.04),
  shin: limb(0.062, 0.042, SHIN - 0.05),
  shoe: new RoundedBoxGeometry(0.104, 0.075, 0.27, 4, 0.034),
  brow: new RoundedBoxGeometry(0.042, 0.009, 0.012, 2, 0.004),
  smile: new TorusGeometry(0.018, 0.0035, 8, 20, Math.PI), // half a ring, turned to curve up
}

const mats = new Map<string, MeshPhysicalMaterial>()
function mat(color: string, kind: 'skin' | 'cloth' | 'hair' | 'shoe' | 'eye') {
  const k = color + kind
  let m = mats.get(k)
  if (!m) {
    m = new MeshPhysicalMaterial({ color })
    if (kind === 'skin') { m.roughness = 0.55; m.sheen = 0.25; m.sheenColor.set('#ffd9c2'); m.sheenRoughness = 0.6 }
    if (kind === 'cloth') { m.roughness = 0.92; m.sheen = 0.6; m.sheenRoughness = 0.8; m.sheenColor.set('#ffffff'); m.side = DoubleSide } // the dress's inside shows at its hem
    if (kind === 'hair') { m.roughness = 0.5; m.sheen = 0.8; m.sheenColor.set('#8a6a50'); m.sheenRoughness = 0.35; m.side = DoubleSide } // its open edge is seen at the hairline
    if (kind === 'shoe') { m.roughness = 0.4; m.clearcoat = 0.4 }
    if (kind === 'eye') { m.roughness = 0.15; m.clearcoat = 1 }
    mats.set(k, m)
  }
  return m
}

type Joints = Record<'hips' | 'spine' | 'head' | 'shL' | 'shR' | 'elL' | 'elR' | 'hipL' | 'hipR' | 'knL' | 'knR' | 'anL' | 'anR' | 'dress', Group | null>

export function Person({ kind, gait }: { kind: PersonKind; gait: MutableRefObject<Gait> }) {
  const look = LOOKS[kind]
  const j = useRef<Joints>({} as Joints)
  const set = (k: keyof Joints) => (g: Group | null) => { j.current[k] = g }
  const anim = useRef({ phase: 0, amp: 0, run: 0, t: 0 })
  const M = useMemo(() => ({
    skin: mat(look.skin, 'skin'), hair: mat(look.hair, 'hair'), top: mat(look.top, 'cloth'),
    bottom: mat(look.bottom, 'cloth'), shoes: mat(look.shoes, 'shoe'), eye: mat('#1b1512', 'eye'),
  }), [kind])
  const s = look.height / 1.78

  useFrame((_, dtRaw) => {
    const J = j.current, a = anim.current
    const dt = Math.min(dtRaw, 0.05)
    const speed = gait.current.speed
    a.t += dt
    // ease into and out of walking and running, so starting and stopping never snap
    a.amp += (Math.min(speed / 1.3, 1) - a.amp) * Math.min(1, dt * 7)
    a.run += (Math.min(Math.max((speed - 1.6) / 1.6, 0), 1) - a.run) * Math.min(1, dt * 5)
    const stride = 0.72 + a.run * 0.55 // metres a step
    a.phase += dt * (Math.max(speed, 0.001) / stride) * Math.PI
    const p = a.phase, A = a.amp, R = a.run
    // a dress keeps the stride shorter, so the knees stay inside the skirt
    const legA = (0.42 + R * 0.35) * A * (look.dress ? 0.72 : 1), kneeA = (0.75 + R * 0.75) * A, armA = (0.38 + R * 0.45) * A
    const legs = [[J.hipL, J.knL, J.anL, 0], [J.hipR, J.knR, J.anR, Math.PI]] as const
    for (const [hip, knee, ankle, off] of legs) {
      if (!hip || !knee || !ankle) continue
      const ph = p + off
      const swing = Math.sin(ph) // + forward
      hip.rotation.x = -swing * legA - R * 0.15
      // the knee bends as the leg swings through, most in the middle of the swing
      const k = Math.max(0, Math.cos(ph)) ** 1.3 * kneeA + 0.06 * A
      knee.rotation.x = k
      ankle.rotation.x = -(hip.rotation.x + k) * 0.45
    }
    const arms = [[J.shL, J.elL, Math.PI, 1], [J.shR, J.elR, 0, -1]] as const
    for (const [sh, el, off, side] of arms) {
      if (!sh || !el) continue
      sh.rotation.x = Math.sin(p + off) * -armA - R * 0.2
      sh.rotation.z = side * (0.07 + 0.02 * Math.sin(a.t * 1.6)) * (1 - A * 0.5)
      el.rotation.x = -(0.2 + R * 1.1 + Math.max(0, Math.sin(p + off)) * 0.25 * A)
    }
    if (J.hips) {
      // the body dips a little as each foot takes the weight, and turns with the stride
      J.hips.position.y = HIP_Y - (1 - Math.cos(2 * p)) * 0.5 * (0.022 + R * 0.03) * A
      J.hips.rotation.y = Math.sin(p) * 0.07 * A
    }
    if (J.spine) {
      J.spine.rotation.y = -Math.sin(p) * 0.12 * A
      J.spine.rotation.x = 0.05 * A + R * 0.16
      J.spine.scale.y = 1 + Math.sin(a.t * 2.2) * 0.008 * (1 - A) // breathing at rest
    }
    if (J.head) {
      J.head.rotation.x = -R * 0.1
      J.head.rotation.y = Math.sin(a.t * 0.5) * 0.12 * (1 - A) // looks round a little when standing
    }
    if (J.dress) J.dress.rotation.y = Math.sin(p) * 0.05 * A
  })

  const shoulderX = look.shoulder / s // in the 1.78 m body plan
  const hipX = look.hip / s
  const mesh = (geo: any, m: MeshPhysicalMaterial, props: Record<string, unknown> = {}) => <mesh geometry={geo} material={m} castShadow {...props} />

  const sleeve = kind === 'man' ? M.top : M.skin // his shirt has sleeves; her dress has none
  const leg = look.dress ? M.skin : M.bottom
  return (
    <group scale={s}>
      <group ref={set('hips')} position={[0, HIP_Y, 0]}>
        {!look.dress && mesh(GEO.pelvis, M.bottom, { scale: [1.02, 0.6, 0.72], position: [0, 0.005, 0] })}
        {look.dress && <group ref={set('dress')} position={[0, 0.04, 0]}>{mesh(GEO.dress, M.top, { scale: [1, 1, 0.84] })}</group>}
        <group ref={set('spine')} position={[0, 0.04, 0]}>
          {mesh(GEO.torso, M.top, { scale: [look.dress ? 0.96 : 1.14, 1, 0.64] })}
          <group position={[0, 0.62, 0]}>{mesh(GEO.neck, M.skin)}</group>
          <group ref={set('head')} position={[0, 0.69, 0.008]}>
            {mesh(GEO.head, M.skin, { scale: [0.96, 1.1, 1.02] })}
            {mesh(GEO.jaw, M.skin, { position: [0, -0.032, 0.006], scale: [0.9, 0.8, 0.92] })}
            {mesh(GEO.ear, M.skin, { position: [-0.1, -0.005, -0.005], scale: [0.5, 1, 0.8] })}
            {mesh(GEO.ear, M.skin, { position: [0.1, -0.005, -0.005], scale: [0.5, 1, 0.8] })}
            {mesh(GEO.eye, M.eye, { position: [-0.036, 0.012, 0.094] })}
            {mesh(GEO.eye, M.eye, { position: [0.036, 0.012, 0.094] })}
            {/* level brows and a small smile: a friendly face, neither worried nor stern */}
            {mesh(GEO.brow, M.hair, { position: [-0.037, 0.043, 0.097], rotation: [0, 0, -0.03] })}
            {mesh(GEO.brow, M.hair, { position: [0.037, 0.043, 0.097], rotation: [0, 0, 0.03] })}
            {mesh(GEO.nose, M.skin, { position: [0, -0.012, 0.106], scale: [0.85, 1.25, 1] })}
            {mesh(GEO.smile, mat(kind === 'man' ? '#8a4f3d' : '#a3443e', 'skin'), { position: [0, -0.043, 0.093], rotation: [0.25, 0, Math.PI] })}
            {mesh(GEO.hairCap, M.hair, { position: [0, 0.022, -0.01], scale: [1.02, 1.08, 1.08], rotation: [-0.32, 0, 0] })}
            {kind === 'woman' && mesh(GEO.hairBack, M.hair, { position: [0, -0.03, -0.035], scale: [1.04, 1.12, 0.9] })}
            {kind === 'woman' && mesh(GEO.hairBack, M.hair, { position: [0, -0.15, -0.055], scale: [0.86, 0.62, 0.62] })}
          </group>
          {([[-1, 'shL', 'elL'], [1, 'shR', 'elR']] as const).map(([side, sh, el]) => (
            <group key={sh} ref={set(sh)} position={[side * shoulderX, 0.44, 0]}>
              {mesh(GEO.shoulder, sleeve, { scale: [1, 0.95, 0.95] })}
              {mesh(GEO.upperArm, sleeve)}
              <group ref={set(el)} position={[0, -UPPER, 0]}>
                {mesh(GEO.joint, M.skin, { scale: 0.044 })}
                {mesh(GEO.foreArm, M.skin)}
                {mesh(GEO.hand, M.skin, { position: [0, -FORE - 0.03, 0.006], scale: [0.78, 1.25, 0.58] })}
              </group>
            </group>
          ))}
        </group>
        {([[-1, 'hipL', 'knL', 'anL'], [1, 'hipR', 'knR', 'anR']] as const).map(([side, hip, kn, an]) => (
          <group key={hip} ref={set(hip)} position={[side * hipX, -0.02, 0]}>
            {!look.dress && mesh(GEO.thigh, leg)/* under a dress the thigh is never seen, and it would poke through mid-stride */}
            <group ref={set(kn)} position={[0, -THIGH, 0]}>
              {mesh(GEO.joint, leg, { scale: 0.062 })}
              {mesh(GEO.shin, leg)}
              <group ref={set(an)} position={[0, -SHIN, 0]}>
                {mesh(GEO.shoe, M.shoes, { position: [0, -0.012, 0.048] })}
              </group>
            </group>
          </group>
        ))}
      </group>
    </group>
  )
}
