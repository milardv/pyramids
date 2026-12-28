/** Bruit de valeur déterministe et hachages. */
const P = new Float32Array(65536); { let s = 1234567; for (let i = 0; i < 65536; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; P[i] = s / 0x7fffffff } }
export function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
  const a = P[((yi & 255) << 8) | (xi & 255)], b = P[((yi & 255) << 8) | ((xi + 1) & 255)], c = P[(((yi + 1) & 255) << 8) | (xi & 255)], d = P[(((yi + 1) & 255) << 8) | ((xi + 1) & 255)]
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
export function fbm(x: number, y: number, o = 4) { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); t += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.01 + 9.7 } return s / t }
export const ridge = (x: number, y: number) => 1 - Math.abs(vnoise(x, y) * 2 - 1)
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
export function rng(seed: number) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 } }
