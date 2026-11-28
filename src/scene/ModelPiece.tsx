import { useMemo } from 'react'
import { Box3, Color, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { useGLTF } from '@react-three/drei'
import type { Item } from '../model'

/** A real 3D model (public/models/<id>/<id>.gltf) standing in the piece's footprint: its feet on the floor, its middle
 *  at the piece's middle, stretched to the exact size you typed. White keeps the model's own colours; any other
 *  colour tints it. Loaded the first time it is used, so the planner still opens fast. */
export function ModelPiece({ model, size, color, turn = 0, frame }: { model: string; size: Item['size']; color: string; turn?: number; frame?: string }) {
  const kit = model.startsWith('kenney/')
  const { scene } = useGLTF(model.includes('/') ? `/models/${model}` : `/models/${model}/${model}.gltf`, false) // no Draco: its decoder lives on another site
  const obj = useMemo(() => {
    const inner = scene.clone(true)
    if (turn) { inner.rotation.y = (turn * Math.PI) / 2; inner.updateMatrixWorld(true) } // a model built facing sideways
    const pivot = new Group(); pivot.add(inner)
    const box = new Box3().setFromObject(pivot), dim = box.getSize(new Vector3()), mid = box.getCenter(new Vector3())
    pivot.position.set(-mid.x, -box.min.y, -mid.z)
    const tint = color.toLowerCase() === '#ffffff' ? null : new Color(color)
    // Kenney's simple models name their materials (carpet, wood, metal, plant): the chosen colour becomes the
    // fabric's, or the wood's on pieces with no fabric; the rest get real-world tones instead of toy colours
    let fabric = false
    if (kit) inner.traverse((o) => { if (o instanceof Mesh && /^carpet(?!White)/.test((o.material as MeshStandardMaterial).name)) fabric = true })
    inner.traverse((o) => {
      if (!(o instanceof Mesh)) return
      o.castShadow = true; o.receiveShadow = true
      if (!(o.material instanceof MeshStandardMaterial)) return
      if (kit) {
        const m = (o.material = o.material.clone()), n = m.name
        if (/^carpet(?!White)/.test(n)) { m.color.set(color); if (/Darker/.test(n)) m.color.multiplyScalar(0.82); m.roughness = 1 }
        else if (/^wood/.test(n)) { m.color.set(fabric ? frame ?? '#b48a62' : color); if (/Dark/.test(n)) m.color.multiplyScalar(0.8); m.roughness = 0.55 }
        else if (n === 'plant') m.color.set('#4d7a4a')
        else if (n === 'carpetWhite') m.color.set('#f4f1ea')
      } else if (tint) { o.material = o.material.clone(); o.material.color.copy(tint) }
    })
    const outer = new Group()
    outer.add(pivot)
    outer.scale.set(size.w / (dim.x || 1), size.h / (dim.y || 1), size.d / (dim.z || 1))
    return outer
  }, [scene, size.w, size.d, size.h, color, turn, frame])
  return <primitive object={obj} />
}
