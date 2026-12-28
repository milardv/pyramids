/** Musique écrite en temps réel : mode hijaz sur ré, bourdon, oud, flûte, tambour. Elle suit la scène. */
export type Scene = 'silence' | 'mystere' | 'desert' | 'profond' | 'chantier' | 'grandeur'
const HIJAZ = [0, 1, 4, 5, 7, 8, 10]
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12)
const deg = (d: number, base = 50) => { const o = Math.floor(d / 7); return base + o * 12 + HIJAZ[d - o * 7] }
const SET: Record<Scene, { drone: number; oud: number; ney: number; drum: number; pad: number; bpm: number; choir: number }> = {
  silence: { drone: 0, oud: 0, ney: 0, drum: 0, pad: 0, bpm: 60, choir: 0 },
  mystere: { drone: .5, oud: .55, ney: .35, drum: .12, pad: .35, bpm: 66, choir: 0 },
  desert: { drone: .32, oud: .5, ney: .6, drum: .30, pad: .22, bpm: 78, choir: 0 },
  profond: { drone: .75, oud: .20, ney: .0, drum: .0, pad: .5, bpm: 52, choir: .25 },
  chantier: { drone: .32, oud: .6, ney: .4, drum: .9, pad: .15, bpm: 96, choir: .15 },
  grandeur: { drone: .6, oud: .4, ney: .6, drum: .75, pad: .8, bpm: 72, choir: .8 },
}
export class Music {
  scene: Scene = 'silence'; private out: GainNode; private dk: GainNode; private rev: GainNode; private next = 0; private beat = 0; private plucks = new Map<number, AudioBuffer>(); private dum!: AudioBuffer; private tek!: AudioBuffer; private dg: GainNode; private pg: GainNode; private cg: GainNode; private pads: { o: OscillatorNode; k: number }[] = []; private cur = { ...SET.silence }; private mel = 7
  constructor(readonly c: AudioContext, bus: AudioNode, hall: AudioNode) {
    this.dk = c.createGain(); this.dk.connect(bus); this.out = c.createGain(); this.out.gain.value = 1.35; this.out.connect(this.dk); this.rev = c.createGain(); this.rev.gain.value = .5; this.out.connect(this.rev); this.rev.connect(hall)
    // bourdon : quinte grave, battements lents
    this.dg = this.gain(0); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320; f.Q.value = 1.5; f.connect(this.dg); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = .07; lg.gain.value = 140; l.connect(lg).connect(f.frequency); l.start()
    for (const [n, d, g] of [[38, 0, .16], [38, 4, .13], [45, -3, .09], [26, 0, .22], [50, 5, .05]]) { const o = c.createOscillator(); o.type = n < 30 ? 'sine' : 'sawtooth'; o.frequency.value = midi(n); o.detune.value = d; const a = c.createGain(); a.gain.value = g; o.connect(a).connect(f); o.start() }
    // nappe de cordes et chœur : trois voix qui glissent d'accord en accord
    this.pg = this.gain(0); const pf = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 900; pf.connect(this.pg); this.cg = this.gain(0); const fm = [[600, 7], [1040, 9], [2250, 12]].map(([fr, q]) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = q; b.connect(this.cg); return b })
    for (let k = 0; k < 4; k++) for (const d of [-7, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = d; const a = c.createGain(); a.gain.value = .045; o.connect(a); a.connect(pf); fm.forEach(b => a.connect(b)); const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 4.6 + k * .23; vg.gain.value = 5; v.connect(vg).connect(o.detune); v.start(); o.start(); this.pads.push({ o, k }) } this.chord(0, 0)
    this.dum = this.hit(58, .55, .05); this.tek = this.hit(330, .09, .6)
  }
  private gain(v: number) { const g = this.c.createGain(); g.gain.value = v; g.connect(this.out); return g }
  private hit(f: number, d: number, noise: number) { const r = this.c.sampleRate, n = Math.floor(r * d * 2), b = this.c.createBuffer(1, n, r), a = b.getChannelData(0); let p = 0, lp = 0; for (let i = 0; i < n; i++) { const t = i / r; p += 2 * Math.PI * f * (1 + 1.4 * Math.exp(-t * 38)) / r; lp += ((Math.random() * 2 - 1) - lp) * .45; a[i] = (Math.sin(p) * (1 - noise) + lp * noise * 2 + lp * .5 * Math.exp(-t * 160)) * Math.exp(-t / d * 4) } return b }
  /** Corde pincée (Karplus-Strong). */
  private pluck(n: number) { let b = this.plucks.get(n); if (b) return b; const r = this.c.sampleRate, P = Math.round(r / midi(n)), L = Math.floor(r * 2.2); b = this.c.createBuffer(1, L, r); const a = b.getChannelData(0), q = new Float32Array(P); let lp = 0; for (let i = 0; i < P; i++) { lp += ((Math.random() * 2 - 1) - lp) * .55; q[i] = lp } let i0 = 0, prev = 0; for (let i = 0; i < L; i++) { const v = q[i0]; a[i] = v * .9; q[i0] = (v * .54 + prev * .46) * .9965; prev = v; i0 = (i0 + 1) % P } this.plucks.set(n, b); return b }
  private one(b: AudioBuffer, t: number, g: number, rate = 1, pan = 0) { const s = this.c.createBufferSource(), a = this.c.createGain(), p = this.c.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; a.gain.value = g; p.pan.value = pan; s.connect(a).connect(p).connect(this.out); s.start(t) }
  private ney(n: number, t: number, d: number, g: number) {
    const c = this.c, o = c.createOscillator(), o2 = c.createOscillator(), a = c.createGain(), v = c.createOscillator(), vg = c.createGain(), f = c.createBiquadFilter(); o.type = 'triangle'; o2.type = 'sine'; const h = midi(n); o.frequency.setValueAtTime(h * .965, t); o.frequency.exponentialRampToValueAtTime(h, t + .14); o2.frequency.value = h * 2.003; const g2 = c.createGain(); g2.gain.value = .22; v.frequency.value = 5.1; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + d * .7); v.connect(vg); vg.connect(o.detune); f.type = 'lowpass'; f.frequency.value = 1700
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .16); a.gain.setValueAtTime(g * .85, t + d * .7); a.gain.linearRampToValueAtTime(0, t + d); o.connect(f); o2.connect(g2).connect(f); f.connect(a).connect(this.out)
    const nz = c.createBufferSource(); nz.buffer = this.breath(); nz.loop = true; const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = h * 2; bf.Q.value = 3; const bg = c.createGain(); bg.gain.setValueAtTime(0, t); bg.gain.linearRampToValueAtTime(g * .5, t + .08); bg.gain.linearRampToValueAtTime(g * .16, t + .4); bg.gain.linearRampToValueAtTime(0, t + d); nz.connect(bf).connect(bg).connect(this.out); for (const x of [o, o2, v, nz]) { x.start(t); x.stop(t + d + .05) }
  }
  private nb?: AudioBuffer; private breath() { if (!this.nb) { this.nb = this.c.createBuffer(1, this.c.sampleRate, this.c.sampleRate); const a = this.nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1 } return this.nb }
  private chord(i: number, t: number) { const C = [[0, 4, 7, 9], [1, 5, 8, 10], [-1, 3, 6, 8], [0, 4, 7, 11]][i % 4]; for (const p of this.pads) p.o.frequency.setTargetAtTime(midi(deg(C[p.k], 50)), t, .35) }
  set(s: Scene) { if (s === this.scene) return; this.scene = s; const S = this.cur = SET[s], t = this.c.currentTime; this.dg.gain.setTargetAtTime(S.drone * .34, t, 1.6); this.pg.gain.setTargetAtTime(S.pad * .34, t, 2); this.cg.gain.setTargetAtTime(S.choir * .8, t, 2.4) }
  duck(d: number) { const t = this.c.currentTime, g = this.dk.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.42, t, .15); g.setTargetAtTime(1, t + d, .6) }
  /** À appeler à chaque image : prépare les notes un peu à l'avance. */
  update() {
    const c = this.c, S = this.cur; if (c.state !== 'running') return; if (this.next < c.currentTime - .5) this.next = c.currentTime + .05
    while (this.next < c.currentTime + .25) { const t = this.next, b = this.beat++, st = b % 16, bar = Math.floor(b / 16), R = Math.random
      if (st === 0 && bar % 2 === 0) this.chord(Math.floor(bar / 2), t)
      // maqsoum : dum tek . tek dum . tek .
      if (S.drum > 0) { const P = 'DT.TD.T.'[(b >> 1) % 8], on = b % 2 === 0; const g = S.drum * (.8 + .2 * R()); if (on && P === 'D') this.one(this.dum, t, g * .9); else if (on && P === 'T') this.one(this.tek, t, g * .34, 1 + R() * .05, .25); else if (S.drum > .5 && R() < .3) this.one(this.tek, t, g * .10, 1.2, -.3) }
      if (S.oud > 0) { const dens = this.scene === 'chantier' ? .55 : this.scene === 'profond' ? .10 : .30, phrase = bar % 4 !== 3; if (st % 2 === 0 && phrase && R() < dens + (st === 0 ? .4 : 0)) { this.mel += Math.round((R() - .5) * 4); if (this.mel < 0) this.mel = 2; if (this.mel > 12) this.mel = 8; if (st === 0 && R() < .5) this.mel = [0, 4, 7][Math.floor(R() * 3)]; const n = deg(this.mel, 50); this.one(this.pluck(n), t, S.oud * .5, 1, -.2); if (R() < .16) this.one(this.pluck(deg(this.mel + 1, 50)), t + 15 / S.bpm * .5, S.oud * .28, 1, -.2) } if (st === 0 && R() < .7) this.one(this.pluck(38), t, S.oud * .55) }
      if (S.ney > 0 && st % 8 === 0 && bar % 4 >= 2 && R() < .62) { const d = 60 / S.bpm * (R() < .4 ? 3.6 : 1.9); this.ney(deg(7 + [0, 1, 2, 4, 3][Math.floor(R() * 5)], 50), t + R() * .02, d, S.ney * .10) }
      this.next += 15 / S.bpm }
  }
}
