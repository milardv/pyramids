import { fbm, vnoise, smooth, lerp, rng, clamp } from './noise'

export type SiteId = 'gizeh' | 'saqqarah' | 'dahchour'
export interface PyrSpec {
  id: string; name: string; x: number; y: number; z: number; halfX: number; halfZ: number; H: number
  /** Demi-largeurs à la hauteur y (volume fini, parement compris). */
  profile(y: number): [number, number]
  /** Hauteurs où la pente change, pour découper le parement. */
  breaks: number[]
  course: [number, number]; now: { level: number; cased: [number, number] }; tint: [number, number, number]; white: number; inset?: number; hole?: [number, number, number, number]; shadow?: { half: number; H: number }[]
}
export interface PyrState { level: number; cased: [number, number]; age: number }
export interface Stop { year: number; title: string; note: string; mood: string; pyr: Record<string, Partial<PyrState>>; past: boolean; works?: string }
export interface Site { id: SiteId; name: string; lat: number; lon: number; pyramids: PyrSpec[]; stops: Stop[]; height(x: number, z: number, past: boolean): number; ground(x: number, z: number, past: boolean): [number, number]; water?: number; spawn: { x: number; z: number; yaw: number } }

const straight = (hx: number, hz: number, H: number) => (y: number): [number, number] => { const t = clamp(1 - y / H, 0, 1); return [hx * t, hz * t] }
const pyr = (id: string, name: string, x: number, y: number, z: number, base: number, H: number, o: Partial<PyrSpec> = {}): PyrSpec => ({ id, name, x, y, z, halfX: base / 2, halfZ: base / 2, H, profile: straight(base / 2, base / 2, H), breaks: [0, H], course: [1.45, .56], now: { level: H * .94, cased: [0, 0] }, tint: [1, .93, .8], white: 1, ...o })

// ---------- Gizeh : distances et altitudes réelles, x = est, z = sud, origine au centre de Khéops ----------
const KHEOPS = pyr('kheops', 'Khéops', 0, 0, 0, 230.33, 146.6, { hole: [0, 8.1, 1.25, 1.75], now: { level: 138.75, cased: [0, 0] } })
const KHEPHREN = pyr('khephren', 'Khéphren', -334, 10, 353.5, 215.25, 143.5, { hole: [12.4, 12.5, 1.0, 1.3], inset: 2.5, course: [1.05, .55], now: { level: 136.4, cased: [101, 143] }, tint: [1.0, .92, .79] })
const MYKERINOS = pyr('mykerinos', 'Mykérinos', -574, 13, 739, 103.4, 65.5, { course: [.9, .6], now: { level: 61, cased: [0, 0] }, tint: [.98, .9, .78] })
const queen = (id: string, z: number, b: number, h: number) => pyr(id, 'Pyramide de reine', 203, 0, z, b, h, { course: [.8, .5], now: { level: h * .66, cased: [0, 0] }, tint: [.96, .88, .75] })
const QUEENS = [queen('g1a', 22, 49.5, 30.2), queen('g1b', -34 + 68, 49, 30), queen('g1c', 92, 46.2, 29.6)]; QUEENS[0].z = -24

function gizeh(x: number, z: number, past: boolean) {
  const toK = (-.688 * x + .726 * z), rise = 10 * smooth(150, 300, toK) + 3 * smooth(520, 760, toK)
  const west = smooth(-230, -900, x), south = smooth(700, 1250, z)
  const wob = 26 * (fbm(x * .006 + 3, z * .006, 3) - .5)
  const xe = lerp(395, 235, smooth(180, 400, z)) + wob, east = smooth(xe - 80, xe + 85, x)
  const north = smooth(-235 + wob, -345 + wob, z)
  let h = rise
  const dune = west * (1 - north * .5) + south * .8, D = 0.004
  h += dune * (22 * Math.pow(fbm(x * D + 7, z * D * 1.7, 4), 1.6) + 5 * (1 - Math.abs(vnoise(x * .013 + z * .004, z * .018) * 2 - 1)) * west)
  h = lerp(h, -41, Math.max(east, north * .94))
  const flat = (cx: number, cz: number, r: number, y: number, e = 45) => { const d = Math.max(Math.abs(x - cx), Math.abs(z - cz)); h = lerp(y, h, smooth(r, r + e, d)) }
  h += (fbm(x * .03, z * .03, 3) - .5) * 1.7 * (1 - east) * (1 - north); flat(0, 0, 128, 0, 40); flat(-334, 353.5, 122, 10, 45); flat(-574, 739, 66, 13, 40); flat(203, 34, 60, 0, 20)
  // enclos du Sphinx, creusé dans le rocher
  const sx = Math.abs(x - 330), sz = Math.abs(z - 432), enc = 1 - smooth(0, 3.5, Math.max(sx - 47, sz - 24)); h = lerp(Math.max(h, x < 372 ? -30 + (-25 - -30) * 0 : -60), -40, 0) * (1 - enc) + -40 * enc
  if (past) {
    const q = (1 - smooth(70, 96, Math.abs(x - 95))) * (1 - smooth(62, 84, Math.abs(z - 330))); h -= q * 9          // carrière
    const b = (1 - smooth(110, 118, Math.abs(x - 640))) * (1 - smooth(120, 128, Math.abs(z - 250))); const c = (1 - smooth(20, 30, Math.abs(z - 250))) * smooth(700, 720, x); const nil = smooth(1050, 1090, x) * (1 - smooth(1700, 1760, x))
    h = lerp(h, -47, Math.max(b, c, nil))
  }
  return h
}
const GIZEH: Site = {
  id: 'gizeh', name: 'Gizeh', lat: 29.9792, lon: 31.1342, water: -43.2, spawn: { x: 118, z: -226, yaw: 2.68 },
  pyramids: [KHEOPS, KHEPHREN, MYKERINOS, ...QUEENS], height: gizeh,
  ground(x, z, past) { // [roche affleurante, culture]
    const e = smooth(-36, -40.5, gizeh(x, z, past)) * smooth(462, 500, x + Math.abs(z - 300) * .12 + (z < -230 ? 400 : 0)); const n = fbm(x * .018, z * .018, 4); const court = 1 - smooth(130, 190, Math.max(Math.abs(x), Math.abs(z)))
    return [clamp(smooth(.40, .62, n) * .8 + court * .45, 0, 1) * (1 - smooth(-300, -700, x)) * (1 - e), past ? e * smooth(.30, .42, fbm(x * .008 + 4, z * .008, 3)) : e * .25]
  },
  stops: [
    { year: -2600, title: 'Le plateau nu', note: 'Avant Khéops. Rien que du calcaire, du vent et quelques arpenteurs.', mood: 'aube', past: true, pyr: { kheops: { level: 0 }, khephren: { level: 0 }, mykerinos: { level: 0 }, g1a: { level: 0 }, g1b: { level: 0 }, g1c: { level: 0 } }, works: 'arpentage' },
    { year: -2580, title: 'Les premières assises', note: 'Le socle est nivelé à deux centimètres près. Les premiers rangs montent vite.', mood: 'matin', past: true, pyr: { kheops: { level: 17.5, cased: [0, 11] }, khephren: { level: 0 }, mykerinos: { level: 0 }, g1a: { level: 0 }, g1b: { level: 0 }, g1c: { level: 0 } }, works: 'socle' },
    { year: -2570, title: 'Le grand chantier', note: 'Un tiers de la hauteur, mais déjà les deux tiers des pierres.', mood: 'soir', past: true, pyr: { kheops: { level: 43, cased: [0, 34] }, khephren: { level: 0 }, mykerinos: { level: 0 }, g1a: { level: 12, cased: [0, 8] }, g1b: { level: 0 }, g1c: { level: 0 } }, works: 'chantier' },
    { year: -2562, title: 'Vers le ciel', note: 'Plus on monte, moins il y a de pierres à poser, et plus chacune coûte d’efforts.', mood: 'matin', past: true, pyr: { kheops: { level: 104, cased: [0, 93] }, khephren: { level: 0 }, mykerinos: { level: 0 }, g1a: { level: 30.2, cased: [0, 31] }, g1b: { level: 21, cased: [0, 16] }, g1c: { level: 0 } }, works: 'chantier' },
    { year: -2560, title: 'L’Horizon de Khéops', note: 'Terminée : 146,6 mètres de calcaire blanc poli. Son nom : Akhet Khoufou.', mood: 'midi', past: true, pyr: { kheops: { level: 146.6, cased: [0, 147] }, khephren: { level: 0 }, mykerinos: { level: 0 }, g1a: { level: 30.2, cased: [0, 31] }, g1b: { level: 30, cased: [0, 31] }, g1c: { level: 29.6, cased: [0, 31] } }, works: 'fete' },
    { year: -2500, title: 'Les trois rois', note: 'Khéphren, puis Mykérinos ont bâti à leur tour. Le Sphinx veille.', mood: 'soir', past: true, pyr: { kheops: { level: 146.6, cased: [0, 147] }, khephren: { level: 143.5, cased: [0, 144] }, mykerinos: { level: 65.5, cased: [0, 66] }, g1a: { level: 30.2, cased: [0, 31] }, g1b: { level: 30, cased: [0, 31] }, g1c: { level: 29.6, cased: [0, 31] } } },
    { year: 2026, title: 'Aujourd’hui', note: 'Le parement blanc a disparu, emporté pour bâtir Le Caire.', mood: 'aube', past: false, pyr: {} },
  ],
}

// ---------- Saqqarah ----------
const TIERS: [number, number, number][] = [[60.5, 54.5, 10.5], [52.5, 46.6, 20.8], [44.6, 38.7, 30.8], [36.7, 30.8, 40.8], [28.8, 22.9, 51.0], [20.9, 15.0, 62.5]]
const stepProfile = (y: number): [number, number] => { let y0 = 0; for (const [hx, hz, y1] of TIERS) { if (y < y1) { const k = (y - y0) / 3.4; return [hx - k, hz - k] } y0 = y1 } return [0, 0] }
const DJOSER: PyrSpec = { id: 'djoser', name: 'Pyramide de Djéser', x: 0, y: 0, z: 0, halfX: 60.5, halfZ: 54.5, H: 62.5, profile: stepProfile, breaks: [0, ...TIERS.flatMap(t => [t[2] - .001, t[2]])].slice(0, -1), course: [.42, .38], now: { level: 60.6, cased: [0, 0] }, tint: [.98, .88, .72], white: 1, shadow: [{ half: 64, H: 78 }] }
const saqH = (x: number, z: number) => { const d = Math.max(Math.abs(x) / 150, Math.abs(z - 20) / 290), o = smooth(.95, 1.5, d); return (fbm(x * .02, z * .02, 3) - .5) * 1.0 * (1 - o) * smooth(58, 90, Math.max(Math.abs(x), Math.abs(z))) + o * (15 * Math.pow(fbm(x * .0045 + 2, z * .006, 4), 1.5) - 3 + 4 * vnoise(x * .012, z * .017)) - 34 * smooth(560, 760, x + 40 * vnoise(z * .01, 3)) }
const SAQQARAH: Site = {
  id: 'saqqarah', name: 'Saqqarah', lat: 29.8713, lon: 31.2165, water: -200, spawn: { x: 96, z: 210, yaw: .42 }, pyramids: [DJOSER], height: saqH,
  ground: (x, z) => [smooth(.45, .65, fbm(x * .02, z * .02, 4)) * .6 * (1 - smooth(150, 300, Math.abs(x))), smooth(-26, -30, saqH(x, z))],
  stops: [
    { year: -2670, title: 'Un simple mastaba', note: 'Au départ, une tombe basse et carrée, comme on en faisait depuis des siècles.', mood: 'matin', past: true, pyr: { djoser: { level: 10.4, cased: [0, 11] } }, works: 'saqqarah' },
    { year: -2660, title: 'Quatre marches', note: 'Imhotep ose empiler les tombes : quatre degrés, quarante mètres.', mood: 'soir', past: true, pyr: { djoser: { level: 40.8, cased: [0, 31] } }, works: 'saqqarah' },
    { year: -2650, title: 'L’escalier du ciel', note: 'Six degrés, soixante-deux mètres : le premier géant de pierre du monde.', mood: 'midi', past: true, pyr: { djoser: { level: 62.5, cased: [0, 63] } } },
    { year: 2026, title: 'Aujourd’hui', note: 'Quatre mille six cent soixante-dix ans, et elle tient toujours.', mood: 'matin', past: false, pyr: {} },
  ],
}

// ---------- Dahchour : deux kilomètres entre la rhomboïdale et la rouge, comme en vrai ----------
const bent = (y: number): [number, number] => { const h = y < 47.04 ? 94.7 - y / 1.391 : Math.max(0, 94.7 - 47.04 / 1.391 - (y - 47.04) / .9396); return [h, h] }
const RHOMB: PyrSpec = { ...pyr('rhomb', 'Pyramide rhomboïdale', 160, 0, 1000, 189.43, 104.71), profile: bent, breaks: [0, 47.04, 104.71], course: [.75, .6], now: { level: 101.1, cased: [3.5, 97] }, tint: [1, .92, .78], shadow: [{ half: 111.8, H: 105 }] }
const ROUGE: PyrSpec = pyr('rouge', 'Pyramide rouge', -160, 0, -1000, 220, 105, { hole: [4, 28.9, 1.0, 1.3], course: [.95, .65], now: { level: 104, cased: [0, 0] }, tint: [1.06, .80, .62] })
const dahH = (x: number, z: number) => { let h = 20 * Math.pow(fbm(x * .0032 + 11, z * .0042, 4), 1.5) - 3 + 4.5 * (1 - Math.abs(vnoise(x * .011 + 5, z * .015) * 2 - 1)) + 1.2 * fbm(x * .03, z * .03, 2); for (const [cx, cz, r] of [[160, 1000, 104], [-160, -1000, 118]]) h = lerp(0, h, smooth(r, r + 90, Math.max(Math.abs(x - cx), Math.abs(z - cz)))); return lerp(h, -30, smooth(800, 1050, x)) }
const DAHCHOUR: Site = {
  id: 'dahchour', name: 'Dahchour', lat: 29.7995, lon: 31.2078, water: -200, spawn: { x: 300, z: 832, yaw: 2.42 }, pyramids: [RHOMB, ROUGE], height: dahH,
  ground: (x, z) => [smooth(.5, .7, fbm(x * .015, z * .015, 4)) * .5, smooth(-22, -27, dahH(x, z))],
  stops: [
    { year: -2600, title: 'Quarante-sept mètres', note: 'La pente est trop raide, le sol cède, des fissures courent dans les chambres.', mood: 'matin', past: true, pyr: { rhomb: { level: 46.8, cased: [0, 42] }, rouge: { level: 0 } }, works: 'rhomb' },
    { year: -2595, title: 'L’angle change', note: 'On adoucit la pente, de 54 à 43 degrés, et l’on finit coûte que coûte.', mood: 'soir', past: true, pyr: { rhomb: { level: 104.7, cased: [0, 105] }, rouge: { level: 0 } } },
    { year: -2590, title: 'On recommence', note: 'Deux kilomètres plus au nord, Snéfrou lance une troisième pyramide, à 43 degrés d’emblée.', mood: 'midi', past: true, pyr: { rhomb: { level: 104.7, cased: [0, 105] }, rouge: { level: 38, cased: [0, 32] } }, works: 'rouge' },
    { year: 2026, title: 'Aujourd’hui', note: 'La première vraie pyramide lisse de l’histoire, et presque personne pour la regarder.', mood: 'soir', past: false, pyr: {} },
  ],
}
export const SITES: Record<SiteId, Site> = { gizeh: GIZEH, saqqarah: SAQQARAH, dahchour: DAHCHOUR }
export function stateOf(p: PyrSpec, s: Stop): PyrState { return s.past ? { level: s.pyr[p.id]?.level ?? 0, cased: s.pyr[p.id]?.cased ?? [0, 0], age: 0 } : { ...p.now, age: 1 } }

/** Hauteurs des assises : épaisses en bas, fines en haut, avec les sursauts mesurés sur Khéops. */
export function courses(p: PyrSpec) {
  const r = rng(p.id.length * 97 + p.id.charCodeAt(0)), y = [0]; let k = 0
  while (y[y.length - 1] < p.H - .2) { const t = y[y.length - 1] / p.H; let h = lerp(p.course[0], p.course[1], Math.pow(t, .42)) * (1 + (r() - .5) * .16); if (p.id === 'kheops' && (k === 34 || k === 66 || k === 97)) h *= 1.7; y.push(y[y.length - 1] + h); k++ }
  y[y.length - 1] = p.H; return y
}
