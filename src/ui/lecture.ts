import type { Game } from '../game'
import { Dessin, HAUT, LARGE } from '../story/dessin'
import { ECRITEAUX, type Ecriteau } from '../story/ecriteaux'
import { VISUELS } from '../story/visuels'
import { papyrus } from '../world/ecriteau'

/** Lecture d'un écriteau : un croquis animé en trois temps, une phrase chacun, une anecdote. */
export class Lecture {
  private e: Ecriteau | null = null; private c: HTMLCanvasElement; private d: Dessin; private temps = 0; private reste = 0; private seul = true; private fond?: HTMLCanvasElement; private dit!: HTMLElement; private pts: HTMLElement[] = []; private plus!: HTMLElement; private suite!: HTMLElement; private avant!: HTMLElement; private calme = matchMedia('(prefers-reduced-motion:reduce)')
  constructor(readonly g: Game, readonly o: HTMLElement) { this.c = document.createElement('canvas'); this.d = new Dessin(this.c.getContext('2d')!) }
  ouvre(e: Ecriteau) {
    this.e = e; this.temps = 0; this.seul = true; this.d.p = this.calme.matches ? 0 : -1; const f = document.createElement('div'), lus = this.g.save.lus ??= []; if (!lus.includes(e.id)) { lus.push(e.id); this.g.keep(); this.g.ui.refresh() } f.className = 'planchette'; f.innerHTML = `<header><h2>${e.titre}</h2><small>Écriteau ${lus.length} sur ${ECRITEAUX.length}</small></header><div class="dessin"></div><p class="dit" aria-live="polite"></p><aside><b>Le savais-tu ?</b> ${e.plus}</aside><nav></nav>`; this.o.replaceChildren(f); f.querySelector('.dessin')!.append(this.c); this.dit = f.querySelector('.dit')!; this.plus = f.querySelector('aside')!
    const n = f.querySelector('nav')!, B = (t: string, c: string, go: () => void) => { const b = document.createElement('button'); b.className = c; b.innerHTML = t; b.onclick = go; n.append(b); return b }; this.avant = B('<kbd>←</kbd>Avant', 'av', () => this.va(-1)); const p = document.createElement('div'); p.className = 'pts'; n.append(p); this.pts = [0, 1, 2].map(i => { const b = document.createElement('button'); b.setAttribute('aria-label', `Étape ${i + 1} sur 3`); b.innerHTML = '<i></i>'; b.onclick = () => { this.seul = false; this.au(i) }; p.append(b); return b }); this.suite = B('', 'plein', () => this.va(1)); const x = B('Fermer<kbd>Échap</kbd>', 'fermer', () => this.g.ui.toggle(null)); f.append(x); this.au(0)
  }
  private au(i: number) { this.temps = i; const t = this.e!.temps[i]; this.dit.textContent = t; this.dit.classList.remove('vient'); void this.dit.offsetWidth; this.dit.classList.add('vient'); this.reste = 2.6 + t.length * .062; this.pts.forEach((b, k) => b.classList.toggle('on', k <= i)); this.avant.style.visibility = i ? '' : 'hidden'; this.suite.innerHTML = i < 2 ? 'Suite <kbd>E</kbd>' : 'Continuer la visite <kbd>E</kbd>'; this.plus.classList.toggle('on', i === 2) }
  /** Passe au temps suivant ou précédent ; après le dernier, on repart en visite. */
  va(s: number) { if (!this.e) return; this.seul = false; const i = this.temps + s; if (i > 2) { this.g.ui.toggle(null); return } if (i < 0) return; this.g.audio.play('papier', { gain: .22, rate: 1.25 }); this.au(i) }
  ferme() { this.e = null }
  tick(dt: number) {
    if (!this.e) return; const d = this.d; d.t += dt; if (this.seul && this.temps < 2 && (this.reste -= dt) <= 0) this.au(this.temps + 1); const e = this.temps - d.p; d.p = this.calme.matches ? this.temps : d.p + Math.sign(e) * Math.min(Math.abs(e), dt * (Math.abs(e) > 1 ? 1.5 : .56))
    const k = Math.min(devicePixelRatio, 2), W = Math.round(this.c.clientWidth * k), H = Math.round(W * HAUT / LARGE); if (!W) return; if (this.c.width !== W || this.c.height !== H) { this.c.width = W; this.c.height = H } if (!this.fond || this.fond.width !== W) { this.fond = document.createElement('canvas'); this.fond.width = W; this.fond.height = H; papyrus(this.fond.getContext('2d')!, W, H) } const x = d.x; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.drawImage(this.fond, 0, 0); x.setTransform(W / LARGE, 0, 0, W / LARGE, 0, 0); x.lineJoin = x.lineCap = 'round'; VISUELS[this.e.visuel](d)
  }
}
