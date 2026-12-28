// Compresse les GLB sortis de Blender (raw/models) vers public/models.
import { readdir } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
for (const f of await readdir('raw/models')) {
  if (!f.endsWith('.glb')) continue
  const d = await io.read('raw/models/' + f)
  await d.transform(prune({ keepLeaves: true, keepAttributes: true }), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeTexcoord: 14 }))
  await io.write('public/models/' + f, d); console.log(f)
}
