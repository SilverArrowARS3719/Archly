import { useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { NeutralToneMapping } from 'three'
import { Gait, Person } from './Person'

/** `app.html?people` (or `?people=walk`, `?people=run`): the man and the woman side by side, from the
 *  front, to look at the models on their own. */
export function PeoplePreview() {
  const mode = new URLSearchParams(location.search).get('people')
  const speed = mode === 'run' ? 3.4 : mode === 'walk' ? 1.4 : 0
  const gait = useRef<Gait>({ speed })
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#eceae5' }}>
      <Canvas shadows camera={{ position: [0, 1.25, 3.4], fov: 38 }} gl={{ toneMapping: NeutralToneMapping }} onCreated={({ camera }) => camera.lookAt(0, 0.95, 0)}>
        <color attach="background" args={['#eceae5']} />
        <Environment frames={1} resolution={128} environmentIntensity={0.8}>
          <Lightformer intensity={2.2} position={[0, 5, 2]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
          <Lightformer intensity={1.2} position={[-5, 2, 3]} rotation-y={Math.PI / 3} scale={[4, 4, 1]} color="#ffe9d0" />
        </Environment>
        <directionalLight position={[2.5, 5, 4]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
        <hemisphereLight args={['#ffffff', '#cbb89c', 0.5]} />
        <group position={[-0.45, 0, 0]}><Person kind="man" gait={gait} /></group>
        <group position={[0.45, 0, 0]}><Person kind="woman" gait={gait} /></group>
        <ContactShadows position={[0, 0.001, 0]} scale={5} blur={2.2} opacity={0.5} far={2} />
      </Canvas>
    </div>
  )
}
