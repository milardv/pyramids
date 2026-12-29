import * as THREE from 'three'
import { Game } from './game'
import { loading } from './core/assets'
import { MOODS, applyMood } from './world/sky'
import { play, stepName, STEPS } from './story/story'
import { loadProps } from './world/props'
import { G } from './core/shade'

const Q = new URLSearchParams(location.search), sun = document.getElementById('soleil')!, veil = document.getElementById('load')!
const tick = setInterval(() => sun.setAttribute('cy', String(165 - 92 * Math.min(1, loading.done / Math.max(12, loading.total)))), 80)
/** Réseau perdu pour de bon : le dire et proposer de recommencer, plutôt que d’attendre sans fin. */
const panne = (e: unknown): never => { clearInterval(tick); const p = document.createElement('p'); p.className = 'panne'; p.setAttribute('role', 'alert'); p.innerHTML = 'Le chargement s’est interrompu. Vérifie ta connexion. <button class="plein">Réessayer</button>'; p.querySelector('button')!.onclick = () => location.reload(); veil.append(p); throw e }
await loadProps().catch(panne); const g = new Game(document.getElementById('c') as HTMLCanvasElement); Object.assign(window, { game: g, G, THREE, STEPS })
await g.load().catch(panne); clearInterval(tick); sun.setAttribute('cy', '73')
// l'accueil : le soleil se couche entre les deux grandes pyramides, comme dans le signe « akhet »
g.world.set('gizeh', g.stop('gizeh', 2026)); const dusk = { ...MOODS.crepuscule, az: 268.2, el: 6.2, exp: 1.0 }; applyMood(dusk, g.view); g.player.put(420, 165, Math.PI / 2); g.khep.group.visible = false
g.cine = { pos: new THREE.Vector3(), look: new THREE.Vector3() }; const y0 = g.world.ground(520, 176, 1e9); let home = true
const drift = (dt: number) => { if (!home) return; g.cine!.pos.set(520 + 9 * Math.sin(g.time * .05), Math.max(y0, -36) + 30 + 3 * Math.sin(g.time * .07), 176 + 8 * Math.sin(g.time * .04)); g.cine!.look.set(-100, 46, 176); void dt }; g.onFrame = drift; drift(0)
let last = performance.now(); const dev = Q.has('dev'); const loop = (t: number) => { requestAnimationFrame(loop); const dt = (t - last) / 1000; last = t; if (!g.manual) g.step(dt) }
g.fast = Q.has('rapide'); if (Q.has('dev')) g.manual = Q.has('manuel'); g.step(.016); g.step(.016); requestAnimationFrame(t => { last = t; loop(t) }); void g.fade(0, 2.2); veil.classList.add('off'); setTimeout(() => veil.remove(), 1600)
const begin = (from: string) => { g.audio.start(); g.input.lock(); home = false; g.onFrame = null; void (async () => { await g.fade(1, .8); g.cine = null; g.khep.group.visible = true; if (from === 'prologue') g.cine = { pos: new THREE.Vector3(330, 30, -300), look: new THREE.Vector3(0, 60, 0) }; await play(g, from) })() }
const jump = Q.get('etape'); if (dev && jump) begin(jump); else g.ui.title(g.save.step !== 'prologue' ? stepName(g.save.step) : null, fresh => { if (fresh) g.reset(); begin(g.save.step) })
sessionStorage.removeItem('essais')
;(window as any).ok = true
