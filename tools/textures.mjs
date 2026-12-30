// Télécharge les matières CC0 de Poly Haven et les range pour le jeu :
//   <nom>.webp   couleur + occlusion ambiante (alpha)
//   <nom>_n.webp normale XY (rouge, vert) + rugosité (bleu)
// Fabrique aussi les textures calculées : bruit, rides de sable, granite.
import { mkdir, writeFile, access } from 'node:fs/promises'
import sharp from 'sharp'

const RAW = new URL('../raw/tex/', import.meta.url).pathname
const OUT = new URL('../public/tex/', import.meta.url).pathname
await mkdir(RAW, { recursive: true })
await mkdir(OUT, { recursive: true })

const SETS = {
  limestone: ['sandstone_cracks', 1024],
  sand: ['dense_sand', 1024],
  gravel: ['stadium_limestone_gravel_floor', 1024],
  wood: ['wood_planks', 512],
  bark: ['palm_bark', 512],
  mud: ['clay_plaster', 512],
  linen: ['rough_linen', 512],
  thatch: ['thatch_roof_angled', 512],
}
const agent = { headers: { 'User-Agent': 'generic-client/1.0' } }
const exists = f => access(f).then(() => true, () => false)

async function grab(url, file) {
  if (await exists(file)) return
  const r = await fetch(url, agent)
  if (!r.ok) throw new Error(url + ' ' + r.status)
  await writeFile(file, Buffer.from(await r.arrayBuffer()))
}

await Promise.all(Object.entries(SETS).map(async ([name, [id, size]]) => {
  const files = await (await fetch('https://api.polyhaven.com/files/' + id, agent)).json()
  const pick = (...keys) => { for (const k of keys) if (files[k]?.['1k']?.jpg) return files[k]['1k'].jpg.url }
  const d = RAW + name + '_d.jpg', n = RAW + name + '_n.jpg', r = RAW + name + '_r.jpg', a = RAW + name + '_a.jpg'
  await grab(pick('Diffuse', 'diffuse', 'col', 'col_1', 'coll1'), d)
  await grab(pick('nor_gl'), n)
  await grab(pick('Rough', 'rough'), r)
  await grab(pick('AO', 'ao'), a)
  const ab = await sharp(a).resize(size, size).greyscale().normalise({ lower: 0, upper: 96 }).raw().toBuffer(), cb = await sharp(d).resize(size, size).removeAlpha().raw().toBuffer(), ca = Buffer.alloc(size * size * 4), na = ab.length / (size * size)
  for (let i = 0; i < size * size; i++) { cb.copy(ca, i * 4, i * 3, i * 3 + 3); ca[i * 4 + 3] = Math.max(48, ab[i * na]) }
  await sharp(ca, { raw: { width: size, height: size, channels: 4 } }).webp({ quality: 86, alphaQuality: 55 }).toFile(OUT + name + '.webp')
  const nb = await sharp(n).resize(size, size).removeAlpha().raw().toBuffer()
  const rb = await sharp(r).resize(size, size).greyscale().raw().toBuffer()
  for (let i = 0; i < size * size; i++) nb[i * 3 + 2] = rb[i * (rb.length / (size * size))]
  await sharp(nb, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 92, smartSubsample: true }).toFile(OUT + name + '_n.webp')
  console.log(name)
}))

// ---- bruit raccordable ----
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
function lattice(n) { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a }
const sm = t => t * t * t * (t * (t * 6 - 15) + 10)
function value(l, n, u, v) {
  const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y), fx = sm(x - x0), fy = sm(y - y0)
  const g = (i, j) => l[(((j % n) + n) % n) * n + (((i % n) + n) % n)]
  return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy
}
function fbm(first, oct) { const ls = []; for (let o = 0; o < oct; o++) ls.push([lattice(first << o), first << o])
  return (u, v) => { let s = 0, a = .5, t = 0; for (const [l, n] of ls) { s += a * value(l, n, u, v); t += a; a *= .5 } return s / t } }

{
  const N = 512, b = Buffer.alloc(N * N * 4)
  const f = [fbm(4, 6), fbm(8, 5), fbm(32, 3)], w = lattice(N)
  const st = f.map(() => [1, 0])
  const raw = f.map((g, k) => { const a = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = g(x / N, y / N); a[y * N + x] = v; st[k][0] = Math.min(st[k][0], v); st[k][1] = Math.max(st[k][1], v) } return a })
  for (let i = 0; i < N * N; i++) { for (let k = 0; k < 3; k++) b[i * 4 + k] = 255 * (raw[k][i] - st[k][0]) / (st[k][1] - st[k][0]); b[i * 4 + 3] = 255 * w[i] }
  await sharp(b, { raw: { width: N, height: N, channels: 4 } }).png().toFile(OUT + 'noise.png')
}
function normalFrom(h, N, k) {
  const b = Buffer.alloc(N * N * 3), at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y - 1) - at(x, y + 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 3
    b[i] = 127.5 + 127.5 * dx / l; b[i + 1] = 127.5 + 127.5 * dy / l; b[i + 2] = 255 * at(x, y)
  }
  return b
}
{ // rides du vent : crêtes asymétriques qui fourchent
  const N = 1024, h = new Float32Array(N * N), a = fbm(3, 3), c = fbm(5, 3), g = fbm(96, 2)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N
    const ph = v * 22 + (a(u, v) - .5) * 5.5 + (c(u, v) - .5) * 1.6
    let t = ph - Math.floor(ph); t = t < .72 ? t / .72 : (1 - t) / .28
    h[y * N + x] = (sm(t) * (.55 + .45 * c(v, u))) * .93 + g(u, v) * .07
  }
  await sharp(normalFrom(h, N, 9), { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 92, smartSubsample: true }).toFile(OUT + 'ripple_n.webp')
}
{ // granite rose d'Assouan
  const N = 512, col = Buffer.alloc(N * N * 3), hs = new Float32Array(N * N)
  const grain = (cells) => { const p = []; for (let i = 0; i < cells * cells; i++) p.push([rnd(), rnd(), rnd()]); return (u, v) => {
    const x = u * cells, y = v * cells, x0 = Math.floor(x), y0 = Math.floor(y); let best = 9, id = 0
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = p[((y0 + j + cells) % cells) * cells + ((x0 + i + cells) % cells)]; const d = (x0 + i + q[0] - x) ** 2 + (y0 + j + q[1] - y) ** 2; if (d < best) { best = d; id = q[2] } }
    return [id, best] } }
  const g1 = grain(46), g2 = grain(110), f = fbm(4, 4)
  const pal = [[150, 92, 78], [168, 112, 96], [134, 84, 74], [96, 78, 74], [188, 158, 146], [44, 40, 42]]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, [a, da] = g1(u, v), [b] = g2(u, v), m = f(u, v)
    let c = a < .34 ? pal[0] : a < .56 ? pal[1] : a < .72 ? pal[2] : a < .82 ? pal[3] : a < .9 ? pal[4] : pal[5]
    if (b > .86) c = pal[5]; else if (b < .07) c = pal[4]
    const k = .78 + .4 * m - .12 * da
    for (let i = 0; i < 3; i++) col[(y * N + x) * 3 + i] = Math.max(0, Math.min(255, c[i] * k))
    hs[y * N + x] = .5 + .3 * (m - .5) + (b - .5) * .12
  }
  await sharp(col, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 88 }).toFile(OUT + 'granite.webp')
  await sharp(normalFrom(hs, N, 3), { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 92 }).toFile(OUT + 'granite_n.webp')
}
console.log('ok')
