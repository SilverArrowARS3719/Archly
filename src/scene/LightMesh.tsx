import { Light } from '../model'
import { useStore } from '../store'
import { useFloorDrag } from './useFloorDrag'

export function LightMesh({ light, castShadow, base = 0, active = true }: { light: Light; castShadow: boolean; base?: number; active?: boolean }) {
  const selected = useStore((s) => s.selected?.kind === 'light' && s.selected.id === light.id)
  const plan = useStore((s) => s.view.name === 'plan')
  const { x, y, z } = light.pos
  const live = useFloorDrag(
    () => useStore.getState().select({ kind: 'light', id: light.id }),
    () => light.pos,
    (nx, nz) => useStore.getState().update((p) => {
      const l = p.lights.find((l) => l.id === light.id)
      if (l) { l.pos.x = nx; l.pos.z = nz }
    }, false),
    undefined, undefined,
    plan ? 0 : base + y, // from below (walking, eye level) a ceiling light slides along the ceiling, not the floor
  )
  const drag = active ? live : {} // a light on another floor is scenery
  return (
    <group position={[x, base + y, z]}>
      <pointLight
        color={light.color}
        intensity={light.intensity}
        decay={2}
        castShadow={castShadow}
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.002}
        shadow-camera-near={0.05}
      />
      {/* on the 2D plan a light is a small ring, so it never hides the furniture under it */}
      {plan && (
        <group {...drag} onClick={(e) => e.stopPropagation()} position={[0, 3.1 - y, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.18, 24]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.07, 0.11, 28]} />
            <meshBasicMaterial color="#e9a23b" />
          </mesh>
        </group>
      )}
      {/* visible fixture: a flat disc for ceiling lights, a shade + pole for lamps */}
      <group {...drag} onClick={(e) => e.stopPropagation()} visible={!plan}>
        <mesh position={[0, light.kind === 'ceiling' ? 0.04 : 0, 0]}>
          {light.kind === 'ceiling' ? <cylinderGeometry args={[0.15, 0.15, 0.03, 24]} /> : <cylinderGeometry args={[0.1, 0.16, 0.2, 24]} />}
          <meshStandardMaterial color={light.color} emissive={light.color} emissiveIntensity={1.5} toneMapped={false} />
        </mesh>
        {light.kind === 'lamp' && (
          <mesh position={[0, -y / 2, 0]} castShadow>
            <cylinderGeometry args={[0.015, 0.015, y, 8]} />
            <meshStandardMaterial color="#555" metalness={0.8} roughness={0.3} />
          </mesh>
        )}
      </group>
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, light.kind === 'ceiling' ? 0.02 : -0.12, 0]} renderOrder={10}>
          <ringGeometry args={[0.2, 0.25, 32]} />
          <meshBasicMaterial color="#1a73e8" depthTest={false} transparent />
        </mesh>
      )}
    </group>
  )
}
