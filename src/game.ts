import * as THREE from 'three'
import { G } from './core/shade'
import { View, type Quality } from './core/view'
import { ready } from './core/assets'
import { Input } from './core/input'
import { Sound } from './core/audio'
import type { Scene } from './core/music'
import { World } from './world/world'
import { insideMood, applyMood, MOODS } from './world/sky'
import { SITES, type SiteId, type Stop } from './world/sites'
import { Interior, KING, COMPLEXES } from './world/interior'
import { Scarab } from './world/scarab'
import { Player, VUES, type Vue } from './world/player'
import { Dust, sandSheets } from './world/fx'
import { Beacon, Giants } from './world/marks'
import { Particules } from './world/particules'
import { clamp, lerp, smooth } from './world/noise'
import { UI, year } from './ui/ui'
import { Maps, type Pin } from './ui/map'
import lines from './story/lines.json'
import { MYSTERES } from './story/mysteres'
import { Ecriteaux } from './world/ecriteau'
import { Amulettes } from './world/amulette'
import { AMULETTES, CADEAUX, type Amulette } from './story/amulettes'
import { Courses } from './story/courses'
import type { Bilan } from './story/medailles'

export type V3 = [number, number, number]
export interface Save { step: string; sites: SiteId[]; dial: boolean; map: boolean; char?: boolean; sceaux?: string[]; lus?: string[]; /** Amulettes, médailles et records, pouvoirs reçus, époques déjà traversées. */ amulettes?: string[]; med?: Record<string, number>; rec?: Record<string, string>; souffle?: boolean; vol?: boolean; vus?: string[]; notes: string[]; stops: string[]; free: boolean }
const FRESH = (): Save => ({ step: 'prologue', sites: ['gizeh'], dial: false, map: false, notes: [], stops: [], free: false })
const read = <T,>(k: string, d: T): T => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) ?? '{}') } } catch { return d } }
const key = (id: SiteId, s: Stop) => id + s.year
export class Game {
  view: View; world: World; inner: Interior; khep = new Scarab(); player: Player; input: Input; audio = new Sound(); ui: UI; maps: Maps; dust = new Dust(1400); particules = new Particules(); sheets = sandSheets(); beacon = new Beacon(); giants = new Giants(); murs: Ecriteaux; amulettes: Amulettes; courses: Courses; private fige = 0; private taille = 0; portes = [new Beacon('vec3(.42,1.25,1.15)'), new Beacon('vec3(.42,1.25,1.15)')]
  save = read('akhet', FRESH()); opt = read('akhet-reglages', { quality: 'equilibree' as Quality, sens: 1, tout: .9, voix: 1, musique: .8, subs: true, vue: 'epaule' as Vue, perso: 0, flou: !matchMedia('(prefers-reduced-motion: reduce)').matches })
  target: THREE.Vector3 | null = null; targetName = ''; cine: { pos: THREE.Vector3; look: THREE.Vector3; roll?: number } | null = null; busy = false; fast = false; manual = false; dialHint = 'Suis d’abord Khep.'; scene: Scene | null = null; trail: [number, number][] = []; arrive: Stop | null = null; stuckable = true; talking = ''; onFrame: ((dt: number) => void) | null = null
  private waits: { f: () => boolean; r: () => void }[] = []; private frames: ((dt: number) => void)[] = []; time = 0; private acts: { p: THREE.Vector3; r: number; label: string; fn: () => void }[] = []; private tail: Promise<void> = Promise.resolve(); private skipLine = false; private eye = 1; private leg = 0; private seek = 0; private camPrev = new THREE.Vector3(); private place = ''; private wander = 0
  constructor(canvas: HTMLCanvasElement) {
    this.view = new View(canvas); this.world = new World(this.view); this.inner = new Interior(); this.input = new Input(canvas); this.player = new Player(this.world, this.inner, this.input, this.view.camera); this.maps = new Maps(this.world, this.player); this.ui = new UI(this); this.murs = new Ecriteaux(this.world, this.inner, this.player, id => !!this.save.lus?.includes(id)); this.amulettes = new Amulettes(this.world, this.inner, this.player, id => !!this.save.amulettes?.includes(id)); this.courses = new Courses(this); this.world.gene = (p, r) => this.murs.collide(p, r)
    this.world.hole = p => !this.player.char.on && this.inner.hole(this.world.site.id, this.world.stop.past, p); this.view.scene.add(this.inner.group, this.khep.group, this.dust.pts, this.particules.group, this.beacon.o, this.giants.group, ...this.portes.map(b => b.o)); this.world.outdoor.add(this.sheets.o); this.view.legers.push(this.sheets.o, this.dust.pts, this.particules.group, this.beacon.o); this.view.lourds.push(this.world.terrain.mesh, this.world.crowd.group, this.world.works.group)
    this.player.onStep = (k, run) => { this.audio.step(k, run); if (!this.cine) this.particules.pas(this.player.pos, this.player.vel, k === 'sable', run) }; this.player.onInside = v => { if (v) { insideMood(this.view); this.eye = .35 } else { applyMood(MOODS[this.world.stop.mood], this.view); this.eye = 3.2 } this.audio.echo(v ? .55 : 0) }
    this.player.onMur = e => this.escalade(e); this.player.onPlane = () => { this.audio.play('aile', { gain: .6, dur: 1.2 }); this.khep.joy(); if (!this.essor) { this.essor = true; if (this.quiet) void this.say('n_vol') } }
    this.input.onKey = c => this.press(c); this.input.onUnlock = () => { if (!this.ui.open && !this.cine && !this.busy) this.ui.toggle('pause') }; document.addEventListener('visibilitychange', () => { if (document.hidden && this.ui.open !== 'pause') this.audio.pause(true); else if (!document.hidden && this.ui.open !== 'pause') this.audio.pause(false) })
  }
  async load() { await Promise.all([this.world.crowd.load(), this.world.decor.load(), this.khep.load()]); await this.player.load(); await ready(); await Promise.all(['"IM Fell DW Pica"', '"IM Fell DW Pica SC"'].map(f => document.fonts.load('40px ' + f).catch(() => null))); this.applyOpt(); this.dons() }
  applyOpt() { const o = this.opt; if (this.view.quality !== o.quality) this.view.setQuality(o.quality); this.view.flou = o.flou; this.player.sens = o.sens; this.player.vue = o.vue; this.player.hero.pick(o.perso); Object.assign(this.audio.vol, { tout: o.tout, voix: o.voix, musique: o.musique }); this.audio.volumes(); localStorage.setItem('akhet-reglages', JSON.stringify(o)) }
  /** Passe à la vue suivante : épaule, recul, yeux. */
  view3() { this.opt.vue = VUES[(VUES.indexOf(this.opt.vue) + 1) % VUES.length]; this.applyOpt(); this.ui.toast({ epaule: 'Vue à l’épaule', recul: 'Vue en retrait', yeux: 'Par tes yeux' }[this.opt.vue]) }
  keep() { localStorage.setItem('akhet', JSON.stringify(this.save)) }
  reset() { this.save = FRESH(); this.keep(); this.dons(); this.ui.refresh() }
  get U() { return this.view.final.uniforms }

  // ---------- attente et mise en scène ----------
  until(f: () => boolean) { return new Promise<void>(r => this.waits.push({ f, r })) }
  wait(s: number) { const t = this.time + (this.fast ? s * .1 : s); return this.until(() => this.time >= t) }
  frame() { return new Promise<number>(r => this.frames.push(r)) }
  async tween(s: number, f: (k: number) => void) { if (this.fast) s *= .1; let t = 0; while (t < s) { t = Math.min(s, t + await this.frame()); f(smooth(0, 1, t / s)) } f(1) }
  fade(to: number, s = .8) { const a = this.U.fade.value; return this.tween(s, k => { this.U.fade.value = lerp(a, to, k) }) }
  /** Réplique : voix, sous-titres découpés, Khep s'anime. Les répliques se suivent sans se couper. */
  say(id: keyof typeof lines) { const p = this.tail.then(() => this.speak(id)); this.tail = p; return p }
  private async speak(id: keyof typeof lines) {
    const [who, text] = lines[id] as [string, string]; this.skipLine = false; let d = this.fast ? .1 : await this.audio.voice(id); if (!d) d = text.length * .066 + .8; const parts: string[] = []; for (const s of text.match(/[^.?!:]+[.?!:]+(?:\s|$)/g) ?? [text]) { const l = parts.length - 1; if (l >= 0 && (parts[l].length + s.length < 96 || s.length < 16)) parts[l] += s; else parts.push(s) }
    this.talking = who; const t0 = this.time; let acc = 0; for (const p of parts) { if (this.opt.subs) this.ui.say(who, p.trim()); acc += p.length / text.length; const end = t0 + d * acc; await this.until(() => this.time >= end || this.skipLine); if (this.skipLine) break } if (this.skipLine) this.audio.hush(); this.talking = ''; this.ui.unsay(); await this.wait(this.skipLine ? .05 : .28)
  }
  get quiet() { return !this.talking }
  goal(text: string | null, sub = '', to?: V3 | null, name = '') { this.ui.goal(text, sub); this.target = to ? new THREE.Vector3(...to) : null; this.targetName = name; this.leg = 0 }
  at(x: number, z: number, h = 1.2): V3 { return [x, this.world.ground(x, z, 1e9) + h, z] }
  near(p: V3 | THREE.Vector3, r: number) { const [x, z] = Array.isArray(p) ? [p[0], p[2]] : [p.x, p.z]; return Math.hypot(this.player.pos.x - x, this.player.pos.z - z) < r }
  action(label: string, p: V3, r: number) { return new Promise<void>(done => { const a = { p: new THREE.Vector3(...p), r, label, fn: () => { this.acts.splice(this.acts.indexOf(a), 1); done() } }; this.acts.push(a) }) }
  /** Vol de caméra : positions et points regardés, lissés. */
  async fly(pos: V3[], look: V3[], secs: number, o: { linear?: boolean } = {}) { const a = new THREE.CatmullRomCurve3(pos.map(p => new THREE.Vector3(...p)), false, 'centripetal'), b = new THREE.CatmullRomCurve3(look.map(p => new THREE.Vector3(...p)), false, 'centripetal'); this.cine ??= { pos: new THREE.Vector3(), look: new THREE.Vector3() }; const c = this.cine; let t = 0; const S = this.fast ? secs * .1 : secs; do { const u = t / S, k = o.linear ? u : smooth(0, 1, u) * .75 + u * .25; pos.length > 1 ? a.getPoint(k, c.pos) : c.pos.set(...pos[0]); look.length > 1 ? b.getPoint(k, c.look) : c.look.set(...look[0]); t += await this.frame() * this.hate } while (t < S && !this.skipFly) }
  skipFly = false
  eyes(): V3 { const p = this.player.pos, c = this.view.camera.position; if (this.player.outside && !this.cine && this.started && c.distanceTo(p) < 9) return [c.x, c.y, c.z]; return [p.x, p.y + 1.68, p.z] }
  gaze(d = 30): V3 { const e = this.eyes(), v = this.player.dir; return [e[0] + v.x * d, e[1] + v.y * d, e[2] + v.z * d] }
  discover(id: string) { if (this.save.notes.includes(id)) return; this.save.notes.push(id); this.keep(); this.ui.discover(id); this.audio.play('or', { gain: .55 }); this.khep.joy() }
  open(...y: number[]) { const id = this.world.site.id; for (const s of SITES[id].stops) if (y.includes(s.year) && !this.save.stops.includes(key(id, s))) this.save.stops.push(key(id, s)); this.keep() }
  stopOpen(s: Stop) { return this.save.free || s === this.world.stop || this.save.stops.includes(key(this.world.site.id, s)) }
  stop(id: SiteId, y: number) { return SITES[id].stops.find(s => s.year === y)! }
  where() { const s = this.world.stop; this.ui.where(this.world.site.name, s.past ? `${year(s.year)}, ${s.title.toLowerCase()}` : 'aujourd’hui') }
  /** Installe le visiteur quelque part, sans effet. */
  install(id: SiteId, y: number, at?: { x: number; z: number; yaw: number; y?: number }) { this.player.char.hide(); this.world.set(id, this.stop(id, y)); const s = at ?? SITES[id].spawn; this.player.put(s.x, s.z, s.yaw, at?.y); this.bring(); this.trail = []; this.where() }
  /** Entrées ouvertes au visiteur, sur la face nord, aujourd'hui seulement. */
  entrances() { return this.world.stop.past ? [] : COMPLEXES.filter(c => c.site === this.world.site.id).map(c => ({ name: { kheops: 'Entrée de Khéops', khephren: 'Entrée de Khéphren', rouge: 'Entrée de la pyramide rouge' }[c.id], p: new THREE.Vector3(...c.door), out: c.out })) }
  /** Khep appelle le char, ou en fait descendre. */
  chariot() {
    const p = this.player, c = p.char; if (c.on) { p.dismount(); return } if (p.inside) { this.ui.toast('Le char t’attend dehors'); return } if (!this.khep.awake) return; if (c.there && !c.coming && Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < 6) { this.monter(); return }
    if (p.air || p.pos.y > this.world.terrain.height(p.pos.x, p.pos.z) + 3 || !c.call(p.pos, p.yaw)) { this.ui.toast('Pas la place ici pour un attelage'); return } this.audio.play('henni', { gain: .5 }); this.khep.joy(); if (!this.save.char) { this.save.char = true; this.keep(); this.ui.refresh(); if (this.quiet) void this.say('n_char').then(() => this.discover('char')); else this.discover('char') }
  }
  private monter() { this.player.mount(); if (!this.monte) { this.monte = true; this.ui.toast('Z pour avancer, Q et D pour tourner, Maj pour le galop') } }
  private monte = false
  /** Trajet abrégé vers un lieu du plan : on y arrive à côté du char. */
  async hop(x: number, z: number, look: THREE.Vector3) {
    if (this.busy || this.cine || this.player.still) return; this.busy = true; const p = this.player; this.audio.play('galop', { gain: .5, dur: 2.2 }); await this.fade(1, .55); p.put(x, z, Math.atan2(-(look.x - x), -(look.z - z))); this.safe(); p.char.hide(); if (p.pos.y < this.world.terrain.height(p.pos.x, p.pos.z) + 3) p.char.call(p.pos, p.yaw); this.bring(); this.trail = []; await this.frame(); await this.frame(); await this.fade(0, .8); this.busy = false
  }
  /** Une épreuve est en cours : elle garde les commandes. */
  jeu = false; /** Épreuve relancée depuis le carnet. */ rejoue = false; /** Voyage dans le temps en cours. */ voyage = false
  /** Objets d'une épreuve, liés au lieu et à l'époque où on les a posés. */
  private poses: { o: THREE.Object3D; k: string }[] = []
  private ici() { return key(this.world.site.id, this.world.stop) }
  poser<T extends THREE.Object3D>(o: T) { this.poses.push({ o, k: this.ici() }); this.world.outdoor.add(o); return o }
  retirer(o: THREE.Object3D) { this.poses = this.poses.filter(p => p.o !== o); this.world.outdoor.remove(o) }
  async sceller(id: string, b?: Bilan) { if (b) { const M = this.save.med ??= {}, R = this.save.rec ??= {}; if (b.m >= (M[id] ?? 0)) { M[id] = b.m; R[id] = b.fait } } const m = MYSTERES.find(x => x.id === id)!, l = this.save.sceaux ??= []; if (!l.includes(id)) l.push(id); this.keep(); this.audio.play('or', { gain: .6 }); await this.ui.verdict(m, l.length, b) }

  // ---------- souffle, amulettes, escalade ----------
  /** Khep sait souffler sa lumière depuis la Grande Galerie. */
  get soufflant() { return !!this.save.souffle || this.save.dial }
  private onde = { t: 9, portee: 90 }; private repos = 0; private essor = false; private alt = -1; onSouffle: (() => void) | null = null
  /** Onde dorée : elle montre ce qui est caché autour. */
  souffle() {
    const p = this.player; if (!this.soufflant || this.repos > 0 || !this.khep.awake || p.still) return; this.repos = 1.6; const r = p.inside ? 34 : 95; this.onde = { t: 0, portee: r }; const k = this.khep.pos; G.uOnde.value.set(k.x, k.y, k.z, 0); this.khep.joy(); this.audio.play('or', { gain: .4, rate: .62 }); this.audio.play('temps', { gain: .16, rate: 1.7, dur: 1.4 }); this.onSouffle?.()
    if (this.onSouffle) return; const q = this.amulettes.proche(); if (!q) this.ui.toast(p.inside ? 'Rien de caché ici' : 'Rien de caché à cette époque'); else if (q.d < r) { this.amulettes.revele(p.pos, r); this.audio.play('or', { gain: .5, rate: 1 + .7 * (1 - q.d / r) }); this.ui.toast(`Une amulette, à ${Math.max(1, Math.round(q.d))} m`) } else this.ui.toast(q.d < 260 ? 'Quelque chose brille, un peu plus loin' : 'Rien tout près. Le carnet donne des indices')
  }
  private trouver(a: Amulette) {
    const l = this.save.amulettes ??= []; if (l.includes(a.id)) return; l.push(a.id); this.keep(); this.ui.amulette(a, l.length); this.audio.play('or', { gain: .8 }); this.audio.play('or', { gain: .4, rate: 1.5 }); this.khep.joy(); const c = CADEAUX.find(x => x[0] === l.length); this.dons(); if (l.length === 1) void this.say('n_amulette'); if (c) void (async () => { await this.wait(1.5); await this.say('n_cadeau'); void this.ui.card('Cadeau de Khep', c[1], c[2], 3.4) })()
  }
  /** Pouvoirs gagnés avec les amulettes. */
  dons() { const n = this.save.amulettes?.length ?? 0, d = this.player.don; d.course = n >= 4 ? 1.22 : 1; d.saut = n >= 8 ? 1.5 : 1; this.player.char.elan = n >= 12 ? 1.2 : 1; this.player.vol = !!this.save.vol }
  private escalade(e: 'debut' | 'sommet' | 'fin' | 'lisse' | 'friable') {
    if (e === 'debut') { this.ui.toast('Z pour monter, S pour descendre, C pour t’élancer'); if (!this.grimpe) { this.grimpe = true; if (this.quiet && !this.save.vol) void this.say('n_grimpe') } } else if (e === 'lisse') { if (this.time > this.glisse) { this.glisse = this.time + 9; if (this.quiet && this.save.step !== 'pierre') void this.say('n_lisse'); else this.ui.toast('Trop lisse : aucune prise') } } else if (e === 'friable') this.ui.toast('Trop friable : Djéser ne te porterait pas')
    else if (e === 'sommet') { this.audio.play('boum', { gain: .5 }); this.audio.play('or', { gain: .6 }); if (!this.save.vol) { this.save.vol = true; this.keep(); this.dons(); void this.say('n_sommet').then(() => this.ui.toast('Espace pour sauter, Espace en l’air pour planer')) } else this.ui.toast('Au sommet ! Espace, puis Espace en l’air pour planer') }
  }
  private grimpe = false; private glisse = 0
  /** Espace maintenu : les scènes filmées et les voyages vont plus vite. */
  get hate() { return this.started && !this.jeu && this.input.keys.has('Space') ? 4 : 1 }
  bring() { const e = this.player.pos, d = this.player.dir; this.khep.warp(new THREE.Vector3(e.x + d.x * 2 - d.z * .8, e.y + 1.75, e.z + d.z * 2 + d.x * .8)) }

  // ---------- voyages ----------
  async askTime(s: Stop) {
    if (this.busy) return; this.busy = true; const p = this.player, gz = this.world.site.id === 'gizeh', king = p.inside && p.place === 'Chambre du roi' && gz && s.year === -2570, from = this.world.stop.year; p.still = true; if (p.char.on) p.dismount(); p.char.hide(); this.khep.joy(); this.audio.play('temps', { gain: .9 }); const n = this.ui.count(); this.beacon.o.visible = false
    if (king) { // le lieu ne bouge pas, les murs s'effacent
      const u = this.U, x = p.pos.x, z = p.pos.z, yaw = p.yaw; await this.tween(2.4, k => { u.storm.value = k * .55; u.flash.value = k * k * 1.6; this.eye = 1 + k * 5; n.set(lerp(from, s.year, k * .5), 'à rebours') }); this.world.set('gizeh', s); p.put(clamp(x, -.05, 7.4), clamp(z, 9.4, 13.8), yaw, KING.y); p.pos.y = this.world.pyramids[0].state.level; this.bring(); this.eye = 6; await this.frame(); await this.frame(); this.audio.play('boum', { gain: .8 }); await this.tween(2.6, k => { u.storm.value = .55 * (1 - k); u.flash.value = 1.6 * (1 - k) ** 2; n.set(lerp(from, s.year, .5 + k * .5), s.title) })
    } else {
      const high = p.pos.y > this.world.terrain.height(p.pos.x, p.pos.z) + 5; if (p.inside || high) { await this.fade(1, .5); const q = p.inside ? this.inner.cur.out : this.world.site.spawn; p.put(q.x, q.z, q.yaw); this.bring(); await this.fade(0, .5) }
      this.voyage = true; const u = this.U, V = this.save.vus ??= [], vu = V.includes(key(this.world.site.id, s)), S = this.fast ? 1.2 : vu ? 3.6 : 8.5; if (!vu) V.push(key(this.world.site.id, s)); await this.tween(.7, k => { u.storm.value = k * .45; this.khep.power = 1 + k * 3 }); await this.world.travel(s, S, t => { n.set(lerp(from, s.year, smooth(.02, .97, t)), t > .5 ? s.title : ''); u.storm.value = .45 * (1 - smooth(0, .2, t)) + .75 * smooth(.88, 1, t); u.flash.value = smooth(.93, 1, t) * .5; this.view.sunVisible = .3 }, async () => await this.frame() * this.hate)
      this.view.sunVisible = 1; this.safe(); this.audio.play('boum', { gain: .7 }); await this.tween(1.6, k => { u.storm.value = .75 * (1 - k); u.flash.value = .5 * (1 - k); this.khep.power = 4 - 3 * k })
    }
    this.voyage = false; n.end(); p.still = false; this.trail = []; this.busy = false; this.where()
  }
  /** Évite de réapparaître dans une pierre. */
  safe() { const p = this.player.pos; for (let i = 0; i < 4; i++) this.world.collide(p, .5); p.y = this.world.ground(p.x, p.z, 1e9); this.player.vel.set(0, 0, 0) }
  async askTravel(id: SiteId) {
    if (this.busy || id === this.world.site.id || !this.save.sites.includes(id)) return; this.busy = true; if (this.ui.open !== 'carte') this.ui.toggle('carte'); this.ui.tabMap('vallee'); const r = this.maps.route = { from: this.world.site.id, to: id, t: 0 }; this.audio.play('temps', { gain: .35, rate: 1.2 }); await this.tween(this.save.vus?.includes('m' + id) ? 1.6 : 3.4, k => { r.t = k }); if (!this.save.vus?.includes('m' + id)) (this.save.vus ??= []).push('m' + id); this.U.fade.value = 1; await this.frame(); const st = this.arrive ?? SITES[id].stops[SITES[id].stops.length - 1]; this.arrive = null; this.install(id, st.year); this.maps.route = null; await this.frame(); await this.frame(); this.ui.toggle(null); this.audio.play('boum', { gain: .6 }); void this.fade(0, 1.6); this.busy = false; await this.ui.card(st.past ? year(st.year) : 'Aujourd’hui', this.world.site.name, st.note, 3)
  }
  unstick() { const p = this.player; if (p.inside) { const R = this.inner.cur.route; let b = R[0], d = 1e9; for (const r of R) { const e = Math.hypot(r[0] - p.pos.x, r[1] - p.pos.y, r[2] - p.pos.z); if (e < d) { d = e; b = r } } p.putInside(b[0], b[1], b[2], p.yaw) } else { const s = this.world.site.spawn; p.put(s.x, s.z, s.yaw) } this.bring() }
  pins(): Pin[] { const o: Pin[] = []; if (this.target) o.push({ x: this.target.x, z: this.target.z, name: this.targetName || 'Ton objectif' }); if (this.world.site.id === 'gizeh') { if (!this.world.stop.past || this.world.stop.year === -2500) o.push({ x: 330, z: 432, name: 'Le Sphinx' }); if (this.world.stop.past) o.push({ x: 540, z: 240, name: 'Le port' }) } const co = this.courses.ici(); if (co) o.push({ x: co.portes[0][0], z: co.portes[0][1], name: 'Course de char' }); for (const e of this.entrances()) o.push({ x: e.p.x, z: e.p.z - 4, name: e.name, porte: e.out }); return this.target ? o.filter((p, i) => !i || Math.hypot(p.x - o[0].x, p.z - o[0].z) > 60) : o }

  // ---------- clavier ----------
  private press(c: string) {
    const u = this.ui; if (c === 'Enter' && !u.open && this.talking) { this.skipLine = true; return } if (this.jeu) { if (c === 'Escape' && !u.open && !this.input.locked) u.toggle('pause'); else if (c === 'Escape' && u.open) u.toggle(null); return } if (c === 'Space' && this.cine) { if (this.talking) this.skipLine = true; return } if (c === 'Escape') { if (u.open) u.toggle(null); else if (!this.cine && !this.busy && !this.input.locked && this.started) u.toggle('pause'); return } if (u.open === 'cadran') { if (c === 'ArrowLeft' || c === 'KeyA') u.turn(-1); if (c === 'ArrowRight' || c === 'KeyD') u.turn(1); if (c === 'KeyE' || c === 'Enter') u.go(); if (c === 'KeyT') u.toggle(null); return }
    if (u.open === 'ecriteau') { if (c === 'ArrowLeft' || c === 'KeyA') u.lecture.va(-1); if (['ArrowRight', 'KeyD', 'KeyE', 'Enter', 'Space'].includes(c)) u.lecture.va(1); return }
    if (this.busy || this.cine || !this.started) return; if (c === 'KeyT' && this.save.dial) u.toggle('cadran'); if (c === 'KeyM' && this.save.map) u.toggle('carte'); if ((c === 'KeyJ' || c === 'Tab') && (this.save.notes.length || this.save.lus?.length)) u.toggle('carnet'); if (u.open) return; if (c === 'KeyE') this.current?.fn(); if (c === 'KeyF') this.souffle(); if (c === 'KeyV') this.view3(); if (c === 'Space') this.player.jump(); if (c === 'KeyC') this.player.duck(); if (c === 'KeyH' && !this.player.still) this.chariot()
  }
  started = false; private current: { fn: () => void; label: string } | null = null

  // ---------- boucle ----------
  private lights() {
    let n = 0; const L = (p: THREE.Vector3, r: number, c: V3) => { G.uLightP.value[n].set(p.x, p.y, p.z, r); G.uLightC.value[n].setRGB(...c); n++ }, f = .9 + .1 * Math.sin(this.time * 13) + .05 * Math.sin(this.time * 29.7), pl = this.player, inside = pl.inside && !this.cine
    if (inside) { const k = pl.torchOn; this.dim = lerp(this.dim, 1 / (1 + this.inner.glare(pl.torch) * 1.6), .05); const e = f * k * this.dim; L(pl.torch, 17, [9.2 * e, 6.7 * e, 4.6 * e]); const c = this.view.spotCam; c.position.copy(pl.torch); c.quaternion.copy(this.view.camera.quaternion); c.updateMatrixWorld(); const d = pl.dir; G.uSpot.value.set(d.x, d.y, d.z, .6) }
    const s = this.khep.sun(new THREE.Vector3()), kp = this.khep.power * (this.khep.awake ? 1 : .4); L(s, pl.inside ? 13 : 7, pl.inside ? [4.6 * kp, 3.1 * kp, 1.5 * kp] : [5 * kp, 3 * kp, 1.2 * kp]); if (inside && pl.outside) { const c = this.view.camera.position, e = 1.1 * this.dim; L(new THREE.Vector3(c.x, c.y + .1, c.z), 5, [1.2 * e, 1.1 * e, e]) } G.uLightB.value = pl.inside ? n : 6; if (pl.inside) for (const l of this.inner.lamps(pl.pos, 6 - n)) { const w = this.inner.power(l); L(l.p, l.r, [l.c[0] * w, l.c[1] * w, l.c[2] * w]) } if (!pl.inside) for (const p of this.world.works.fires(pl.pos)) L(p, 9, [14 * f, 6 * f, 2 * f]); G.uLightN.value = n
  }
  private dim = 1
  private march(dx: number, dz: number, far: number) { const p = this.player.pos, l = Math.hypot(dx, dz) || 1; let q = this.inner.at(p.x, p.y, p.z, 0), x = p.x, z = p.z, y = q?.y ?? p.y, h = q?.h ?? 1.5; for (let s = .25; s <= far; s += .25) { const u = p.x + dx / l * s, v = p.z + dz / l * s, a = this.inner.at(u, y, v, .2); if (!a) break; x = u; z = v; y = a.y; h = a.h } return new THREE.Vector3(x, y + Math.min(h * .62, 1.5), z) }
  private guide(dt: number) {
    const k = this.khep, p = this.player, c = this.view.camera.position; if (!k.awake) { k.update(dt, p.inside, -1e9); return } k.look.copy(c)
    if (this.cine) { const d = this.cine.look.clone().sub(this.cine.pos).normalize(), r = new THREE.Vector3(-d.z, 0, d.x).normalize(); k.pos.add(c.clone().sub(this.camPrev)); k.goal.copy(c).addScaledVector(d, 2.5).addScaledVector(r, 1.15).add(new THREE.Vector3(0, -.55, 0)); if (k.pos.distanceTo(c) > 9) k.warp(k.goal) }
    else {
      const d = p.dir; k.pos.addScaledVector(p.vel, dt * .85); let lead: [number, number, number] | null = null
      if (p.plane) { k.goal.set(p.pos.x - Math.sin(p.yaw) * .1, p.pos.y + 2.2, p.pos.z - Math.cos(p.yaw) * .1); k.pos.lerp(k.goal, 1 - Math.exp(-dt * 14)); k.vel.set(0, 0, 0) } else if (p.inside) { const ROUTE = this.inner.cur.route, main = this.inner.cur.id === 'kheops'; while (main && this.leg < ROUTE.length - 1 && (Math.hypot(ROUTE[this.leg][0] - p.pos.x, ROUTE[this.leg][2] - p.pos.z) < 1.3 || ROUTE[this.leg][2] < p.pos.z - .4 && this.leg < 12)) this.leg++; const w = ROUTE[Math.min(this.leg, ROUTE.length - 1)]; if (main && this.target && this.quiet) lead = [w[0] - p.pos.x, w[2] - p.pos.z, 2.8]; const dir = lead ?? [d.x - d.z * .28, d.z + d.x * .28, 1.9]; k.goal.copy(this.march(dir[0], dir[1], dir[2])) }
      else { if (this.target && this.quiet) { const tx = this.target.x - p.pos.x, tz = this.target.z - p.pos.z, l = Math.hypot(tx, tz); if (l > 7) lead = [tx / l, tz / l, Math.min(l * .5, 5.5)] } if (lead) { const x = p.pos.x + lead[0] * lead[2] - lead[1] * .6, z = p.pos.z + lead[1] * lead[2] + lead[0] * .6; k.goal.set(x, Math.max(this.world.ground(x, z, p.pos.y + 1), p.pos.y - 1.5) + 1.9 + .25 * Math.sin(this.time * .9), z) } else { const f = Math.hypot(d.x, d.z) || 1, a = d.x / f, b = d.z / f, s = this.talking === 'khep' ? .55 : .95; if (p.char.on) k.goal.set(p.pos.x + a * 3.4 - b * 1.9, p.pos.y + 2.5 + .12 * Math.sin(this.time * 2), p.pos.z + b * 3.4 + a * 1.9); else k.goal.set(p.pos.x + a * 1.9 - b * s, c.y + clamp(d.y, -.5, .6) * 1.7 - .06, p.pos.z + b * 1.9 + a * s) } }
      if (k.pos.distanceTo(p.pos) > 22) k.warp(k.goal.clone().add(new THREE.Vector3(0, 1.4, 0)))
    }
    this.camPrev.copy(c); const fl = p.inside ? p.pos.y - 3 : this.world.ground(k.pos.x, k.pos.z, k.pos.y); k.talking = this.talking === 'khep'; k.update(dt, p.inside, fl); this.wander += dt
  }
  /** Lieux qui enrichissent le carnet, hors du fil principal. */
  private explore() {
    if (this.busy || this.cine || !this.started || !this.khep.awake) return; const p = this.player, s = this.world.site.id, st = this.world.stop, has = (n: string) => this.save.notes.includes(n); const find = (n: string, l: keyof typeof lines) => { if (!has(n) && this.quiet) { this.discover(n); void this.say(l) } }
    if (p.inside) { if (p.place === 'Chambre de la reine') find('reine', 'n_reine'); if (p.place === 'Chambre souterraine') find('fond', 'n_fond'); if (p.place === 'Chambre de Khéphren') find('belzoni', 'n_belzoni'); if (p.place === 'Première antichambre' || p.place === 'Seconde antichambre') find('rouge', 'n_rouge') } else if (s === 'gizeh') { if (this.near([330, 0, 432], 78) && (!st.past || st.year === -2500)) find('sphinx', 'n_sphinx'); if (st.past && st.works && p.pos.x > 440 && p.pos.y < -34) find('port', 'n_port') }
  }
  private ambiance() {
    const p = this.player, w = this.world, a = this.audio; if (!a.ctx) return; const paused = this.ui.open === 'pause'; a.loop('vent', p.inside ? .03 : p.plane ? .62 : .27 + .2 * smooth(20, 120, p.pos.y)); a.loop('torche', p.inside ? .30 : 0); a.loop('chantier', !p.inside && w.works.key ? (w.works.key === 'fete' ? .18 : .42) : 0); a.loop('galop', !p.inside && p.char.there ? smooth(1.5, 14, Math.abs(p.char.v)) * (p.char.on ? .55 : .3) : 0); a.loop('aile', this.khep.awake && !this.cine ? p.plane ? .5 : .05 : 0)
    const s: Scene = this.scene ?? (p.inside ? 'profond' : w.works.key && w.works.key !== 'fete' ? 'chantier' : w.stop.past ? 'grandeur' : 'desert'); if (!paused) { a.music.set(s); a.music.update() }
  }
  /** Actions du char, une fois celles du récit passées. */
  private montoir() {
    const p = this.player, c = p.char; if (c.on && (p.still || p.inside || this.cine)) p.dismount(); if (this.cine || this.ui.open || this.busy || !this.started) return; if (c.on) { const a = this.current; if (a) this.current = { label: a.label, fn: () => { p.dismount(); a.fn() } }; else if (Math.abs(c.v) < 3.5) this.current = { label: this.entrances().some(e => Math.hypot(e.p.x - p.pos.x, e.p.z - p.pos.z) < 26) ? 'Descendre pour entrer' : 'Descendre du char', fn: () => p.dismount() } } else if (!this.current && c.there && !p.inside && !p.still) { const d = c.dir, t = clamp((p.pos.x - c.pos.x) * d.x + (p.pos.z - c.pos.z) * d.z, 0, 2.6); if (Math.hypot(p.pos.x - c.pos.x - d.x * t, p.pos.z - c.pos.z - d.z * t) < 2.6) this.current = { label: 'Monter dans le char', fn: () => this.monter() } }
  }
  private depth() { const h = Math.round(this.player.pos.y - this.inner.cur.base); return h ? `${Math.abs(h)} m ${h < 0 ? 'sous' : 'au-dessus de'} la base` : 'au niveau de la base' }
  step(raw: number) {
    const pause = this.ui.open === 'pause', dt = pause ? 0 : Math.min(raw, .05), p = this.player, cam = this.view.camera; this.time += dt; if (!pause) { const f = this.frames; this.frames = []; f.forEach(r => r(dt)); this.waits = this.waits.filter(w => { if (w.f()) { w.r(); return false } return true }) }
    G.uTime.value += dt; if (this.ctxPaused !== pause) { this.ctxPaused = pause; this.audio.pause(pause) }
    p.frozen = !!this.ui.open || !!this.cine || !this.started || p.frozenBy
    if (this.cine) { cam.position.copy(this.cine.pos); cam.lookAt(this.cine.look); cam.updateMatrixWorld(); p.hand.visible = false; p.body(dt); this.filmed = true } else if (dt) { if (this.filmed) { this.filmed = false; if (this.started && cam.position.distanceTo(p.pos) < 12) p.resume() } p.update(dt) } { const h = p.hero.group, c = this.cine; h.visible = this.started && (c ? Math.hypot(cam.position.x - p.pos.x, cam.position.z - p.pos.z) > .9 : !p.hero.near) } this.onFrame?.(dt)
    if (p.place !== this.place && !this.cine) { this.place = p.place; if (p.inside) this.ui.where(p.place, this.depth()); else this.where() }
    { const n = p.mur ? Math.round(p.mur.altitude) : p.plane ? Math.round(p.pos.y - this.world.terrain.height(p.pos.x, p.pos.z)) : -1; if (n !== this.alt) { this.alt = n; if (n < 0) { if (!p.inside) this.where() } else this.ui.where(p.mur ? 'Escalade' : 'En vol', `${n} m`) } }
    this.murs.update(this.time, cam.position, this.busy || !this.started); this.repos -= dt; { const o = this.onde; o.t += dt; const v = o.portee > 50 ? 42 : 15; G.uOnde.value.w = o.t * v; G.uOndeK.value = Math.max(0, 1 - o.t * v / (o.portee * 1.25)) ** .7 } { const a = this.amulettes.update(dt, this.time, this.busy || !!this.cine || !this.started || !this.khep.awake); if (a) this.trouver(a) } this.courses.update(this.time)
    // actions à portée
    this.current = null; if (!this.cine && !this.ui.open && !this.busy && this.started) { let b = 1e9; for (const a of this.acts) { const d = Math.hypot(a.p.x - p.pos.x, a.p.z - p.pos.z); if (d < a.r && d < b) { b = d; this.current = a } } const co = !this.current && !p.still ? this.courses.proche() : null; if (co) this.current = { label: 'Lancer la course : ' + co.nom.toLowerCase(), fn: () => void this.courses.lancer(co) }; const e = !this.current && !this.jeu && !p.still && !p.mur && !this.courses.cours ? this.murs.proche(p.inside ? 1.75 : p.char.on ? 5 : 3) : null; if (e) this.current = { label: 'Lire l’écriteau', fn: () => this.ui.lire(e) } } this.montoir(); this.ui.act(this.current?.label ?? null)
    if ((this.seek -= dt) < 0) { this.seek = .4; this.explore(); if (!this.save.lus && this.quiet && !this.busy && !this.cine && !this.jeu && this.khep.awake && this.murs.proche(9)) { this.save.lus = []; this.keep(); void this.say('n_ecriteau') } this.maps.murs = this.murs.dehorsIci().map(e => ({ x: e.x, z: e.z, lu: !!this.save.lus?.includes(e.id) })); this.inner.scene(this.world.site.id, this.world.stop.past, cam.position); const l = this.trail[this.trail.length - 1], q = p.pos; if (!p.inside && (!l || Math.hypot(l[0] - q.x, l[1] - q.z) > 9)) { this.trail.push([q.x, q.z]); if (this.trail.length > 700) this.trail.shift() } }
    if (this.poses.length) { const k = this.ici(); for (const p of this.poses) p.o.visible = p.k === k }
    this.guide(dt); this.eye = lerp(this.eye, 1, 1 - Math.exp(-dt * .9)); this.U.eye.value = this.eye; this.U.bars.value = lerp(this.U.bars.value, this.cine && this.started && !this.jeu ? 1 : 0, 1 - Math.exp(-dt * 4))
    const c = cam.position; this.dust.u.uC.value.copy(c); this.sheets.u.uC.value.copy(c); if (!p.inside) { this.sheets.u.uGr.value = this.world.terrain.height(c.x, c.z); this.sheets.u.uAmt.value = c.y - this.sheets.u.uGr.value > 20 ? 0 : 1 } this.lights(); this.particules.update(dt, this); this.beacon.update(dt, this.target && !p.inside && !this.cine && !this.busy ? this.beaconAt() : null, c); if (!p.inside) this.world.update(dt, cam); if (dt && !p.inside && !p.char.on) p.char.update(dt); { const E = this.started && !this.cine && !this.busy && !p.inside ? this.entrances() : []; this.portes.forEach((b, i) => b.update(dt, E[i] ? E[i].p : null, c)); this.ui.doors(E) } this.ambiance(); this.ui.show(this.started && !this.cine && !this.busy); this.ui.tick(dt, this.cine || this.busy || p.inside ? null : this.target, this.targetName); /* la scène se fige derrière un écriteau ouvert */ const taille = innerWidth * 1e5 + innerHeight; if (this.ui.open !== 'ecriteau' || taille !== this.taille) { this.fige = 0; this.taille = taille } else this.fige += raw; { const h = p.char.on; this.view.corps.set(p.pos.x + (h ? p.char.dir.x * .8 : 0), p.pos.y + (h ? 1 : .95), p.pos.z + (h ? p.char.dir.z * .8 : 0), h ? 3 : 1.15) } if (this.fige < .8) this.view.render(c, raw); this.input.flush()
  }
  private filmed = false; private ctxPaused = false; private beaconAt() { const t = this.target!; return new THREE.Vector3(t.x, t.y - 1.3, t.z) }
}
