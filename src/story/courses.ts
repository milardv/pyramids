import * as THREE from 'three'
import type { Game } from '../game'
import type { SiteId } from '../world/sites'
import { G, COMMON } from '../core/shade'
import { clamp } from '../world/noise'
import { METAUX, selon } from './medailles'

/** Course de char : un départ, des portes à franchir dans l'ordre, deux temps à battre. */
export interface Course { id: string; nom: string; site: SiteId; or: number; argent: number; portes: [number, number][] }
export const COURSES: Course[] = [
  { id: 'rois', nom: 'Le tour des rois', site: 'gizeh', or: 82, argent: 100, portes: [[128, -172], [40, -176], [-60, -160], [-150, -150], [-300, -150], [-440, -120], [-478, 0], [-480, 160], [-486, 330], [-452, 470], [-330, 500], [-200, 470], [-90, 330], [-20, 190], [90, 172], [148, 90], [146, -20], [150, -130]] },
  { id: 'marches', nom: 'L’escalier du ciel', site: 'saqqarah', or: 38, argent: 50, portes: [[60, 190], [96, 120], [92, 30], [96, -60], [60, -120], [-20, -132], [-90, -100], [-104, -10], [-92, 80], [-50, 140], [-10, 160], [28, 215], [84, 222]] },
  { id: 'erreur', nom: 'La route de Snéfrou', site: 'dahchour', or: 78, argent: 98, portes: [[40, 850], [-20, 740], [30, 620], [-40, 500], [-110, 380], [-40, 250], [40, 130], [-30, 0], [-110, -120], [-30, -250], [50, -380], [-20, -510], [-100, -640], [-30, -760], [-70, -850]] },
]
/** Arche de lumière plantée dans le sable. */
function arche(c: string) {
  const s = new THREE.Shape(), w = 5.2, h = 4.6, e = .34; s.moveTo(-w, 0); s.lineTo(-w, h); s.absarc(0, h, w, Math.PI, 0, true); s.lineTo(w, 0); s.lineTo(w - e, 0); s.lineTo(w - e, h); s.absarc(0, h, w - e, 0, Math.PI, false); s.lineTo(-w + e, 0); const k = { value: 0 }
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: COMMON + `uniform float k; varying vec3 p; void main(){ float n=texture2D(uNoise,vec2(p.x*.05,p.y*.05-uTime*.09)).r, r=length(vec2(p.x,max(p.y-${h.toFixed(1)},0.))); float bord=smoothstep(${(w - .75).toFixed(2)},${(w - .1).toFixed(2)},max(abs(p.x)*step(p.y,${h.toFixed(1)}),r)); gl_FragColor=vec4(${c}*(bord*1.5+.13*n*step(bord,.01))*k,1.); }` }); m.uniforms = { ...G, k } as Record<string, THREE.IUniform>
  const o = new THREE.Group(), voile = new THREE.Shape(); voile.moveTo(-w, 0); voile.lineTo(-w, h); voile.absarc(0, h, w, Math.PI, 0, true); voile.lineTo(w, 0); for (const f of [s, voile]) { const q = new THREE.Mesh(new THREE.ShapeGeometry(f, 24), m); q.renderOrder = 76; o.add(q) } return { o, k }
}
/** Portes affichées pendant la course, et départ visible de loin le reste du temps. */
export class Courses {
  private a = arche('vec3(2.4,1.25,.34)'); private b = arche('vec3(.95,.52,.20)'); private d = arche('vec3(.30,1.15,1.05)'); cours: Course | null = null; n = 0; t = 0; private temps = document.createElement('div')
  constructor(readonly g: Game) { for (const x of [this.a, this.b, this.d]) { x.o.visible = false; g.world.outdoor.add(x.o) } this.temps.className = 'chrono ombre fade'; g.ui.root.append(this.temps) }
  ici() { return this.g.world.stop.past ? null : COURSES.find(c => c.site === this.g.world.site.id) ?? null }
  private cap(c: Course, i: number) { const P = c.portes, a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; return Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) }
  private pose(x: { o: THREE.Group; k: { value: number } }, c: Course, i: number, k: number) { const p = c.portes[i]; x.o.visible = !!p; if (!p) return; x.o.position.set(p[0], this.g.world.terrain.height(...p) - .3, p[1]); x.o.rotation.y = this.cap(c, i); x.k.value = k }
  update(t: number) {
    const g = this.g, c = this.ici(), libre = !!c && !g.cine && !g.busy && !g.jeu && g.khep.awake && g.started && !g.player.inside; if (this.cours) { const p = .85 + .15 * Math.sin(t * 6); this.pose(this.a, this.cours, this.n, p); this.pose(this.b, this.cours, this.n + 1, .8); this.d.o.visible = false; return }
    this.a.o.visible = this.b.o.visible = false; if (libre) this.pose(this.d, c!, 0, .75 + .1 * Math.sin(t * 2)); else this.d.o.visible = false
  }
  /** Départ à portée de main. */
  proche() { const c = this.ici(); return c && !this.cours && this.g.near([c.portes[0][0], 0, c.portes[0][1]], 9) ? c : null }
  /** Du compte à rebours à l'arrivée. */
  async lancer(c: Course) {
    const g = this.g, p = g.player, but = { t: g.target, n: g.targetName }; if (this.cours || g.busy) return; g.busy = true; await g.fade(1, .35); if (p.char.on) p.dismount(); const [x, z] = c.portes[0], y = this.cap(c, 0); p.put(x + Math.sin(y) * 9, z + Math.cos(y) * 9, y); p.char.put(p.pos.x, p.pos.z, y); p.mount(); g.bring(); this.cours = c; this.n = 0; this.t = 0; g.ui.course(true); p.frozenBy = true; g.busy = false; await g.fade(0, .35)
    this.temps.classList.add('on'); this.temps.innerHTML = `<b>${c.nom}</b><small>Or : ${c.or} s. Argent : ${c.argent} s</small>`; if (!g.save.rec?.['c-' + c.id] && g.quiet) void g.say('n_course'); for (const s of ['Trois', 'Deux', 'Un']) { g.ui.toast(s); g.audio.play('dalle', { gain: .6, rate: 1.1 }); await g.wait(.75) } g.ui.toast('Partez !'); g.audio.play('boum', { gain: .7, rate: 1.3 }); g.audio.play('henni', { gain: .35 }); p.frozenBy = false
    let fini = false; const pos = p.char.pos, av = pos.clone(), num = () => `<b>${this.t.toFixed(1)} s</b><small>${this.n} sur ${c.portes.length} portes</small>`; while (p.char.on && this.t < c.argent * 2.2 && g.world.site.id === c.site && !g.world.stop.past) {
      const dt = await g.frame(); this.t += dt; const [a, b] = c.portes[this.n]; g.target = new THREE.Vector3(a, g.world.terrain.height(a, b) + 4, b); g.targetName = ''; const yaw = this.cap(c, this.n), fx = -Math.sin(yaw), fz = -Math.cos(yaw), s0 = (av.x - a) * fx + (av.z - b) * fz, s1 = (pos.x - a) * fx + (pos.z - b) * fz, l = Math.abs((pos.x - a) * -fz + (pos.z - b) * fx); av.copy(pos); this.temps.innerHTML = num()
      if (l < 6 && (s0 < 0 && s1 >= 0 || Math.abs(s1) < 1.6)) { this.n++; g.audio.play('or', { gain: .4, rate: .8 + .7 * this.n / c.portes.length }); g.khep.joy(); for (let i = 0; i < 16; i++) p.char.dust.add(pos.x + (Math.random() - .5) * 3, pos.y + .3, pos.z + (Math.random() - .5) * 3, (Math.random() - .5) * 6, 2, (Math.random() - .5) * 6); if (this.n >= c.portes.length) { fini = true; break } }
    }
    this.cours = null; g.ui.course(false); g.target = but.t; g.targetName = but.n; setTimeout(() => this.temps.classList.remove('on'), fini ? 5000 : 600); if (!fini) { g.ui.toast('Course abandonnée'); return } const m = selon(this.t, c.or, c.argent), rec = +(g.save.rec?.['c-' + c.id] ?? 1e9), mieux = this.t < rec
    if (mieux) { (g.save.rec ??= {})['c-' + c.id] = this.t.toFixed(1); (g.save.med ??= {})['c-' + c.id] = m; g.keep() } this.temps.innerHTML = `<b>${this.t.toFixed(1)} s</b><small>${METAUX[m]}${mieux ? rec < 1e8 ? `. Record battu de ${(rec - this.t).toFixed(1)} s` : '' : `. Ton record : ${rec} s`}</small>`; g.audio.play('or', { gain: .8 }); g.audio.play('temps', { gain: .25, rate: 1.5 }); g.ui.toast(m === 3 ? 'Médaille d’or !' : m === 2 ? `Argent, à ${clamp(this.t - c.or, 0, 999).toFixed(1)} s de l’or` : `Cuivre, à ${(this.t - c.argent).toFixed(1)} s de l’argent`)
  }
}
