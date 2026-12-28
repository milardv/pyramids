import * as THREE from 'three'
import { model } from '../core/assets'
import { byName } from './materials'

export interface Place { x: number; y: number; z: number; yaw?: number; s?: number; rx?: number; rz?: number }
type Part = { geo: THREE.BufferGeometry; mat: string }
const parts = new Map<string, Part[]>()

export const loadProps = () => loadParts('props.glb')
export async function loadParts(file: string) {
  const root = await model(file)
  for (const o of root.children) {
    const list: Part[] = []
    o.traverse(c => { const m = c as THREE.Mesh; if (!m.isMesh) return
      const g = new THREE.BufferGeometry(); const src = m.geometry
      const f = (n: string, s: number) => { const a = src.attributes[n]; const out = new Float32Array(a.count * s); for (let i = 0; i < a.count; i++) for (let k = 0; k < s; k++) out[i * s + k] = k < a.itemSize ? a.getComponent(i, k) : 1; return new THREE.BufferAttribute(out, s) }
      g.setAttribute('position', f('position', 3)); g.setAttribute('normal', f('normal', 3)); g.setAttribute('uv', src.attributes.uv ? f('uv', 2) : new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2)); g.setAttribute('tint', src.attributes.tint ? f('tint', 4) : new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 4).fill(1), 4)); g.setIndex(src.index)
      g.applyMatrix4(m.matrixWorld); g.computeBoundingSphere(); list.push({ geo: g, mat: (m.material as THREE.Material).name }) })
    parts.set(o.name, list)
  }
}
export const propNames = () => [...parts.keys()]
export const partsOf = (n: string) => { const p = parts.get(n); if (!p) throw new Error('décor inconnu : ' + n); return p }
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3()
export function place(m: THREE.InstancedMesh, i: number, p: Place) { E.set(p.rx ?? 0, p.yaw ?? 0, p.rz ?? 0); m.setMatrixAt(i, M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E), S.setScalar(p.s ?? 1))) }

/** Répète un décor à plusieurs endroits, un seul envoi par matière. */
export function scatter(name: string, list: Place[], o: { shadow?: boolean; far?: number } = {}) {
  const g = new THREE.Group(); g.name = name; if (!list.length) return g
  for (const p of partsOf(name)) {
    const m = new THREE.InstancedMesh(p.geo, byName(p.mat), list.length); list.forEach((q, i) => place(m, i, q)); m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.boundingSphere!.radius += 2
    if (o.shadow !== false) m.layers.enable(1); m.renderOrder = 3; g.add(m)
  }
  return g
}
export function single(name: string, p: Place = { x: 0, y: 0, z: 0 }) {
  const g = new THREE.Group(); for (const q of partsOf(name)) { const m = new THREE.Mesh(q.geo, byName(q.mat)); m.layers.enable(1); m.renderOrder = 3; g.add(m) }
  g.position.set(p.x, p.y, p.z); g.rotation.set(p.rx ?? 0, p.yaw ?? 0, p.rz ?? 0); g.scale.setScalar(p.s ?? 1); return g
}
