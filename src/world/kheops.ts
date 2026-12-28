import { fbm, clamp, lerp } from './noise'
import { K, TEINTE, type Mason, type P3, type Room, type Tube } from './masonry'
import type { Complex } from './interior'

/** Intérieur de la Grande Pyramide, cotes de Petrie : x = est, y = hauteur au-dessus du socle, z = sud. */
const AX = 7.3, W = .525
export const ASC = Math.tan(26.04 * Math.PI / 180), DESC = Math.tan(26.52 * Math.PI / 180)
export const yAsc = (z: number) => 4.4 + (z + 76.6) * ASC
export const yDesc = (z: number) => 17 - (z + 101.8) * DESC
export const KING = { x0: -2.24, x1: 8.23, z0: 9.02, z1: 14.25, y: 43.05, h: 5.84 }
export const QUEEN = { x0: 2.25, x1: 8, z0: -2.6, z1: 2.63, y: 21.15, h: 4.69 }
export const PIT = { x0: -5.7, x1: 8.3, z0: 1.2, z1: 9.5, y: -30, h: 3.5 }
export const SARCO = { x: -.86, z: 11.55, hx: .62, hz: 1.24 }
const GAL = { z0: -41.3, z1: 2.2, y0: yAsc(-41.3) }, CUT = -36.2
/** Passerelles latérales du bas de la galerie, posées sur les banquettes. */
const side = (z: number) => z < -40 ? lerp(GAL.y0, yAsc(-40) + .64, clamp((z + 40.95) / .95, 0, 1)) : z < -36.3 ? yAsc(z) + .64 : lerp(yAsc(-36.3) + .64, yAsc(-35.2) + .03, clamp((z + 36.3) / 1.1, 0, 1))

const flat = (y: number) => () => y
const rooms: Room[] = [
  { name: 'Couloir ascendant', x0: AX - W, x1: AX + W, z0: -71.5, z1: GAL.z0 + .4, y: (_x, z) => yAsc(z), h: 1.34 },
  { name: 'Grande Galerie', x0: 6.6, x1: 8, z0: GAL.z0 - .1, z1: -39.9, y: flat(GAL.y0), h: 8.6, wide: .3 },
  { name: 'Grande Galerie', x0: 7.3, x1: 8.32, z0: -40.95, z1: -39.9, y: (_x, z) => side(z), h: 8 }, { name: 'Grande Galerie', x0: 6.28, x1: 7.3, z0: -40.95, z1: -39.9, y: (_x, z) => side(z), h: 8 },
  { name: 'Grande Galerie', x0: 7.58, x1: 8.32, z0: -40, z1: -36, y: (_x, z) => side(z), h: 8 }, { name: 'Grande Galerie', x0: 6.28, x1: 7.02, z0: -40, z1: -36, y: (_x, z) => side(z), h: 8 },
  { name: 'Grande Galerie', x0: 6.4, x1: 8.2, z0: -36.3, z1: -35.2, y: (_x, z) => side(z), h: 8 },
  { name: 'Grande Galerie', x0: 6.72, x1: 7.88, z0: -35.4, z1: -.5, y: (_x, z) => yAsc(z), h: 8.6, wide: .4 },
  { name: 'La grande marche', x0: 6.3, x1: 8.3, z0: -1, z1: GAL.z1 + .3, y: (_x, z) => z < .55 ? lerp(yAsc(-.9), KING.y, clamp((z + .9) / 1.4, 0, 1)) : KING.y, h: 8 },
  { name: 'Passage de la reine', x0: 6.65, x1: AX + W, z0: -40.4, z1: -7.8, y: flat(GAL.y0), h: 1.17 },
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
export const TUBES: Tube[] = [
  { name: 'Tunnel d’al-Mamoun', pts: [[0, 6.6, -110.5], [0, 6.6, -96], [.3, 6.5, -86], [3.4, 6.8, -79.5], [6.9, 7.75, -71.6], [AX, yAsc(-70.4), -70.4]], r: 1.1, h: 2.35 },
  { name: 'Tunnel d’al-Mamoun', pts: [[3.4, 6.8, -79.5], [5.6, 6.0, -79], [AX, yDesc(-78), -78]], r: .8, h: 1.9 },
]

function build(m: Mason) {
  const { calcaire: L, granite: G, roche: R, trou, suie, solCalcaire: SOL, solGranite, planche, metal } = K
  // couloir ascendant : angles usés, planches à tasseaux, mains courantes
  m.worn(AX, W, -72.6, GAL.z0, yAsc(-72.6), GAL.y0, 1.34, L); m.quad([AX - W, yAsc(-72.6), -72.6], [AX - W, GAL.y0, GAL.z0], [AX + W, GAL.y0, GAL.z0], [AX + W, yAsc(-72.6), -72.6], SOL); m.ramp(AX - .34, AX + .34, -69.6, GAL.z0 + .1, yAsc)
  for (const s of [-1, 1]) { const x = AX + s * .43; m.bar([x, yAsc(-69.4) + .72, -69.4], [x, yAsc(GAL.z0) + .72, GAL.z0], .026, K.rampe, 8); for (let z = -69; z < GAL.z0; z += 2.3) { m.bar([AX + s * W, yAsc(z) + .66, z], [x, yAsc(z) + .66, z], .012, K.peint); m.bar([x, yAsc(z) + .66, z], [x, yAsc(z) + .72, z], .012, K.peint) } }
  for (const z of [-66, -57, -48]) m.neon([AX + .47, yAsc(z) + .16, z], [AX + .47, yAsc(z + 1.1) + .16, z + 1.1], 1.5, 8, TEINTE.froid, [.035, 0, 0])
  // bouchons de granite et roche derrière la jonction des tunnels
  m.box(5.72, 8.2, 6.6, 8.35, -76.2, -74.8, G); m.box(6.22, 8.2, 6.9, 8.75, -74.55, -73.1, G); m.quad([8.35, 0, -84], [8.35, 0, -66], [8.35, 13, -66], [8.35, 13, -84], R); m.wallZ(5, 8.6, 4, 13, -69.4, -1, R, [AX - W, AX + W, yAsc(-69.4) - .1, yAsc(-69.4) + 1.3])
  { const y = (z: number) => lerp(6.95, 7.75, clamp((z + 79.5) / 7.9, 0, 1)), x = (z: number) => lerp(2.75, 5.95, clamp((z + 79.5) / 7.9, 0, 1)); const A = -78.6, B = -72.4; m.bar([x(A), y(A) + .95, A], [x(B), y(B) + .95, B], .03, K.rampe, 8); for (let i = 0; i <= 4; i++) { const z = lerp(A, B, i / 4); m.bar([x(z), y(z), z], [x(z), y(z) + .95, z], .017, K.peint) } }
  // couloir descendant
  m.hall(AX - W, AX + W, -81, -7.7, yDesc(-81), PIT.y, 1.32, L, { floor: SOL }); m.wallZ(AX - W, AX + W, yDesc(-81) - .2, yDesc(-81) + 1.5, -80.9, 1, R); m.hall(AX - W, AX + W, -7.8, PIT.z0, PIT.y, PIT.y, 1.0, R); m.ramp(AX - .24, AX + .24, -77.6, -8.4, yDesc, .42)
  for (const s of [-1, 1]) { const x = AX + s * .45; m.bar([x, yDesc(-77) + .74, -77], [x, yDesc(-8.6) + .74, -8.6], .024, K.rampe, 6); for (let z = -76.5; z < -9; z += 3.4) m.bar([AX + s * W, yDesc(z) + .72, z], [x, yDesc(z) + .72, z], .012, K.peint) }
  for (const z of [-73, -60, -47, -34, -21, -10]) m.neon([AX - .48, yDesc(z) + .14, z], [AX - .48, yDesc(z + 1.1) + .14, z + 1.1], 1.4, 9, TEINTE.froid, [-.035, 0, 0])

  // Grande Galerie : banquettes et sept rangs en encorbellement
  const prof: [number, number][] = [[W, .6], [1.03, .6], [1.03, 2.3]]; for (let i = 0; i < 7; i++) { const x = 1.03 - .075 * (i + 1), y = 2.3 + .87 * i; prof.push([x, y], [x, y + .87]) } prof.push([.48, 8.55])
  const { z0, z1 } = GAL, dy = yAsc, segs = 14
  for (const s of [-1, 1]) for (let i = 0; i < prof.length - 1; i++) { const [xa, ya] = prof[i], [xb, yb] = prof[i + 1], sd = (i * .37 + (s > 0 ? .1 : .55)) % 1; for (let k = 0; k < segs; k++) { const a = lerp(z0, z1, k / segs), b = lerp(z0, z1, (k + 1) / segs), p = (x: number, y: number, z: number): P3 => [AX + s * x, dy(z) + y, z], kind = i === 0 ? SOL : L; s > 0 ? m.quad(p(xa, ya, a), p(xa, ya, b), p(xb, yb, b), p(xb, yb, a), kind, false, (sd + k * .13) % 1) : m.quad(p(xa, ya, b), p(xa, ya, a), p(xb, yb, a), p(xb, yb, b), kind, false, (sd + k * .13) % 1) } }
  m.quad([AX + .48, dy(z0) + 8.55, z0], [AX + .48, dy(z1) + 8.55, z1], [AX - .48, dy(z1) + 8.55, z1], [AX - .48, dy(z0) + 8.55, z0], suie)
  for (const s of [-1, 1]) { const q = (a: number, b: number) => { const ya = a < CUT ? GAL.y0 : dy(a), yb = b <= CUT + .01 && a < CUT ? GAL.y0 : dy(b); s > 0 ? m.quad([AX + W, ya, a], [AX + W, yb, b], [AX + W, dy(b) + .6, b], [AX + W, dy(a) + .6, a], SOL) : m.quad([AX - W, yb, b], [AX - W, ya, a], [AX - W, dy(a) + .6, a], [AX - W, dy(b) + .6, b], SOL) }; q(z0, CUT); q(CUT, .5) }
  m.quad([AX - W, GAL.y0, z0], [AX - W, GAL.y0, CUT], [AX + W, GAL.y0, CUT], [AX + W, GAL.y0, z0], SOL); m.quad([AX - W, dy(CUT), CUT], [AX - W, dy(.5), .5], [AX + W, dy(.5), .5], [AX + W, dy(CUT), CUT], SOL)
  m.wallZ(AX - W, AX + W, GAL.y0, dy(CUT), CUT, -1, L, [AX - W, AX + W, GAL.y0, GAL.y0 + 1.17])
  m.wallZ(AX - 1.03, AX + 1.03, GAL.y0 - .1, GAL.y0 + 8.9, z0, 1, L, [AX - W, AX + W, GAL.y0, GAL.y0 + 1.34]); m.wallZ(AX - 1.03, AX + 1.03, KING.y - 2, KING.y + 9.6, z1, -1, suie, [AX - W, AX + W, KING.y, KING.y + 1.12])
  // passerelle centrale, rampes doubles du bas, mains courantes sur montants blancs
  m.ramp(AX - .46, AX + .46, -35.3, -.9, yAsc, .36); m.ramp(AX - .92, AX + .92, -36.3, -35.2, side, .36)
  for (const s of [-1, 1]) {
    const a = AX + s * .27, b = AX + s * 1.01; m.ramp(Math.min(a, b), Math.max(a, b), -40, -36.3, side, .36); for (let i = 0; i < 5; i++) { const z = -40.95 + i * .19, y = side(z + .19); m.box(Math.min(a, b), Math.max(a, b), y - .05, y, z, z + .24, planche) } m.box(Math.min(a, a + s * .05), Math.max(a, a + s * .05), GAL.y0, side(-40), -40.06, -39.98, planche)
    m.rail(AX + s * .3, -40.1, -36.3, side, .86, 1.25); m.rail(AX + s * .56, -35.1, -1.0, yAsc, 1.02, 1.75, z => [AX + s * .60, yAsc(z) + .6, z]); m.bar([AX + s * .3, side(-36.3) + .86, -36.3], [AX + s * .56, yAsc(-35.1) + 1.02, -35.1], .034, K.rampe, 8)
  }
  // projecteurs posés sur les banquettes
  for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1, z = lerp(-37.5, -1.6, i / 8); m.flood([AX + s * .86, yAsc(z) + .6, z], 4.6, 12, s * .5, true, i % 3 === 1 ? [1, .86, .66] : TEINTE.blanc) }
  // grande marche usée
  m.box(AX - 1.03, AX + 1.03, KING.y - 1.6, KING.y, .5, z1 + .02, SOL); for (let i = 0; i < 3; i++) { const y = lerp(yAsc(-.9), KING.y, (i + 1) / 4); m.box(AX - W, AX + W, y - .5, y, -.85 + i * .42, .52, SOL) }
  for (const s of [-1, 1]) { const x = AX + s * .56; m.bar([x, yAsc(-1) + 1.02, -1], [x, KING.y + .95, .75], .034, K.rampe, 8); m.bar([x, KING.y, .7], [x, KING.y + .95, .7], .02, K.peint) } for (let i = 0; i < 7; i++) m.rock([AX - .62 + i * .21, KING.y + 1.22 + .16 * Math.sin(i * 1.9), z1 + .02], .17, suie)
  // encoches des banquettes
  for (let i = 0; i < 26; i++) for (const s of [-1, 1]) { const z = lerp(-39.2, .1, i / 25), y = dy(z) + .616, x = AX + s * .90, l = .24; m.quad([x - .08, y - l * ASC, z - l], [x - .08, y + l * ASC, z + l], [x + .08, y + l * ASC, z + l], [x + .08, y - l * ASC, z - l], trou) }

  // passage et chambre de la reine
  m.hall(AX - W, AX + W, CUT, -8, GAL.y0, GAL.y0, 1.17, L, { floor: SOL }); m.wallZ(AX - W, AX + W, QUEEN.y, GAL.y0, -8, 1, L); m.hall(AX - W, AX + W, -8, QUEEN.z0, QUEEN.y, QUEEN.y, 1.68, L, { floor: SOL }); for (const z of [-31, -20, -11]) m.neon([AX - .48, GAL.y0 + .13, z], [AX - .48, GAL.y0 + .13, z + 1.1], 1.3, 8, TEINTE.froid, [-.035, 0, 0])
  { const q = QUEEN, c = (q.z0 + q.z1) / 2, yt = q.y + q.h, yr = q.y + 6.23, inn: P3 = [(q.x0 + q.x1) / 2, q.y + 2, c]; m.quad([q.x0, q.y, q.z0], [q.x0, q.y, q.z1], [q.x1, q.y, q.z1], [q.x1, q.y, q.z0], R)
    m.wallZ(q.x0, q.x1, q.y, yt, q.z0, 1, L, [AX - W, AX + W, q.y, q.y + 1.68]); m.wallZ(q.x0, q.x1, q.y, yt, q.z1, -1, L); m.wallX(q.z0, q.z1, q.y, yt, q.x0, 1, L); m.quad([q.x0, yt, q.z1], [q.x0, yt, q.z0], [q.x0, yr, c], [q.x0, yr, c], L)
    const n0 = .55, n1 = n0 + 1.57, X = q.x1 + 1.04; m.wallX(q.z0, n0, q.y, yt, q.x1, -1, L); m.wallX(n1, q.z1, q.y, yt, q.x1, -1, L); m.quad([q.x1, yt, q.z0], [q.x1, yt, q.z1], [q.x1, yr, c], [q.x1, yr, c], L)
    for (let i = 0; i < 5; i++) { const g = i * .13, a = n0 + g, b = n1 - g, y0 = q.y + i * .938, y1 = y0 + .938, k = i ? suie : L; if (i) m.wallX(a, b, y0, y1, X, -1, k); else { m.wallX(a, a + .3, y0, y1, X, -1, k); m.wallX(b - .3, b, y0, y1, X, -1, k) } m.face([q.x1, y0, a], [X, y0, a], [X, y1, a], [q.x1, y1, a], k, inn); m.face([X, y0, b], [q.x1, y0, b], [q.x1, y1, b], [X, y1, b], k, inn); m.face([q.x1, y1, a], [X, y1, a], [X, y1, a + .13], [q.x1, y1, a + .13], k, inn); m.face([X, y1, b], [q.x1, y1, b], [q.x1, y1, b - .13], [X, y1, b - .13], k, inn); if (i) { m.wallX(n0, a, y0, y1, q.x1, -1, suie); m.wallX(b, n1, y0, y1, q.x1, -1, suie) } }
    // galerie des chercheurs de trésor, au fond de la niche, fermée d'une grille
    { const a = n0 + .3, b = n1 - .3; m.face([X, q.y, a], [X + 1.6, q.y, a], [X + 1.6, q.y + .938, a], [X, q.y + .938, a], R, [X, q.y + .4, c]); m.face([X, q.y, b], [X + 1.6, q.y, b], [X + 1.6, q.y + .938, b], [X, q.y + .938, b], R, [X, q.y + .4, 1.3]); m.wallX(a, b, q.y, q.y + .938, X + 1.6, -1, trou); m.face([X, q.y, a], [X, q.y, b], [X + 1.6, q.y, b], [X + 1.6, q.y, a], R, [X, q.y + .4, 1.3]); for (let i = 0; i <= 8; i++) { const z = lerp(a + .03, b - .03, i / 8); m.bar([X + .02, q.y, z], [X + .02, q.y + .92, z], .010, metal) } for (const y of [.06, .5, .9]) m.bar([X + .02, q.y + y, a], [X + .02, q.y + y, b], .012, metal) }
    m.quad([q.x1, q.y, n0], [q.x1, q.y, n1], [X, q.y, n1], [X, q.y, n0], R); m.quad([q.x1, yt, n1], [q.x1, yt, n0], [X, yt, n0], [X, yt, n1], suie); m.quad([q.x1, yt, q.z0], [q.x1, yr, c], [q.x0, yr, c], [q.x0, yt, q.z0], L); m.quad([q.x0, yt, q.z1], [q.x0, yr, c], [q.x1, yr, c], [q.x1, yt, q.z1], L)
    m.flood([q.x0 + .5, q.y, q.z1 - .45], 5.4, 9, -.7); m.neon([4.4, q.y + 1.9, q.z1 - .07], [5.6, q.y + 1.9, q.z1 - .07], 2.6, 8, TEINTE.froid, [0, 0, .035]); m.quad([5.32, q.y + 1.45, q.z0 + .02], [5.52, q.y + 1.45, q.z0 + .02], [5.52, q.y + 1.67, q.z0 + .02], [5.32, q.y + 1.67, q.z0 + .02], trou) }

  // antichambre et herses de granite
  m.hall(AX - W, AX + W, z1, 3.5, KING.y, KING.y, 1.12, L, { floor: solGranite }); m.hall(AX - .82, AX + .82, 3.5, 6.46, KING.y, KING.y, 3.8, G, { floor: solGranite }); m.hall(AX - W, AX + W, 6.46, KING.z0, KING.y, KING.y, 1.12, G, { floor: solGranite })
  m.wallZ(AX - .82, AX + .82, KING.y, KING.y + 3.8, 3.5, 1, G, [AX - W, AX + W, KING.y, KING.y + 1.12]); m.wallZ(AX - .82, AX + .82, KING.y, KING.y + 3.8, 6.46, -1, G, [AX - W, AX + W, KING.y, KING.y + 1.12]); m.box(AX - .82, AX + .82, KING.y + 1.15, KING.y + 2.5, 4.0, 4.4, G)
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = 4.62 + i * .5, x = AX + s * .72; m.box(Math.min(x, x + s * .11), Math.max(x, x + s * .11), KING.y + .1, KING.y + 3.0, z, z + .13, G) } for (const x of [-.36, -.12, .12, .36]) m.bar([AX + x, KING.y + 1.14, 6.43], [AX + x, KING.y + 3.7, 6.43], .035, trou, 6)
  m.neon([AX - .3, KING.y + 3.1, 5.6], [AX + .3, KING.y + 3.1, 5.6], 2.4, 6, TEINTE.froid)

  // chambre du roi : 10,47 x 5,23 x 5,84 m, neuf dalles au plafond
  { const k = KING; m.quad([k.x0, k.y, k.z0], [k.x0, k.y, k.z1], [k.x1, k.y, k.z1], [k.x1, k.y, k.z0], solGranite); m.wallZ(k.x0, k.x1, k.y, k.y + k.h, k.z0, 1, G, [AX - W, AX + W, k.y, k.y + 1.12]); m.wallZ(k.x0, k.x1, k.y, k.y + k.h, k.z1, -1, G); m.wallX(k.z0, k.z1, k.y, k.y + k.h, k.x0, 1, G); m.wallX(k.z0, k.z1, k.y, k.y + k.h, k.x1, -1, G)
    let x = k.x0; for (let i = 0; i < 9; i++) { const w = (k.x1 - k.x0) / 9 * (i % 2 ? 1.06 : .952), b = i === 8 ? k.x1 : x + w; m.quad([b - .008, k.y + k.h, k.z0], [b - .008, k.y + k.h, k.z1], [x + .008, k.y + k.h, k.z1], [x + .008, k.y + k.h, k.z0], K.plafondGranite); x = b }
    // conduits d'aération, éclairage et sonde d'humidité
    m.quad([4.92, k.y + .94, k.z0 + .025], [5.13, k.y + .94, k.z0 + .025], [5.13, k.y + 1.07, k.z0 + .025], [4.92, k.y + 1.07, k.z0 + .025], trou); m.quad([5.14, k.y + .9, k.z1 - .025], [4.9, k.y + .9, k.z1 - .025], [4.9, k.y + 1.12, k.z1 - .025], [5.14, k.y + 1.12, k.z1 - .025], trou)
    m.neon([1.5, k.y + 2.36, k.z0 + .07], [2.7, k.y + 2.36, k.z0 + .07], 8.5, 12, TEINTE.froid, [0, 0, -.035]); m.flood([k.x1 - .4, k.y, k.z1 - .4], 6, 11, .8); m.flood([k.x0 + .35, k.y, k.z1 - .35], 2.2, 8, -.8, false, TEINTE.chaud); m.box(3.1, 3.24, k.y + 2.25, k.y + 2.43, k.z0, k.z0 + .07, K.peint); m.box(-1.9, -1.78, k.y + 4.4, k.y + 4.5, k.z0, k.z0 + .2, K.peint) }

  // chambre souterraine inachevée
  { const p = PIT, nx = 26, nz = 16; const f = (i: number, j: number, top: boolean): P3 => { const x = lerp(p.x0 - .3, p.x1 + .3, i / nx), z = lerp(p.z0 - .3, p.z1 + .3, j / nz), west = clamp((1 - x) / 5, 0, 1), pit = Math.max(0, 1 - Math.max(Math.abs(x - 4.2) / 1.15, Math.abs(z - 5.6) / 1.15)); return [x, top ? p.y + p.h + (fbm(x * .9, z * .9, 3) - .5) * .35 : p.y + (fbm(x * 1.1 + 9, z * 1.1, 3) - .5) * .18 + west * 1.5 * (fbm(x * .8, Math.floor(z * .9) * 3.1, 2)) * (z < 2.4 ? 0 : 1) - Math.min(1, pit * 6) * 3, z] }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { m.quad(f(i, j, false), f(i, j + 1, false), f(i + 1, j + 1, false), f(i + 1, j, false), R); m.quad(f(i + 1, j, true), f(i + 1, j + 1, true), f(i, j + 1, true), f(i, j, true), R) }
    m.wallZ(p.x0, p.x1, p.y - .3, p.y + p.h + .3, p.z0, 1, R, [AX - W, AX + W, p.y, p.y + 1]); m.wallZ(p.x0, p.x1, p.y - .3, p.y + p.h + .3, p.z1, -1, R); m.wallX(p.z0, p.z1, p.y - .3, p.y + p.h + .3, p.x0, 1, R); m.wallX(p.z0, p.z1, p.y - .3, p.y + p.h + .3, p.x1, -1, R)
    for (const [a, b] of [[[2.9, 4.3], [5.5, 4.3]], [[2.9, 6.9], [5.5, 6.9]], [[2.9, 4.3], [2.9, 6.9]], [[5.5, 4.3], [5.5, 6.9]]]) { m.bar([a[0], p.y + .95, a[1]], [b[0], p.y + .95, b[1]], .026, K.rampe); m.bar([a[0], p.y + .5, a[1]], [b[0], p.y + .5, b[1]], .014, K.peint); m.bar([a[0], p.y - .1, a[1]], [a[0], p.y + .95, a[1]], .02, K.peint); m.bar([b[0], p.y - .1, b[1]], [b[0], p.y + .95, b[1]], .02, K.peint) }
    m.flood([7.6, p.y + .05, 8.7], 5, 11, .8); m.neon([.2, p.y + 2.9, 2.0], [1.4, p.y + 2.9, 2.0], 3.6, 11, TEINTE.froid); for (let i = 0; i < 9; i++) m.rock([lerp(-4.8, 1.2, fbm(i * 3.7, 2, 2)), p.y + .35, lerp(3, 9, fbm(i * 2.3, 9, 2))], .22 + .1 * (i % 3)) }

  // éclairage et grille d'entrée du tunnel percé
  for (const [x, z, y] of [[.85, -105.5, 6.75], [.9, -97, 6.75], [1.05, -88.5, 6.7]] as const) m.neon([x, y, z], [x, y, z + 1.1], 2.3, 9.5, TEINTE.froid, [.04, 0, 0]); m.flood([3.15, 7.05, -77.9], 3.4, 9, .6)
  for (let i = 0; i <= 8; i++) m.bar([-.86, 6.72, -105.4 + i * .13], [-.86, 8.6, -105.4 + i * .13], .011, metal); for (const y of [6.75, 7.6, 8.58]) m.bar([-.86, y, -105.45], [-.86, y, -104.3], .017, metal)
}

export const KHEOPS: Complex = {
  id: 'kheops', name: 'Pyramide de Khéops', site: 'gizeh', base: 0, rooms, tubes: TUBES, build, door: [0, 7.4, -109],
  route: [[0, 6.7, -108], [0, 6.7, -96], [.3, 6.6, -86], [3.4, 6.9, -79.5], [6.8, 7.75, -71.8], [7.3, 7.6, -69.5], [7.3, 21, -41.2], [7.9, 21.6, -40.2], [7.95, 24, -36.4], [7.3, 26, -33], [7.3, 41, -2], [7.3, 43.05, 1.4], [7.3, 43.05, 9.4], [6, 43.05, 11.6], [1.2, 43.05, 11.6]],
  out: { x: -40, z: -190, yaw: Math.PI - .2 }, glow: [0, 8, -110.4],
  enter: p => Math.abs(p.x) < 1.2 && p.z > -108.2 && p.z < -104 && p.y > 6 && p.y < 9, leave: p => p.z < -108.9 && p.y < 9,
  solid: (x, z, r, n) => n === 'Chambre du roi' ? Math.abs(x - SARCO.x) < SARCO.hx + r && Math.abs(z - SARCO.z) < SARCO.hz + r : n === 'Chambre souterraine' && (x < .2 || Math.max(Math.abs(x - 4.2), Math.abs(z - 5.6)) < 1.35),
}
