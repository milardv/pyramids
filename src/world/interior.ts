import * as THREE from 'three'
import { surface, G } from '../core/shade'
import { T } from '../core/assets'
import { fbm, clamp, lerp } from './noise'
import { single } from './props'

/** Intérieur de la Grande Pyramide, cotes de Petrie : x = est, y = hauteur au-dessus du socle, z = sud. */
const AX = 7.3, ASC = Math.tan(26.04 * Math.PI / 180), DESC = Math.tan(26.52 * Math.PI / 180), W = .525
export const yAsc = (z: number) => 4.4 + (z + 76.6) * ASC
export const yDesc = (z: number) => 17 - (z + 101.8) * DESC
export const KING = { x0: -2.24, x1: 8.23, z0: 9.02, z1: 14.25, y: 43.05, h: 5.84 }
export const QUEEN = { x0: 2.25, x1: 8, z0: -2.6, z1: 2.63, y: 21.15, h: 4.69 }
export const PIT = { x0: -5.7, x1: 8.3, z0: 1.2, z1: 9.5, y: -30, h: 3.5 }
const GAL = { z0: -41.3, z1: 2.2, y0: yAsc(-41.3) }

interface Room { name: string; x0: number; x1: number; z0: number; z1: number; y(x: number, z: number): number; h: number | ((x: number, z: number) => number) }
interface Tube { name: string; pts: [number, number, number][]; r: number; h: number }
const flat = (y: number) => () => y
const ROOMS: Room[] = [
  { name: 'Couloir ascendant', x0: AX - W, x1: AX + W, z0: -71.5, z1: GAL.z0 + .4, y: (_x, z) => yAsc(z), h: 1.34 },
  { name: 'Grande Galerie', x0: 6.3, x1: 8.3, z0: GAL.z0 - .1, z1: -39.9, y: flat(GAL.y0), h: 8.6 },
  { name: 'Grande Galerie', x0: 7.42, x1: 8.33, z0: -40.5, z1: -36, y: (_x, z) => lerp(GAL.y0, yAsc(-36.2), clamp((z + 40.4) / 4.2, 0, 1)), h: 8.4 },
  { name: 'Grande Galerie', x0: 6.55, x1: 8.12, z0: -36.4, z1: -.5, y: (_x, z) => yAsc(z), h: 8.6 },
  { name: 'La grande marche', x0: 6.3, x1: 8.3, z0: -1, z1: GAL.z1 + .3, y: (_x, z) => z < .55 ? lerp(yAsc(-.9), KING.y, clamp((z + .9) / 1.4, 0, 1)) : KING.y, h: 8 },
  { name: 'Passage de la reine', x0: 6.5, x1: AX + W, z0: -40.4, z1: -7.8, y: flat(GAL.y0), h: 1.17 },
  { name: 'Passage de la reine', x0: AX - W, x1: AX + W, z0: -8.2, z1: QUEEN.z0 + .5, y: flat(QUEEN.y), h: 1.68 },
  { name: 'Chambre de la reine', x0: QUEEN.x0, x1: QUEEN.x1, z0: QUEEN.z0, z1: QUEEN.z1, y: flat(QUEEN.y), h: 6 },
  { name: 'Antichambre', x0: AX - W, x1: AX + W, z0: 1.9, z1: 3.8, y: flat(KING.y), h: 1.12 },
  { name: 'Antichambre', x0: AX - .82, x1: AX + .82, z0: 3.5, z1: 6.46, y: flat(KING.y), h: 3.8 },
  { name: 'Antichambre', x0: AX - W, x1: AX + W, z0: 6.2, z1: KING.z0 + .5, y: flat(KING.y), h: 1.12 },
  { name: 'Chambre du roi', x0: KING.x0, x1: KING.x1, z0: KING.z0, z1: KING.z1, y: flat(KING.y), h: KING.h },
  { name: 'Couloir descendant', x0: AX - W, x1: AX + W, z0: -79, z1: -7.4, y: (_x, z) => Math.max(PIT.y, yDesc(z)), h: 1.32 },
  { name: 'Couloir descendant', x0: AX - W, x1: AX + W, z0: -7.9, z1: PIT.z0 + .5, y: flat(PIT.y), h: 1.0 },
  { name: 'Chambre souterraine', x0: PIT.x0, x1: PIT.x1, z0: PIT.z0, z1: PIT.z1, y: flat(PIT.y), h: PIT.h },
]
const TUBES: Tube[] = [
  { name: 'Tunnel d’al-Mamoun', pts: [[0, 6.6, -110.5], [0, 6.6, -96], [.3, 6.5, -86], [3.4, 6.8, -79.5], [6.9, 7.75, -71.6], [AX, yAsc(-70.4), -70.4]], r: 1.1, h: 2.35 },
  { name: 'Tunnel d’al-Mamoun', pts: [[3.4, 6.8, -79.5], [5.6, 6.0, -79], [AX, yDesc(-78), -78]], r: .8, h: 1.9 },
]
const IN_TUBE = `float seg(vec3 p, vec3 a, vec3 b, float r, float h){ vec2 ab=b.xz-a.xz; float t=clamp(dot(p.xz-a.xz,ab)/dot(ab,ab),0.,1.); float d=length(p.xz-a.xz-ab*t)/r, y=(p.y-mix(a.y,b.y,t)-h*.5)/(h*.5); return pow(d,4.)+pow(abs(y),4.); }
` + TUBES.map((t, k) => `float tube${k}(vec3 p){ float m=9.; ${t.pts.slice(1).map((b, i) => { const v = (q: number[]) => `vec3(${q.map(x => x.toFixed(3)).join(',')})`; return `m=min(m,seg(p,${v(t.pts[i])},${v(b)},${t.r.toFixed(2)},${t.h.toFixed(2)}));` }).join('')} return m; }
`).join('') + `bool inHall(vec3 p){ if(abs(p.x-7.3)>.50) return false; float d=17.-(p.z+101.8)*${DESC.toFixed(5)}, a=4.4+(p.z+76.6)*${ASC.toFixed(5)}; return (p.z>-80.8&&p.z<-40.&&p.y>d+.02&&p.y<d+1.30)||(p.z>-71.4&&p.z<-60.&&p.y>a+.02&&p.y<a+1.32); }
`
const SARCO = { x: -.86, z: 11.55, hx: .62, hz: 1.24 }

export class Interior {
  group = new THREE.Group(); tunnel!: THREE.Mesh; mesh!: THREE.Mesh; exit!: THREE.Mesh; lit = { value: -99 }; glow = { value: 0 }; notches: THREE.Vector3[] = []
  constructor() {
    const V: number[] = [], N: number[] = [], U: number[] = [], C: number[] = [], I: number[] = []
    type P = [number, number, number]
    /** a, b, c, d dans le sens direct vu de l'intérieur ; u le long de ab, v le long de ad. */
    const quad = (a: P, b: P, c: P, d: P, kind: number, both = false, sd = Math.random()) => {
      const e = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), f = new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]), n = e.clone().cross(f).normalize(), w = e.length(), h = f.length(), i = V.length / 3
      V.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { N.push(n.x, n.y, n.z); C.push(kind + (both ? 10 : 0), w, h, sd) } U.push(0, 0, w, 0, w, h, 0, h); I.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    /** Couloir le long de z, section rectangulaire. */
    const hall = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, h: number, kind: number, o: { floor?: boolean; ceil?: boolean } = {}) => {
      if (o.floor !== false) quad([x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y0, z0], kind); if (o.ceil !== false) quad([x1, y0 + h, z0], [x1, y1 + h, z1], [x0, y1 + h, z1], [x0, y0 + h, z0], kind)
      quad([x0, y1, z1], [x0, y0, z0], [x0, y0 + h, z0], [x0, y1 + h, z1], kind); quad([x1, y0, z0], [x1, y1, z1], [x1, y1 + h, z1], [x1, y0 + h, z0], kind)
    }
    /** Paroi en z constant, percée d'une porte. */
    const wallZ = (x0: number, x1: number, y0: number, y1: number, z: number, face: number, kind: number, door?: [number, number, number, number]) => {
      const q = (a: number, b: number, c: number, d: number) => { if (b - a < .01 || d - c < .01) return; face > 0 ? quad([a, c, z], [b, c, z], [b, d, z], [a, d, z], kind) : quad([b, c, z], [a, c, z], [a, d, z], [b, d, z], kind) }
      if (!door) return q(x0, x1, y0, y1); const [dx0, dx1, dy0, dy1] = door; q(x0, dx0, y0, y1); q(dx1, x1, y0, y1); q(dx0, dx1, dy1, y1); q(dx0, dx1, y0, dy0)
    }
    const boxAt = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, kind: number) => { quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], kind, true); quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], kind, true); quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], kind, true); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], kind, true); quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], kind, true); quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], kind, true) }

    // couloir ascendant et bouchons de granite
    hall(AX - W, AX + W, -72.6, GAL.z0, yAsc(-72.6), GAL.y0, 1.34, 0); boxAt(5.72, 8.2, 6.6, 8.35, -76.2, -74.8, 1); boxAt(6.22, 8.2, 6.9, 8.75, -74.55, -73.1, 1)
    // roche derrière la jonction des tunnels
    quad([8.35, 0, -84], [8.35, 0, -66], [8.35, 13, -66], [8.35, 13, -84], 2); wallZ(5, 8.6, 4, 13, -69.4, -1, 2, [AX - W, AX + W, yAsc(-69.4) - .1, yAsc(-69.4) + 1.3])
    // couloir descendant
    hall(AX - W, AX + W, -81, -7.7, yDesc(-81), PIT.y, 1.32, 0); wallZ(AX - W, AX + W, yDesc(-81) - .2, yDesc(-81) + 1.5, -80.9, 1, 2); hall(AX - W, AX + W, -7.8, PIT.z0, PIT.y, PIT.y, 1.0, 2)
    // Grande Galerie : encorbellement de sept rangs
    const prof: [number, number][] = [[W, .6], [1.03, .6], [1.03, 2.3]]; for (let i = 0; i < 7; i++) { const x = 1.03 - .075 * (i + 1), y = 2.3 + .87 * i; prof.push([x, y], [x, y + .87]) } prof.push([.48, 8.55])
    const z0 = GAL.z0, z1 = GAL.z1, dy = (z: number) => yAsc(z); const cut = -36.2, segs = 14
    for (const s of [-1, 1]) for (let k = 0; k < segs; k++) { const a = lerp(z0, z1, k / segs), b = lerp(z0, z1, (k + 1) / segs)
      for (let i = 0; i < prof.length - 1; i++) { const [xa, ya] = prof[i], [xb, yb] = prof[i + 1]; const p = (x: number, y: number, z: number): P => [AX + s * x, dy(z) + y, z]; s > 0 ? quad(p(xa, ya, a), p(xa, ya, b), p(xb, yb, b), p(xb, yb, a), 0) : quad(p(xa, ya, b), p(xa, ya, a), p(xb, yb, a), p(xb, yb, b), 0) } }
    quad([AX + .48, dy(z0) + 8.55, z0], [AX + .48, dy(z1) + 8.55, z1], [AX - .48, dy(z1) + 8.55, z1], [AX - .48, dy(z0) + 8.55, z0], 0)
    for (const s of [-1, 1]) { const q = (a: number, b: number) => s > 0 ? quad([AX + W, dy(a) - (a < cut ? dy(a) - GAL.y0 : 0), a], [AX + W, dy(b) - (b <= cut + .01 && a < cut ? dy(b) - GAL.y0 : 0), b], [AX + W, dy(b) + .6, b], [AX + W, dy(a) + .6, a], 0) : quad([AX - W, dy(b) - (b <= cut + .01 && a < cut ? dy(b) - GAL.y0 : 0), b], [AX - W, dy(a) - (a < cut ? dy(a) - GAL.y0 : 0), a], [AX - W, dy(a) + .6, a], [AX - W, dy(b) + .6, b], 0); q(z0, cut); q(cut, .5) }
    quad([AX - W, GAL.y0, z0], [AX - W, GAL.y0, cut], [AX + W, GAL.y0, cut], [AX + W, GAL.y0, z0], 0); quad([AX - W, dy(cut), cut], [AX - W, dy(.5), .5], [AX + W, dy(.5), .5], [AX + W, dy(cut), cut], 0)
    wallZ(AX - W, AX + W, GAL.y0, dy(cut), cut, -1, 0, [AX - W, AX + W, GAL.y0, GAL.y0 + 1.17])
    wallZ(AX - 1.03, AX + 1.03, GAL.y0 - .1, GAL.y0 + 8.9, z0, 1, 0, [AX - W, AX + W, GAL.y0, GAL.y0 + 1.34]); wallZ(AX - 1.03, AX + 1.03, KING.y - 2, KING.y + 9.6, z1, -1, 0, [AX - W, AX + W, KING.y, KING.y + 1.12])
    // passerelle de bois au départ de la galerie, grande marche
    boxAt(7.5, 8.3, GAL.y0 + .02, GAL.y0 + .09, z0 + .1, -40.35, 3); { const a = -40.4, b = -36.1, g = (z: number) => lerp(GAL.y0 + .06, yAsc(-36.1) + .05, (z - a) / (b - a)); quad([7.5, g(a), a], [7.5, g(b), b], [8.32, g(b), b], [8.32, g(a), a], 3); quad([7.5, g(b), b], [7.5, g(a), a], [7.5, g(a) - .1, a], [7.5, g(b) - .1, b], 3); for (let i = 0; i < 13; i++) { const z = lerp(a, b, (i + .5) / 13); boxAt(7.52, 8.3, g(z), g(z) + .035, z - .025, z + .025, 3) } }
    boxAt(AX - 1.03, AX + 1.03, KING.y - 1.6, KING.y, .5, z1 + .02, 0); for (let i = 0; i < 3; i++) { const y = lerp(yAsc(-.9), KING.y, (i + 1) / 4); boxAt(AX - W, AX + W, y - .5, y, -.85 + i * .42, .52, 3) }
    // encoches des banquettes, éclairées par Khep
    for (let i = 0; i < 26; i++) for (const s of [-1, 1]) { const z = lerp(-39.6, .1, i / 25), y = dy(z) + .612, x = AX + s * .79; const l = .26; quad([x - .1, y - l * ASC, z - l], [x - .1, y + l * ASC, z + l], [x + .1, y + l * ASC, z + l], [x + .1, y - l * ASC, z - l], 4, false, z); this.notches.push(new THREE.Vector3(x, y, z)) }

    // passage et chambre de la reine
    hall(AX - W, AX + W, cut, -8, GAL.y0, GAL.y0, 1.17, 0); wallZ(AX - W, AX + W, QUEEN.y, GAL.y0, -8, 1, 0); hall(AX - W, AX + W, -8, QUEEN.z0, QUEEN.y, QUEEN.y, 1.68, 0)
    { const q = QUEEN, m = (q.z0 + q.z1) / 2, yt = q.y + q.h, yr = q.y + 6.23; quad([q.x0, q.y, q.z0], [q.x0, q.y, q.z1], [q.x1, q.y, q.z1], [q.x1, q.y, q.z0], 2)
      wallZ(q.x0, q.x1, q.y, yt, q.z0, 1, 0, [AX - W, AX + W, q.y, q.y + 1.68]); wallZ(q.x0, q.x1, q.y, yt, q.z1, -1, 0)
      quad([q.x0, q.y, q.z1], [q.x0, q.y, q.z0], [q.x0, yt, q.z0], [q.x0, yt, q.z1], 0); quad([q.x0, yt, q.z1], [q.x0, yt, q.z0], [q.x0, yr, m], [q.x0, yr, m], 0)
      const nz = .55, nz1 = nz + 1.57; quad([q.x1, q.y, q.z0], [q.x1, q.y, nz], [q.x1, yt, nz], [q.x1, yt, q.z0], 0); quad([q.x1, q.y, nz1], [q.x1, q.y, q.z1], [q.x1, yt, q.z1], [q.x1, yt, nz1], 0); quad([q.x1, yt, q.z0], [q.x1, yt, q.z1], [q.x1, yr, m], [q.x1, yr, m], 0)
      for (let i = 0; i < 5; i++) { const g = i * .13, a = nz + g, b = nz1 - g, y0 = q.y + i * .938, y1 = y0 + .938, X = q.x1 + 1.04; quad([X, y0, a], [X, y0, b], [X, y1, b], [X, y1, a], 0); quad([q.x1, y0, a], [X, y0, a], [X, y1, a], [q.x1, y1, a], 0); quad([X, y0, b], [q.x1, y0, b], [q.x1, y1, b], [X, y1, b], 0); quad([q.x1, y1, a + .0], [X, y1, a], [X, y1, a + .13], [q.x1, y1, a + .13], 0); quad([X, y1, b], [q.x1, y1, b], [q.x1, y1, b - .13], [X, y1, b - .13], 0); if (i) { quad([q.x1, y0, nz], [q.x1, y0, a], [q.x1, y1, a], [q.x1, y1, nz], 0); quad([q.x1, y0, b], [q.x1, y0, nz1], [q.x1, y1, nz1], [q.x1, y1, b], 0) } } quad([q.x1, q.y, nz], [q.x1, q.y, nz1], [q.x1 + 1.04, q.y, nz1], [q.x1 + 1.04, q.y, nz], 0); quad([q.x1, yt, nz1], [q.x1, yt, nz], [q.x1 + 1.04, yt, nz], [q.x1 + 1.04, yt, nz1], 0)
      quad([q.x1, yt, q.z0], [q.x1, yr, m], [q.x0, yr, m], [q.x0, yt, q.z0], 0); quad([q.x0, yt, q.z1], [q.x0, yr, m], [q.x1, yr, m], [q.x1, yt, q.z1], 0) }

    // antichambre et herses, tout en granite
    hall(AX - W, AX + W, z1, 3.5, KING.y, KING.y, 1.12, 0); hall(AX - .82, AX + .82, 3.5, 6.46, KING.y, KING.y, 3.8, 1); hall(AX - W, AX + W, 6.46, KING.z0, KING.y, KING.y, 1.12, 1)
    wallZ(AX - .82, AX + .82, KING.y, KING.y + 3.8, 3.5, 1, 1, [AX - W, AX + W, KING.y, KING.y + 1.12]); wallZ(AX - .82, AX + .82, KING.y, KING.y + 3.8, 6.46, -1, 1, [AX - W, AX + W, KING.y, KING.y + 1.12]); boxAt(AX - .82, AX + .82, KING.y + 1.15, KING.y + 2.5, 4.0, 4.4, 1)
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = 4.62 + i * .5, x = AX + s * .75; boxAt(Math.min(x, x + s * .08), Math.max(x, x + s * .08), KING.y + .4, KING.y + 3.0, z, z + .12, 1) }
    // chambre du roi : 10,47 x 5,23 x 5,84 m, neuf dalles au plafond
    { const k = KING; quad([k.x0, k.y, k.z0], [k.x0, k.y, k.z1], [k.x1, k.y, k.z1], [k.x1, k.y, k.z0], 1); wallZ(k.x0, k.x1, k.y, k.y + k.h, k.z0, 1, 1, [AX - W, AX + W, k.y, k.y + 1.12]); wallZ(k.x0, k.x1, k.y, k.y + k.h, k.z1, -1, 1); quad([k.x0, k.y, k.z1], [k.x0, k.y, k.z0], [k.x0, k.y + k.h, k.z0], [k.x0, k.y + k.h, k.z1], 1); quad([k.x1, k.y, k.z0], [k.x1, k.y, k.z1], [k.x1, k.y + k.h, k.z1], [k.x1, k.y + k.h, k.z0], 1)
      let x = k.x0; for (let i = 0; i < 9; i++) { const w = (k.x1 - k.x0) / 9 * (i % 2 ? 1.06 : .952); const b = i === 8 ? k.x1 : x + w; quad([b - .008, k.y + k.h, k.z0], [b - .008, k.y + k.h, k.z1], [x + .008, k.y + k.h, k.z1], [x + .008, k.y + k.h, k.z0], 5); x = b } }
    // chambre souterraine inachevée
    const rough = (geo: () => void) => geo(); rough(() => { const p = PIT, nx = 26, nz = 16; const f = (i: number, j: number, top: boolean): P => { const x = lerp(p.x0 - .3, p.x1 + .3, i / nx), z = lerp(p.z0 - .3, p.z1 + .3, j / nz); const west = clamp((1 - x) / 5, 0, 1), pit = Math.max(0, 1 - Math.max(Math.abs(x - 4.2) / 1.15, Math.abs(z - 5.6) / 1.15)); return [x, top ? p.y + p.h + (fbm(x * .9, z * .9, 3) - .5) * .35 : p.y + (fbm(x * 1.1 + 9, z * 1.1, 3) - .5) * .18 + west * 1.5 * (fbm(x * .8, Math.floor(z * .9) * 3.1, 2)) * (z < 2.4 ? 0 : 1) - Math.min(1, pit * 6) * 3, z] }
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { quad(f(i, j, false), f(i, j + 1, false), f(i + 1, j + 1, false), f(i + 1, j, false), 2, false); quad(f(i + 1, j, true), f(i + 1, j + 1, true), f(i, j + 1, true), f(i, j, true), 2, false) }
      wallZ(p.x0, p.x1, p.y - .3, p.y + p.h + .3, p.z0, 1, 2, [AX - W, AX + W, p.y, p.y + 1]); wallZ(p.x0, p.x1, p.y - .3, p.y + p.h + .3, p.z1, -1, 2); quad([p.x0, p.y - .3, p.z1], [p.x0, p.y - .3, p.z0], [p.x0, p.y + p.h + .3, p.z0], [p.x0, p.y + p.h + .3, p.z1], 2); quad([p.x1, p.y - .3, p.z0], [p.x1, p.y - .3, p.z1], [p.x1, p.y + p.h + .3, p.z1], [p.x1, p.y + p.h + .3, p.z0], 2) })

    const geo = (v: number[], n: number[], u: number[], c: number[], i: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('tint', new THREE.Float32BufferAttribute(c, 4)); g.setIndex(i); return g }
    const mat = surface({ defines: { TINT: 1 }, side: THREE.DoubleSide, uniforms: { limM: { value: T.limestone.map }, limN: { value: T.limestone.nrm }, graM: { value: T.granite.map }, graN: { value: T.granite.nrm }, wooM: { value: T.wood.map }, uLit: this.lit, uGlow: this.glow }, fragHead: 'uniform sampler2D limM, limN, graM, graN, wooM; uniform float uLit, uGlow;' + IN_TUBE,
      frag: `
      int kd=int(mod(vTint.x+.5,10.)); bool both=vTint.x>9.5; vec2 q=vUv; float W0=vTint.y, H0=vTint.z, sd=vTint.w; float D=length(vP-cameraPosition); vec3 wp=vP;
      if(kd==0&&vP.z<-66.&&vP.x<7.3&&abs(N.x)>.5&&(tube0(vP)<.62||tube1(vP)<.62)) discard; vec2 tuv=abs(N.y)>.75?wp.xz:abs(N.x)>abs(N.z)?wp.zy:wp.xy; vec4 nz=texture2D(uNoise,tuv*.13), n2=texture2D(uNoise,tuv*.031+.3);
      float e=min(q.y,H0-q.y); if(both) e=min(e,min(q.x,W0-q.x)); float ao=mix(.38,1.,smoothstep(-.02,min(.55,H0*.42),e));
      if(kd==4){ float on=smoothstep(sd+.6,sd-.4,uLit); s.alb=vec3(.03); s.emi=vec3(3.4,1.75,.55)*on*(.75+.25*sin(uTime*7.+sd*9.))*(1.-.6*abs(q.y/H0*2.-1.)); }
      else if(kd==3){ vec3 t=texture2D(wooM,q.yx*.9).rgb; s.alb=t*vec3(.85,.72,.6); s.rough=.7; s.ao=ao; }
      else if(kd==2){ vec3 t=texture2D(limM,tuv*.5).rgb; vec4 b=texture2D(limN,tuv*.5), b2=texture2D(limN,tuv*.13); float l=dot(t,vec3(.3,.6,.1)); s.alb=mix(vec3(l),t,.45)*vec3(.92,.84,.72)*(.6+.7*nz.r)*(.7+.5*n2.g); s.N=bump(N,tuv,((b.xy*2.-1.)*1.3+(b2.xy*2.-1.)*1.2)); s.rough=.95; s.ao=both?ao:mix(.6,1.,nz.g)*(uInside>.5?1.:vTint.y); }
      else { bool gr=kd==1||kd==5; float rh=gr?1.168:(H0<2.?H0*1.001:1.05); float row=floor(q.y/rh+.001); float len=gr?2.6+1.8*hash1(row+sd*7.):1.5+.8*hash1(row+sd*5.); if(kd==5) len=99.; float ox=hash1(row*3.+sd*11.)*3.; float cx=floor((q.x+ox)/len); vec2 f=vec2(fract((q.x+ox)/len)*len,fract(q.y/rh)*rh); vec2 dd=min(f,vec2(len,rh)-f); float g=min(dd.x,dd.y); float bh=hash1(cx*3.1+row*17.+sd*41.);
        float jw=gr?.008:.011; float j=smoothstep(jw*.4,jw+D*.0016,g); vec2 bv=vec2(f.x<.03?-1.:len-f.x<.03?1.:0.,f.y<.03?-1.:rh-f.y<.03?1.:0.)*(1.-smoothstep(0.,.03,g))*.5;
        if(gr){ vec3 t=texture2D(graM,tuv*1.9+bh).rgb; vec4 b=texture2D(graN,tuv*1.9+bh); float gl=dot(t,vec3(.33)); s.alb=mix(vec3(gl),t,.42)*vec3(.74,.60,.56)*(.72+.5*bh)*(.62+.6*nz.r)*mix(.35,1.,j); s.N=bump(N,q,(b.xy*2.-1.)*.35+bv+(nz.gb-.5)*.10); s.rough=mix(.34,.62,nz.g); }
        else { vec3 t=texture2D(limM,tuv*.33+bh).rgb; vec4 b=texture2D(limN,tuv*.33+bh); float l=dot(t,vec3(.3,.6,.1)); s.alb=mix(vec3(l),t,.38)*vec3(1.08,.96,.80)*(.74+.36*bh)*(.62+.62*nz.r)*mix(.42,1.,j); float soot=smoothstep(.45,.8,n2.r); s.alb*=mix(1.,.62,soot); s.N=bump(N,q,(b.xy*2.-1.)*.62+bv); s.rough=mix(.55,.85,nz.g); }
        s.ao=ao; }` })
    this.mesh = new THREE.Mesh(geo(V, N, U, C, I), mat); this.mesh.frustumCulled = false; this.mesh.layers.enable(1); this.group.add(this.mesh)

    // tunnels taillés à la main
    const tv: number[] = [], tn: number[] = [], tu: number[] = [], tc: number[] = [], ti: number[] = []
    for (const t of TUBES) { const c = new THREE.CatmullRomCurve3(t.pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), L = c.getLength(), n = Math.ceil(L / .45), S = 20, base = tv.length / 3
      for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), d = c.getTangentAt(i / n), sx = new THREE.Vector3(-d.z, 0, d.x).normalize(); const end = t === TUBES[0] && i > n - 4 ? 1 - (i - n + 4) * .10 : 1
        for (let k = 0; k <= S; k++) { const a = (k % S) / S * Math.PI * 2 - Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a); const sq = 1 / Math.pow(Math.pow(Math.abs(ca), 4) + Math.pow(Math.abs(sa), 4), .25); const rr = (fbm(i * .32 + 4, (k % S) * .55 + 3, 3) - .5) * .42 + (fbm(i * .9, (k % S) * 1.3 + 9, 2) - .5) * .16; const lx = ca * sq * (t.r + rr) * end, ly = t.h / 2 + sa * sq * (t.h / 2 + (sa < -.5 ? rr * .25 : rr)) * (sa > 0 ? end : 1); tv.push(p.x + sx.x * lx, p.y + ly, p.z + sx.z * lx); tn.push(0, 0, 0); tu.push(i * .45, k * .4); tc.push(2, Math.exp(-Math.max(0, p.z + 109.5) / 4.5) * .75 + .02, 1, t === TUBES[1] ? 1 : 0) } }
      for (let i = 0; i < n; i++) for (let k = 0; k < S; k++) { const a = base + i * (S + 1) + k; ti.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2) } }
    const tg = geo(tv, tn, tu, tc, ti); tg.computeVertexNormals(); { const a = tg.attributes.normal as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) a.setXYZ(i, -a.getX(i), -a.getY(i), -a.getZ(i)) }
    this.tunnel = new THREE.Mesh(tg, surface({ defines: { TINT: 1 }, side: THREE.DoubleSide, uniforms: mat.uniforms, fragHead: 'uniform sampler2D limM, limN;' + IN_TUBE, frag: `if(vP.z>-90.){ if(vTint.w>.5?tube0(vP)<.60:tube1(vP)<.60) discard; if(inHall(vP)) discard; } N=normalize(vN); if(dot(N,cameraPosition-vP)<0.) N=-N; vec2 tuv=abs(N.y)>.6?vP.xz:abs(N.x)>abs(N.z)?vP.zy:vP.xy; vec4 nz=texture2D(uNoise,tuv*.13), n2=texture2D(uNoise,tuv*.031+.3); vec3 t=texture2D(limM,tuv*.45).rgb; vec4 b=texture2D(limN,tuv*.45), b2=texture2D(limN,tuv*.11); float l=dot(t,vec3(.3,.6,.1)); s.alb=mix(vec3(l),t,.45)*vec3(.96,.86,.72)*(.55+.7*nz.r)*(.7+.5*n2.g); s.N=bump(N,tuv,(b.xy*2.-1.)*1.3+(b2.xy*2.-1.)*1.3); s.rough=.95; s.ao=uInside>.5?mix(.55,1.,nz.g):vTint.y*mix(.5,1.,nz.g);` }))
    this.tunnel.frustumCulled = false; this.tunnel.layers.enable(1); this.group.add(this.tunnel)
    // la lumière du dehors, vue depuis le tunnel
    this.exit = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; void main(){ gl_FragColor=vec4(mix(vec3(5.,3.1,1.5),vec3(2.4,2.6,3.0),smoothstep(.3,.8,u.y))*1.6,1.); }' })); this.exit.position.set(0, 8, -110.4); this.group.add(this.exit)
    const sa = single('sarcophagus', { x: SARCO.x, y: KING.y, z: SARCO.z, yaw: Math.PI / 2 }); this.group.add(sa)
    this.sarcophagus = sa; this.inside(false)
  }
  sarcophagus: THREE.Group
  inside(on: boolean) { this.mesh.visible = on; this.exit.visible = on; this.sarcophagus.visible = on }
  /** Sol, plafond et nom du lieu ; nul hors des galeries. */
  at(x: number, y: number, z: number, r: number): { y: number; h: number; name: string } | null {
    let best: { y: number; h: number; name: string } | null = null, bd = 1.35
    for (const q of ROOMS) { if (x < q.x0 + r || x > q.x1 - r || z < q.z0 || z > q.z1) continue; const f = q.y(x, z), d = Math.abs(f - y); if (d < bd) { if (q.name === 'Chambre du roi' && Math.abs(x - SARCO.x) < SARCO.hx + r && Math.abs(z - SARCO.z) < SARCO.hz + r) continue; if (q.name === 'Chambre souterraine' && Math.max(Math.abs(x - 4.2), Math.abs(z - 5.6)) < 1.35) continue; if (q.name === 'Chambre souterraine' && x < .2) continue; bd = d; best = { y: f, h: typeof q.h === 'number' ? q.h : q.h(x, z), name: q.name } } }
    for (const t of TUBES) for (let i = 0; i < t.pts.length - 1; i++) { const a = t.pts[i], b = t.pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2]; const u = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz), 0, 1); const d = Math.hypot(x - a[0] - dx * u, z - a[2] - dz * u); if (d > t.r - r - .12) continue; const f = lerp(a[1], b[1], u) + .12, e = Math.abs(f - y); if (e < bd) { bd = e; best = { y: f, h: t.h - .2, name: t.name } } }
    return best
  }
  light(torch: THREE.Vector3, dir: THREE.Vector3) { G.uSpot.value.set(dir.x, dir.y, dir.z, .72); void torch }
}
