import type { Game } from '../game'
import { selon, type Bilan } from './medailles'

/** Deuxième mystère, tirer le bloc : appuyer quand le cercle touche le soleil. La cadence monte avec les réussites. */
export async function pull(g: Game): Promise<Bilan> {
  const w = g.world.works, t = w.hero!, p = g.player, ui = g.ui.rhythm(); p.still = true; p.pitch = -.05; p.yaw = 0; let vx = 0, rates = 0, serie = 0, record = 0; g.onFrame = () => { p.pos.set(-5.25, 0, t.g.position.z - 7.4); p.pos.y = g.world.ground(p.pos.x, p.pos.z, 1e9) }
  p.hero.act = 'haul'; const men = (rate: number) => { p.hero.actRate = rate; t.men.forEach(m => { if (m.a.clip !== 'clap' && m.a.clip !== 'pour') { m.a.clip = 'haul'; m.a.rate = rate } }) }; men(0); t.wet.visible = false; let hit = false, press = false; const on = (e: Event) => { if (g.ui.open) return; if (e instanceof KeyboardEvent ? e.code === 'KeyE' || e.code === 'Space' : true) press = true }, K = ['keydown', 'mousedown', 'touchstart']; for (const k of K) addEventListener(k, on)
  /** `vif` : la cadence accélère, et un temps manqué casse la série. */
  const phase = async (need: number, dist: number, label: string, vif: boolean) => {
    let ok = 0, ph = 1, T = 1.9; ui.text(label + ' <kbd>E</kbd>'); press = false; serie = 0; while (ok < need) {
      const dt = await g.frame(); ph -= dt / T; ui.set(Math.max(0, ph)); if (g.fast && ph < .03) press = true
      if (press && !hit) {
        press = false; hit = true; const net = ph < .075 || ph > .97, bon = ph < .17 || ph > .93; ui.hit(bon); if (bon) { ok++; serie++; record = Math.max(record, serie); vx = dist * (vif ? 1 + Math.min(.6, serie * .08) : 1); if (vif) T = Math.max(1.12, T * .925); g.audio.play('halage', { gain: .95, rate: .94 + serie * .02 + Math.random() * .06 }); g.audio.play('pierre', { gain: dist > .5 ? .55 : .2, at: .9, dur: 1.2 }); if (net) g.audio.play('or', { gain: .16, rate: 1 + serie * .08 }); ui.text(ok < need ? `${net ? 'Pile dessus' : 'Bien'} : ${ok} sur ${need}${serie > 2 ? `, série de ${serie}` : ''}` : 'Stop !') }
        else { rates++; serie = 0; if (vif) T = Math.min(1.9, T * 1.18); g.audio.play('boum', { gain: .2, rate: 1.7 }); ui.text(ph > .5 ? 'Trop tôt : attends le cercle' : 'Presque !') }
      }
      if (ph <= 0) { ph += 1; if (!hit && vif && ok) { rates++; serie = 0; T = Math.min(1.9, T * 1.12); ui.text('Un temps manqué ! Reprends le rythme') } hit = false } if (vx > .001) { const d = vx * Math.min(1, dt * 2.4); vx -= d; w.pull(d); men(Math.min(2.6, d / dt / .46)) } else men(0)
    }
    for (let i = 0; i < 30; i++) { const dt = await g.frame(), d = vx * Math.min(1, dt * 3); vx -= d; w.pull(d) } men(0)
  }
  await phase(3, .22, 'Tire !', false); await g.say('c7'); t.wet.visible = true; rates = record = 0; await phase(9, 1.2, 'Avec l’eau, et de plus en plus vite :', true); ui.end(); g.onFrame = null; p.hero.act = null; for (const k of K) removeEventListener(k, on); p.still = false; p.pos.x -= 2.2; t.men.forEach(m => { m.a.clip = 'clap'; m.a.rate = 1 })
  return { m: selon(rates, 0, 3), fait: `${rates ? `${rates} temps raté${rates > 1 ? 's' : ''}` : 'aucun temps raté'}, plus longue série : ${record}`, or: 'neuf temps de suite, sans une faute' }
}
