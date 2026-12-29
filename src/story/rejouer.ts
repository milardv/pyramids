import type { Game } from '../game'
import { PEINTURE } from '../world/sphinx'
import { banc, empiler, etoiles, peindre, tailler, type Banc } from './jeux'
import { pente, rampe } from './planches'
import { pull } from './attelage'

let dernier: Banc | null = null
/** Bloc à tailler, posé une seule fois. */
export function carriere(g: Game) { if (dernier) g.retirer(dernier.grp); return dernier = banc(g, 60, 350) }
/** Chaque épreuve, avec le lieu et l'époque où elle se joue. */
const EPREUVES: Record<string, (g: Game) => Promise<void>> = {
  taille: async g => { g.install('gizeh', -2570, { x: 57, z: 362, yaw: 0 }); await tailler(g, carriere(g)) },
  transport: async g => { g.install('gizeh', -2570, { x: -5.6, z: 440, yaw: 0 }); await g.fade(0, .5); await g.sceller('transport', await pull(g)) },
  levage: g => rampe(g), nord: async g => { g.install('gizeh', -2600); await etoiles(g) }, marches: async g => { g.install('saqqarah', -2670); await empiler(g) }, pente: g => pente(g),
  sphinx: async g => { g.install('gizeh', -2500, { x: 396, z: 432, yaw: Math.PI / 2 }); PEINTURE.fini.value.set(0, 0, 0); await peindre(g); PEINTURE.fini.value.set(1, 1, 1) },
}
/** Relance une épreuve depuis le carnet, pour battre son record. */
export async function rejouer(g: Game, id: string) {
  if (g.busy || g.jeu || g.cine || g.courses.cours) return; g.ui.toggle(null); g.audio.hush(); g.rejoue = true; g.goal(null); await g.fade(1, .5); g.player.still = false; try { await EPREUVES[id](g) } finally { g.rejoue = false } if (g.U.fade.value > .5) await g.fade(0, .5)
}
