import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

const base = import.meta.env.BASE_URL
const manager = new THREE.LoadingManager()
export const loading = { done: 0, total: 1, manager }
manager.onProgress = (_u, d, t) => { loading.done = d; loading.total = t }
/** Retente un téléchargement interrompu par une coupure du réseau. */
export async function insister<T>(f: () => Promise<T>, essais = 5): Promise<T> {
  for (let i = 1; ; i++) try { return await f() } catch (e) { if (i >= essais) throw e; await new Promise(r => setTimeout(r, 400 * 2 ** (i - 1))) }
}
export const lire = (url: string) => insister(async () => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.arrayBuffer() })
const tl = new THREE.TextureLoader(manager)
const gl = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder)

function tex(file: string, color: boolean, flip = false) {
  const url = `${base}tex/${file}`, t = tl.load(url, undefined, undefined, () => void insister(() => new THREE.ImageLoader().loadAsync(url)).then(i => { t.image = i; t.needsUpdate = true }).catch(() => console.warn('Texture absente', file)))
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.flipY = flip
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  return t
}
/** Demi-voûte photographiée : jamais réduite, donc sans niveaux de détail. */
function voute(file: string) { const t = tex(file, false); t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 1; return t }
export type Set2 = { map: THREE.Texture; nrm: THREE.Texture }
const pair = (n: string): Set2 => ({ map: tex(n + '.webp', true), nrm: tex(n + '_n.webp', false) })

export const T = {
  limestone: pair('limestone'), sand: pair('sand'), gravel: pair('gravel'), wood: pair('wood'), bark: pair('bark'),
  mud: pair('mud'), linen: pair('linen'), thatch: pair('thatch'), granite: pair('granite'),
  cielJour: voute('ciel_jour.webp'), cielSoir: voute('ciel_soir.webp'),
  ripple: tex('ripple_n.webp', false), noise: tex('noise.png', false), skin: tex('skin.webp', true, true), skinF: tex('skin_f.webp', true, true), skinGltf: tex('skin.webp', true, false),
}
T.noise.anisotropy = 1; T.ripple.anisotropy = 2
export type Model = Record<string, THREE.Object3D>
export async function model(file: string) {
  const g = await insister(() => gl.loadAsync(`${base}models/${file}`))
  g.scene.updateMatrixWorld(true)
  g.scene.traverse(o => {
    const m = o as THREE.Mesh
    if (m.isMesh && m.geometry.attributes.color) { m.geometry.setAttribute('tint', m.geometry.attributes.color); m.geometry.deleteAttribute('color') }
  })
  return g.scene
}
export async function binary(name: string) {
  const [meta, buf] = await Promise.all([lire(`${base}models/${name}.json`).then(b => JSON.parse(new TextDecoder().decode(b))), lire(`${base}models/${name}.bin`)])
  return { meta, buf }
}
export const ready = () => new Promise<void>(r => { if (loading.done >= loading.total && loading.total > 1) r(); else manager.onLoad = () => r() })
