// Ciels HDRI CC0 de Poly Haven, préparés pour le jeu : <nom>.webp, demi-voûte (horizon en bas, zénith en haut).
// Chaque pixel garde l'écart au ciel clair, en diaphragmes : (log2(ciel / dégradé) + 2) / 5.
// Le jeu applique ces nuages photographiés à la lumière de l'heure, soleil placé au même azimut.
import { mkdir, writeFile, readFile, access } from 'node:fs/promises'
import sharp from 'sharp'

const RAW = new URL('../raw/ciels/', import.meta.url).pathname, OUT = new URL('../public/tex/', import.meta.url).pathname
await mkdir(RAW, { recursive: true })
const CIELS = { ciel_jour: 'rocky_ridge_puresky', ciel_soir: 'evening_road_01_puresky' }

function rgbe(b) { // lecture du format Radiance
  let p = 0; const line = () => { let s = ''; while (b[p] !== 10) s += String.fromCharCode(b[p++]); p++; return s }
  let l; while ((l = line()) !== '') if (!/^[\x20-\x7e]*$/.test(l)) throw new Error('entête illisible')
  const [, H, W] = /-Y (\d+) \+X (\d+)/.exec(line()).map(Number), out = new Float32Array(W * H * 3), row = new Uint8Array(W * 4)
  for (let y = 0; y < H; y++) { p += 4; for (let c = 0; c < 4; c++) { let x = 0; while (x < W) { let n = b[p++]; if (n > 128) { n -= 128; row.fill(b[p++], c * W + x, c * W + x + n) } else { row.set(b.subarray(p, p + n), c * W + x); p += n } x += n } }
    for (let x = 0; x < W; x++) { const e = 2 ** (row[3 * W + x] - 136), i = (y * W + x) * 3; for (let c = 0; c < 3; c++) out[i + c] = row[c * W + x] * e } }
  return { W, H, d: out }
}
await Promise.all(Object.entries(CIELS).map(async ([nom, id]) => {
  const f = RAW + id + '.hdr'
  if (!await access(f).then(() => 1, () => 0)) { const r = await fetch(`https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/${id}_4k.hdr`, { headers: { 'User-Agent': 'generic-client/1.0' } }); if (!r.ok) throw new Error(id + ' ' + r.status); await writeFile(f, Buffer.from(await r.arrayBuffer())) }
  const { W, H, d } = rgbe(await readFile(f)), h = H / 2
  // le soleil : pixel le plus lumineux de la demi-voûte
  let best = 0, sx = 0, sy = 0; for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 3, l = d[i] + d[i + 1] + d[i + 2]; if (l > best) { best = l; sx = x; sy = y } }
  const dir = (x, y) => { const a = (x / W) * 2 * Math.PI, e = (.5 - y / H) * Math.PI; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)] }, S = dir(sx, sy)
  // ciel clair : premier tiers des valeurs, rangées par hauteur et par distance au soleil
  const E = 18, A = 30, bins = Array.from({ length: E * A }, () => []), at = (x, y) => { const v = dir(x, y), c = Math.min(1, v[0] * S[0] + v[1] * S[1] + v[2] * S[2]); return [(1 - y / h) * (E - 1), Math.sqrt(Math.acos(c) / Math.PI) * (A - 1)] }
  for (let y = 2; y < h; y += 5) for (let x = 0; x < W; x += 5) { const [e, a] = at(x, y), i = (y * W + x) * 3; bins[Math.round(e) * A + Math.round(a)].push([d[i], d[i + 1], d[i + 2]]) }
  let B = bins.map(l => { if (l.length < 6) return null; l.sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2]); const s = l.slice(l.length * .22 | 0, Math.ceil(l.length * .42)); return [0, 1, 2].map(c => Math.log2(s.reduce((t, v) => t + v[c], 0) / s.length + 1e-6)) })
  for (let k = 0; k < 40 && B.some(v => !v); k++) B = B.map((v, i) => { if (v) return v; const e = i / A | 0, a = i % A, n = [[e, a - 1], [e, a + 1], [e - 1, a], [e + 1, a]].filter(([p, q]) => p >= 0 && p < E && q >= 0 && q < A).map(([p, q]) => B[p * A + q]).filter(Boolean); return n.length ? [0, 1, 2].map(c => n.reduce((t, q) => t + q[c], 0) / n.length) : null })
  for (let k = 0; k < 3; k++) B = B.map((_, i) => { const e = i / A | 0, a = i % A; let s = [0, 0, 0], w = 0; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const v = B[Math.min(E - 1, Math.max(0, e + p)) * A + Math.min(A - 1, Math.max(0, a + q))]; const k2 = (2 - Math.abs(p)) * (2 - Math.abs(q)); w += k2; for (let c = 0; c < 3; c++) s[c] += v[c] * k2 } return s.map(v => v / w) })
  const o = Buffer.alloc(W * h * 3), shift = sx - W / 2 // soleil ramené au milieu
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
    const X = ((x + shift) % W + W) % W, [e, a] = at(X, y), e0 = Math.min(E - 2, e | 0), a0 = Math.min(A - 2, a | 0), u = e - e0, v = a - a0, i = (y * W + X) * 3, j = (y * W + x) * 3
    const pr = Math.acos(Math.min(1, dir(X, y).reduce((t, v, c) => t + v * S[c], 0))) * 57.3, net = Math.min(1, Math.max(0, (pr - 2.5) / 5))
    for (let c = 0; c < 3; c++) { const g = (B[e0 * A + a0][c] * (1 - v) + B[e0 * A + a0 + 1][c] * v) * (1 - u) + (B[(e0 + 1) * A + a0][c] * (1 - v) + B[(e0 + 1) * A + a0 + 1][c] * v) * u; o[j + c] = Math.max(0, Math.min(255, 255 * ((Math.log2(d[i + c] + 1e-6) - g) * net + 2) / 5)) }
  }
  const r = await sharp(o, { raw: { width: W, height: h, channels: 3 } }).webp({ quality: 80, smartSubsample: true }).toFile(OUT + nom + '.webp'); console.log(nom, W + 'x' + h, r.size >> 10, 'Ko', 'soleil à', ((.5 - sy / H) * 180).toFixed(0) + '°')
}))
