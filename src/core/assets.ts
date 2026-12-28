import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const base = import.meta.env.BASE_URL
const manager = new THREE.LoadingManager()
export const loading = { done: 0, total: 1, manager }
manager.onProgress = (_u, d, t) => { loading.done = d; loading.total = t }
const tl = new THREE.TextureLoader(manager)
const gl = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder)

function tex(file: string, color: boolean, flip = false) {
  const t = tl.load(`${base}tex/${file}`)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.flipY = flip
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  return t
}
export type Set2 = { map: THREE.Texture; nrm: THREE.Texture }
const pair = (n: string): Set2 => ({ map: tex(n + '.webp', true), nrm: tex(n + '_n.webp', false) })

export const T = {
  limestone: pair('limestone'), sand: pair('sand'), gravel: pair('gravel'), wood: pair('wood'), bark: pair('bark'),
  mud: pair('mud'), linen: pair('linen'), thatch: pair('thatch'), granite: pair('granite'),
  ripple: tex('ripple_n.webp', false), noise: tex('noise.png', false), skin: tex('skin.webp', true, true), skinF: tex('skin_f.webp', true, true), skinGltf: tex('skin.webp', true, false),
}
export type Model = Record<string, THREE.Object3D>
export async function model(file: string) {
  const g = await gl.loadAsync(`${base}models/${file}`)
  g.scene.updateMatrixWorld(true)
  g.scene.traverse(o => {
    const m = o as THREE.Mesh
    if (m.isMesh && m.geometry.attributes.color) { m.geometry.setAttribute('tint', m.geometry.attributes.color); m.geometry.deleteAttribute('color') }
  })
  return g.scene
}
export async function binary(name: string) {
  const [meta, buf] = await Promise.all([fetch(`${base}models/${name}.json`).then(r => r.json()), fetch(`${base}models/${name}.bin`).then(r => r.arrayBuffer())])
  return { meta, buf }
}
export const ready = () => new Promise<void>(r => { if (loading.done >= loading.total && loading.total > 1) r(); else manager.onLoad = () => r() })
