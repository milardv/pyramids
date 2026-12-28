import { clamp, lerp, fbm } from './noise'
import { K, TEINTE, type Mason, type P3, type Room } from './masonry'
import type { Complex } from './interior'

/** Pyramide rouge : longue descenderie, deux antichambres jumelles, escalier de bois et chambre haute. */
const X = -156, W = .525, Y0 = 28, ZF = -1080.7, S = Math.tan(27 * Math.PI / 180), ZA = ZF + 4, ZB = ZA + Y0 / S, ZC = ZB + 5.2
const A1 = { x0: -158.9, x1: -155.25, z0: ZC, z1: ZC + 8.36, h: 12.31 }, PX = -158.32, ZD = A1.z1 + 3.05
const A2 = { x0: -161.95, x1: -157.8, z0: ZD, z1: ZD + 8.36, h: 12.4 }, MX = -159.9, UP = 7.8, ZE = A2.z1 + 7.3
const A3 = { x0: MX - 4.18, x1: MX + 4.18, z0: ZE, z1: ZE + 4.18, h: 14.67 }
const y = (z: number) => z < ZA ? Y0 : z > ZB ? 0 : Y0 - (z - ZA) * S
/** Volées de l'escalier : trois montées de 2,6 m entre deux paliers. */
const z0 = A2.z1 - 5.05, z1 = A2.z1 - 1.15, V = [{ x0: MX - 1.12, x1: MX - .1, a: 0, up: true }, { x0: MX + .1, x1: MX + 1.12, a: 2.6, up: false }, { x0: MX - 1.12, x1: MX - .1, a: 5.2, up: true }]
const fly = (v: typeof V[0], z: number) => { const t = clamp((z - z0) / (z1 - z0), 0, 1); return v.a + 2.6 * (v.up ? t : 1 - t) }
const N1 = 'Première antichambre', N2 = 'Seconde antichambre', N3 = 'Chambre haute', C = 'Descenderie de la pyramide rouge'
const rooms: Room[] = [
  { name: C, x0: X - W, x1: X + W, z0: ZF + 1.4, z1: ZB + .2, y: (_x, z) => y(z), h: 1.3 }, { name: C, x0: X - W, x1: X + W, z0: ZB, z1: A1.z0 + .5, y: () => 0, h: 1.4 },
  { name: N1, x0: A1.x0, x1: A1.x1, z0: A1.z0, z1: A1.z1, y: () => 0, h: 11 }, { name: N1, x0: PX - W, x1: PX + W, z0: A1.z1 - .5, z1: A2.z0 + .5, y: () => 0, h: 1.38 },
  { name: N2, x0: A2.x0, x1: A2.x1, z0: A2.z0, z1: z0 + .1, y: () => 0, h: 11 }, { name: N2, x0: MX + 1.14, x1: A2.x1, z0: z0, z1: A2.z1, y: () => 0, h: 11 }, { name: N2, x0: A2.x0, x1: MX - .1, z0: z0 - .2, z1: z0 + .1, y: () => 0, h: 11 },
  ...V.map((v): Room => ({ name: N2, x0: v.x0, x1: v.x1, z0: z0 - .05, z1: z1 + .05, y: (_x, z) => fly(v, z), h: v.a > 5 ? 3 : 2.4 })),
  { name: N2, x0: MX - 1.12, x1: MX + 1.12, z0: z1 - .02, z1: A2.z1 - .05, y: () => 2.6, h: 4.9 }, { name: N2, x0: MX - 1.12, x1: MX + 1.12, z0: z0 - 1.05, z1: z0 + .02, y: () => 5.2, h: 5 }, { name: N2, x0: MX - 1.0, x1: MX + 1.0, z0: z1 - .02, z1: A2.z1, y: () => UP, h: 3.4 },
  { name: 'Passage haut', x0: MX - W, x1: MX + W, z0: A2.z1 - .5, z1: A3.z0 + .5, y: () => UP, h: 1.38 }, { name: N3, x0: MX - 1.7, x1: MX + 1.7, z0: A3.z0, z1: A3.z0 + 1.75, y: () => UP, h: 13, wide: .1 },
]
function build(m: Mason) {
  const { rouge: R, solCalcaire: SOL, planche: P } = K
  m.porch(X, Y0, ZF + 1.0, W, 1.3, R); m.hall(X - W, X + W, ZF + 1.5, ZA, Y0, Y0, 1.3, R, { floor: SOL }); m.hall(X - W, X + W, ZA, ZB, Y0, 0, 1.3, R, { floor: SOL }); m.hall(X - W, X + W, ZB, A1.z0, 0, 0, 1.4, R, { floor: SOL }); m.wallZ(X - W, X + W, 1.3, 1.4, ZB, 1, R); m.ramp(X - .36, X + .30, ZA, ZB, y, .38)
  // mains courantes, gaine d'aération, tubes
  for (const s of [-1, 1]) { const x = X + s * .44; m.bar([x, y(ZA) + .72, ZA], [x, .72, ZB], .027, K.rampe, 8); for (let z = ZA + .6; z < ZB; z += 2.6) m.bar([X + s * W, y(z) + .70, z], [x, y(z) + .70, z], .012, K.peint) } m.bar([X + .43, Y0 + .10, ZA], [X + .43, .10, ZB], .065, K.peint, 8); m.bar([X + .43, .10, ZB], [X + .43, .10, A1.z0 + .1], .065, K.peint, 8); m.bar([X + .43, .10, A1.z0 + .1], [X + .5, .10, A1.z1 - .2], .065, K.peint, 8)
  for (let i = 0; i < 6; i++) { const z = lerp(ZA + 3.5, ZB - 3, i / 5); m.neon([X - .47, y(z) + .16, z], [X - .47, y(z + 1.1) + .16, z + 1.1], 1.5, 8.5, i % 2 ? TEINTE.blanc : TEINTE.froid, [-.035, 0, 0]) } m.neon([X - .47, .15, ZB + 2.4], [X - .47, .15, ZB + 3.5], 1.4, 8, TEINTE.blanc, [-.035, 0, 0])

  // deux antichambres à onze encorbellements, liées par un passage bas dans l'angle
  m.corbel({ ...A1, y: 0, start: 3.9, n: 11, step: .148, kind: R, floor: SOL, ends: [[X - W, X + W, 0, 1.4], [PX - W, PX + W, 0, 1.38]] }); m.hall(PX - W, PX + W, A1.z1, A2.z0, 0, 0, 1.38, R, { floor: SOL })
  m.corbel({ ...A2, y: 0, start: 3.9, n: 11, step: .168, kind: R, floor: SOL, ends: [[PX - W, PX + W, 0, 1.38], [MX - W, MX + W, UP, UP + 1.38]] })
  const sign = (a: P3, b: P3, h: number, r: number) => m.quad(a, b, [b[0], b[1] + h, b[2]], [a[0], a[1] + h, a[2]], K.texte, false, (r + .5) / 4)
  sign([A1.x0 + .03, 3.32, A1.z1 - 1.2], [A1.x0 + .03, 3.32, A1.z1 - 4.6], .5, 1); sign([A1.x1 - .03, 3.3, A1.z0 + 2.2], [A1.x1 - .03, 3.3, A1.z0 + 6.2], .5, 2); sign([A2.x1 - .03, 3.32, A2.z0 + 1], [A2.x1 - .03, 3.32, A2.z0 + 5], .48, 3); sign([A2.x0 + .03, 3.3, A2.z1 - 4.7], [A2.x0 + .03, 3.3, A2.z1 - 7.7], .45, 2)
  m.flood([A1.x0 + .35, 0, A1.z0 + .5], 11, 14, .5); m.flood([A1.x1 - .4, 0, A1.z1 - .35], 7, 12, -.6, false, TEINTE.chaud); m.flood([A2.x0 + .4, 0, A2.z0 + .4], 11, 14, .5)

  // escalier de bois à trois volées
  const post = (x: number, z: number, h: number) => m.box(x - .045, x + .045, 0, h, z - .045, z + .045, K.rampe)
  for (const v of V) { for (let i = 0; i < 13; i++) { const a = lerp(z0, z1, i / 13), b = lerp(z0, z1, (i + 1) / 13), h = v.a + 2.6 * (v.up ? (i + 1) / 13 : 1 - i / 13); m.box(v.x0, v.x1, h - .035, h, a - .02, b + .02, P) } for (const x of [v.x0, v.x1]) { const s = Math.atan2(2.6 * (v.up ? 1 : -1), z1 - z0), L = Math.hypot(2.6, z1 - z0); m.slab([x, v.a + 1.22, (z0 + z1) / 2], [.022, .10, L / 2], K.rampe, [-s, 0, 0]); m.bar([x, fly(v, z0) + .92, z0], [x, fly(v, z1) + .92, z1], .032, K.rampe, 6); m.bar([x, fly(v, z0) + .5, z0], [x, fly(v, z1) + .5, z1], .02, K.rampe, 6); for (const t of [.02, .34, .66, .98]) { const z = lerp(z0, z1, t); m.bar([x, fly(v, z), z], [x, fly(v, z) + .92, z], .024, K.rampe, 6) } } }
  const deck = (x0: number, x1: number, za: number, zb: number, h: number) => { const n = Math.round((zb - za) / .17); for (let i = 0; i < n; i++) m.box(x0, x1, h - .045, h, lerp(za, zb, i / n) + .004, lerp(za, zb, (i + 1) / n) - .004, P) }
  deck(MX - 1.14, MX + 1.14, z1, A2.z1 - .03, 2.6); deck(MX - 1.14, MX + 1.14, z0 - 1.05, z0, 5.2); deck(MX - 1.02, MX + 1.02, z1, A2.z1 - .02, UP)
  for (const x of [MX - 1.12, MX, MX + 1.12]) { post(x, z0 - 1.03, 6.15); post(x, z0, x === MX ? 5.2 : 6.1); post(x, z1, x === MX ? 7.7 : 8.6) } for (const x of [MX - 1.12, MX + 1.12]) for (const [a, b] of [[.2, 2.5], [2.7, 5.1]]) { m.bar([x, a, z0 - 1.03], [x, b, z1], .026, K.rampe, 6); m.bar([x, b, z0], [x, a, z1], .026, K.rampe, 6) }
  m.bar([MX - 1.12, 6.12, z0 - 1.03], [MX + 1.12, 6.12, z0 - 1.03], .034, K.rampe, 6); m.bar([MX - 1.12, 5.7, z0 - 1.03], [MX + 1.12, 5.7, z0 - 1.03], .024, K.rampe, 6); for (const s of [-1, 1]) { m.bar([MX + s * 1.12, 6.12, z0 - 1.03], [MX + s * 1.12, 6.12, z0], .034, K.rampe, 6); m.bar([MX + s * 1.0, UP + .92, z1], [MX + s * 1.0, UP + .92, A2.z1 - .05], .034, K.rampe, 6) } m.bar([MX + .06, UP + .92, z1], [MX + 1.0, UP + .92, z1], .034, K.rampe, 6)
  m.bar([A2.x1 - .22, .07, A2.z0 + .2], [A2.x1 - .35, .07, z0], .07, K.peint, 8); m.bar([A2.x1 - .35, .07, z0], [MX + 1.24, 4.4, z1 - .4], .07, K.peint, 8); m.bar([MX + 1.24, 4.4, z1 - .4], [MX + .42, UP + .1, A2.z1], .07, K.peint, 8)
  m.neon([MX - 1.05, 2.35, z1 + .4], [MX - 1.05, 2.35, z1 + 1.0], 3.2, 8, TEINTE.chaud); m.flood([MX + .75, UP, A2.z1 - .25], 6, 11, 0, false, TEINTE.chaud)

  // passage haut et chambre funéraire au sol défoncé
  m.hall(MX - W, MX + W, A2.z1, A3.z0, UP, UP, 1.38, R, { floor: SOL }); m.neon([MX - .47, UP + .14, A2.z1 + 3], [MX - .47, UP + .14, A2.z1 + 4.1], 1.3, 8, TEINTE.blanc, [-.035, 0, 0])
  m.corbel({ ...A3, y: UP, start: 3.6, n: 14, step: .128, kind: R, floor: false, turn: true, low: [[MX - W, MX + W, UP, UP + 1.38], undefined] })
  const f = UP - 2.7; m.wallZ(A3.x0, A3.x1, f, UP, A3.z0, 1, K.roche); m.wallZ(A3.x0, A3.x1, f, UP, A3.z1, -1, K.roche); m.wallX(A3.z0, A3.z1, f, UP, A3.x0, 1, K.roche); m.wallX(A3.z0, A3.z1, f, UP, A3.x1, -1, K.roche); m.quad([A3.x0, f, A3.z0], [A3.x0, f, A3.z1], [A3.x1, f, A3.z1], [A3.x1, f, A3.z0], K.roche)
  for (let i = 0; i < 46; i++) { const u = fbm(i * 5.1, 3, 2) * 1.7 - .35, v = fbm(i * 3.3, 11, 2) * 1.7 - .35, s = .24 + .34 * fbm(i * 1.9, 21, 2); m.rock([lerp(A3.x0 + .4, A3.x1 - .4, clamp(u, 0, 1)), f + s * .5 + (i % 5 === 0 ? .45 : 0), lerp(A3.z0 + .4, A3.z1 - .3, clamp(v, 0, 1))], s, K.rouge) }
  for (const s of [-1, 1]) m.box(MX + s * 3.1 - 1.0, MX + s * 3.1 + 1.0, UP - .9, UP - .02, A3.z0, A3.z0 + .8, R)
  deck(MX - 1.75, MX + 1.75, A3.z0, A3.z0 + 1.78, UP); for (const x of [MX - 1.7, MX, MX + 1.7]) m.box(x - .05, x + .05, f, UP + .95, A3.z0 + 1.7, A3.z0 + 1.8, P); m.bar([MX - 1.7, UP + .95, A3.z0 + 1.75], [MX + 1.7, UP + .95, A3.z0 + 1.75], .036, K.rampe, 6); m.bar([MX - 1.7, UP + .5, A3.z0 + 1.75], [MX + 1.7, UP + .5, A3.z0 + 1.75], .024, K.rampe, 6); for (const s of [-1, 1]) { m.bar([MX + s * 1.7, UP + .95, A3.z0 + .05], [MX + s * 1.7, UP + .95, A3.z0 + 1.75], .036, K.rampe, 6) }
  m.flood([MX - 3.4, UP, A3.z0 + .35], 11, 16, -.6); m.flood([MX + 3.2, f + .5, A3.z1 - .5], 8, 14, .6, false, TEINTE.chaud)
}
export const ROUGE_IN: Complex = {
  id: 'rouge', name: 'Pyramide rouge', site: 'dahchour', base: 0, rooms, tubes: [], build, door: [X, Y0 + .7, ZF + 1.6], open: true,
  route: [[X, Y0, ZF + 3.6], ...[12, 24, 36, 48].map(d => [X, y(ZA + d), ZA + d] as P3), [X, 0, A1.z0 - 1], [-157, 0, A1.z0 + 4], [PX, 0, A1.z1 - .6], [PX, 0, A2.z0 + 1], [MX - .6, 0, z0 - .5], [MX - .6, 2.6, z1 + .5], [MX + .6, 2.6, z1 + .5], [MX + .6, 5.2, z0 - .5], [MX - .6, 5.2, z0 - .5], [MX - .6, UP, z1 + .4], [MX, UP, A2.z1 + 2], [MX, UP, A3.z0 + .9]],
  out: { x: X, z: -1135, yaw: Math.PI }, glow: [X, Y0 + .9, ZF - .4],
  enter: p => Math.abs(p.x - X) < 1.2 && p.z > ZF + 2.9 && p.z < ZF + 7 && Math.abs(p.y - Y0) < 1.6, leave: p => p.z < ZF + 2.2 && p.y > 20,
  solid: () => false,
  coupe: { z: -1000, y: 0, half: 110, H: 105, ways: [{ p: [[ZF, Y0], [ZA, Y0], [ZB, 0], [A1.z0, 0]], h: 1.8 }, { p: [[A1.z0, 0], [A1.z1, 0]], h: A1.h }, { p: [[A1.z1, 0], [A2.z0, 0]], h: 1.6 }, { p: [[A2.z0, 0], [A2.z1, 0]], h: A2.h }, { p: [[A2.z1, UP], [A3.z0, UP]], h: 1.6 }, { p: [[A3.z0, UP - 2.7], [A3.z1, UP - 2.7]], h: A3.h + 2.7 }], names: [['Chambre haute', A3.z1 + 3, 15, 'left'], ['Antichambres', A1.z0 - 2, 15, 'right'], ['Descenderie', -1062, 9, 'right']] },
}
