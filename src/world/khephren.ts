import { lerp } from './noise'
import { K, TEINTE, type Mason, type P3, type Room } from './masonry'
import type { Complex } from './interior'

/** Pyramide de Khéphren : entrée haute de la face nord, long couloir horizontal et chambre de Belzoni. */
const X = -321.6, W = .525, Y0 = 21.54, F = 10, ZF = 254.5, S = Math.tan(25.92 * Math.PI / 180), ZA = ZF + 4, ZB = ZA + (Y0 - F) / S
export const BELZONI = { x0: -334.5, x1: -320.35, z0: 350.9, z1: 355.9, h: 5.24, top: 6.83 }
const y = (z: number) => z < ZA ? Y0 : z > ZB ? F : Y0 - (z - ZA) * S
const rooms: Room[] = [
  { name: 'Couloir de Khéphren', x0: X - W, x1: X + W, z0: ZF + 1.4, z1: ZB + .2, y: (_x, z) => y(z), h: 1.34 },
  { name: 'Couloir de Khéphren', x0: X - W, x1: X + W, z0: ZB, z1: BELZONI.z0 + .5, y: () => F, h: 1.8 },
  { name: 'Chambre de Khéphren', x0: BELZONI.x0 + 3.95, x1: BELZONI.x1, z0: BELZONI.z0, z1: BELZONI.z1, y: () => F, h: 5.4, wide: .1 },
]
function build(m: Mason) {
  const { calcaire: L, granite: G, enduit: E, solCalcaire: SOL, trou } = K, B = BELZONI, zc = (B.z0 + B.z1) / 2
  // bouche et descenderie, chemisée de granite dans sa partie basse
  m.porch(X, Y0, ZF + 1.0, W, 1.34, L); m.hall(X - W, X + W, ZF + 1.5, ZA, Y0, Y0, 1.34, L, { floor: SOL }); const zm = lerp(ZA, ZB, .45)
  m.hall(X - W, X + W, ZA, zm, Y0, y(zm), 1.34, L, { floor: SOL }); m.hall(X - W, X + W, zm, ZB, y(zm), F, 1.34, G, { floor: K.solGranite }); m.wallZ(X - W, X + W, F + 1.34, F + 1.8, ZB, 1, G); m.ramp(X - .36, X + .36, ZA, ZB, y, .36)
  for (const s of [-1, 1]) { const x = X + s * .44; m.bar([x, y(ZA) + .74, ZA], [x, y(ZB) + .74, ZB], .027, K.rampe, 8); for (let z = ZA + .6; z < ZB; z += 2.4) { m.bar([X + s * W, y(z) + .68, z], [x, y(z) + .68, z], .012, K.peint); m.bar([x, y(z) + .68, z], [x, y(z) + .74, z], .012, K.peint) } }
  for (const z of [ZA + 3, ZA + 12, ZB - 3]) m.neon([X + .47, y(z) + .16, z], [X + .47, y(z + 1.1) + .16, z + 1.1], 1.5, 8.5, TEINTE.froid, [.035, 0, 0])
  // herse de granite, puis couloir horizontal
  const h0 = ZB + 3.2, h1 = h0 + 1.7; m.hall(X - W, X + W, ZB, h0, F, F, 1.8, G, { floor: SOL }); m.hall(X - W, X + W, h0, h1, F, F, 1.8, G, { floor: SOL, ceil: false }); m.box(X - W, X + W, F + 1.92, F + 3.4, h0 + .5, h0 + .9, G)
  for (const s of [-1, 1]) for (const z of [h0 + .42, h0 + .92]) { const x = X + s * (W - .045); m.box(Math.min(x, x + s * .06), Math.max(x, x + s * .06), F, F + 1.8, z - .05, z + .05, G) } m.wallX(h0, h1, F + 1.8, F + 3.5, X - W, 1, G); m.wallX(h0, h1, F + 1.8, F + 3.5, X + W, -1, G); m.wallZ(X - W, X + W, F + 1.8, F + 3.5, h0, 1, G); m.wallZ(X - W, X + W, F + 1.8, F + 3.5, h1, -1, G); m.quad([X + W, F + 3.5, h0], [X + W, F + 3.5, h1], [X - W, F + 3.5, h1], [X - W, F + 3.5, h0], G)
  m.hall(X - W, X + W, h1, B.z0, F, F, 1.8, L, { floor: SOL }); for (let z = h1 + 3; z < B.z0 - 2; z += 8.6) m.neon([X - .48, F + .12, z], [X - .48, F + .12, z + 1.2], 1.9, 9, TEINTE.blanc, [-.035, 0, 0])
  // chambre : murs taillés dans le roc et enduits, toit en chevrons blanchi
  const yt = F + B.h, yr = F + B.top; m.quad([B.x0, F, B.z0], [B.x0, F, B.z1], [B.x1, F, B.z1], [B.x1, F, B.z0], SOL); m.wallZ(B.x0, B.x1, F, yt, B.z0, 1, E, [X - W, X + W, F, F + 1.8]); m.wallZ(B.x0, B.x1, F, yt, B.z1, -1, E); m.wallX(B.z0, B.z1, F, yt, B.x0, 1, E); m.wallX(B.z0, B.z1, F, yt, B.x1, -1, E)
  m.quad([B.x0, yt, B.z1], [B.x0, yt, B.z0], [B.x0, yr, zc], [B.x0, yr, zc], E); m.quad([B.x1, yt, B.z0], [B.x1, yt, B.z1], [B.x1, yr, zc], [B.x1, yr, zc], E); m.quad([B.x1, yt, B.z0], [B.x1, yr, zc], [B.x0, yr, zc], [B.x0, yt, B.z0], K.plafondBlanc); m.quad([B.x0, yt, B.z1], [B.x0, yr, zc], [B.x1, yr, zc], [B.x1, yt, B.z1], K.plafondBlanc)
  // « Scoperta da G. Belzoni »
  { const a = -324.4, b = a - 5.9, z = B.z1 - .035; m.quad([a, F + 2.35, z], [b, F + 2.35, z], [b, F + 3.06, z], [a, F + 3.06, z], K.texte, false, .125) }
  // cuve de granite noir prise dans le dallage, couvercle déplacé, blocs autour
  const cx = B.x0 + 1.75; for (const [x0, x1, z0, z1] of [[cx - .53, cx - .36, 352.08, 354.72], [cx + .36, cx + .53, 352.08, 354.72], [cx - .36, cx + .36, 352.08, 352.27], [cx - .36, cx + .36, 354.53, 354.72]]) m.box(x0, x1, F - .1, F + .60, z0, z1, G); m.quad([cx - .36, F + .05, 352.2], [cx - .36, F + .05, 354.6], [cx + .36, F + .05, 354.6], [cx + .36, F + .05, 352.2], trou); m.slab([cx - .34, F + .86, 353.4], [.56, .12, 1.33], G, [0, 0, .30])
  m.box(cx + .85, cx + 1.95, F - .05, F + .52, 351.75, 353.0, SOL); m.box(cx + .8, cx + 1.75, F - .05, F + .56, 353.75, 354.95, SOL); m.box(cx - .4, cx + .9, F - .05, F + .44, 355.0, 355.75, SOL); m.box(cx - .6, cx + .6, F - .05, F + .5, 351.05, 351.8, SOL)
  m.rail(B.x0 + 3.8, B.z0 + .3, B.z1 - .3, () => F, .92, 1.45); m.box(-327.6, -326.9, F - .02, F + .025, 354.9, 355.6, K.metal)
  m.flood([B.x0 + 3.4, F, B.z0 + .35], 7.5, 13, -.5); m.flood([B.x1 - .5, F, B.z1 - .4], 6.5, 13, .7); m.flood([-327.5, F, B.z0 + .3], 5, 11, 0)
  for (const x of [-329.5, -324]) m.quad([x, F + 1.5, B.z1 - .03], [x - .2, F + 1.5, B.z1 - .03], [x - .2, F + 1.7, B.z1 - .03], [x, F + 1.7, B.z1 - .03], trou)
}
export const KHEPHREN_IN: Complex = {
  id: 'khephren', name: 'Pyramide de Khéphren', site: 'gizeh', base: F, rooms, tubes: [], build, door: [X, Y0 + .7, ZF + 1.6], open: true,
  route: [[X, Y0, ZF + 3.6], [X, y(ZA + 8), ZA + 8], [X, y(ZA + 16), ZA + 16], ...[284, 300, 316, 332, 346].map(z => [X, F, z] as P3), [-322.4, F, 353], [-326.5, F, 353.4]],
  out: { x: X, z: 216, yaw: Math.PI }, glow: [X, Y0 + .9, ZF - .4],
  enter: p => Math.abs(p.x - X) < 1.2 && p.z > ZF + 2.9 && p.z < ZF + 7 && Math.abs(p.y - Y0) < 1.6, leave: p => p.z < ZF + 2.2,
  solid: () => false,
  coupe: { z: 353.5, y: F, half: 107.6, H: 143.5, ways: [{ p: [[ZF, Y0], [ZA, Y0], [ZB, F], [BELZONI.z0, F]], h: 1.8 }, { p: [[BELZONI.z0, F], [BELZONI.z1, F]], h: BELZONI.top }], names: [['Chambre de Khéphren', 366, 13, 'left'], ['Couloir horizontal', 290, 16, 'left'], ['Entrée haute', 246, 24, 'right']] },
}
