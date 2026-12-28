import lines from '../story/lines.json'
import { Music } from './music'

const base = import.meta.env.BASE_URL + 'audio/'
export type LineId = keyof typeof lines
type Loop = { src: AudioBufferSourceNode; g: GainNode; v: number }
/** Sons : voix, bruitages, nappes d'ambiance, musique jouée en direct. */
export class Sound {
  ctx: AudioContext | null = null; master!: GainNode; voiceBus!: GainNode; sfx!: GainNode; amb!: GainNode; musicBus!: GainNode; hall!: ConvolverNode; hallIn!: GainNode; music!: Music
  private buf = new Map<string, AudioBuffer>(); private wait = new Map<string, Promise<AudioBuffer | null>>(); private loops: Record<string, Loop> = {}; vol = { tout: .9, voix: 1, musique: .8 }; private current: AudioBufferSourceNode | null = null; level = 0; private an!: AnalyserNode; private data = new Uint8Array(64)
  /** À appeler depuis un geste du joueur. */
  start() {
    if (this.ctx) { this.ctx.resume(); return } const c = this.ctx = new AudioContext(); const G = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g }
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(c.destination); this.master = G(this.vol.tout, comp); this.voiceBus = G(1, this.master); this.sfx = G(.9, this.master); this.amb = G(1, this.master); this.musicBus = G(.8, this.master)
    // écho des couloirs, fabriqué à partir d'un bruit qui s'éteint
    const n = c.sampleRate * 3.2, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * (.5 - .42 * t); d[i] = lp * Math.pow(1 - t, 3.2) } }
    this.hall = c.createConvolver(); this.hall.buffer = ir; this.hall.connect(this.master); this.hallIn = G(.0, this.hall); this.voiceBus.connect(this.hallIn); this.sfx.connect(this.hallIn)
    this.an = c.createAnalyser(); this.an.fftSize = 128; this.voiceBus.connect(this.an); this.music = new Music(c, this.musicBus, this.hall); this.volumes()
    for (const s of ['sable', 'dalle', 'or', 'boum', 'papier', 'temps', 'halage', 'pierre', 'henni']) this.load('s/' + s); for (const s of ['vent', 'torche', 'chantier', 'aile', 'galop']) this.loop(s, 0)
  }
  volumes() { if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.vol.tout, t, .05); this.voiceBus.gain.setTargetAtTime(this.vol.voix, t, .05); this.musicBus.gain.setTargetAtTime(this.vol.musique, t, .05) }
  load(k: string) {
    let p = this.wait.get(k); if (!p) { p = fetch(base + k + '.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer() }).then(b => this.ctx!.decodeAudioData(b)).then(b => { this.buf.set(k, b); return b }).catch(() => null); this.wait.set(k, p) } return p
  }
  play(k: string, o: { gain?: number; rate?: number; at?: number; dur?: number; pan?: number } = {}) {
    if (!this.ctx) return; const b = this.buf.get('s/' + k); if (!b) { this.load('s/' + k); return } const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); s.buffer = b; s.playbackRate.value = o.rate ?? 1; g.gain.value = o.gain ?? 1; p.pan.value = o.pan ?? 0; s.connect(g).connect(p).connect(this.sfx); if (o.dur) { const t = this.ctx.currentTime; g.gain.setValueAtTime(o.gain ?? 1, t + o.dur * .7); g.gain.linearRampToValueAtTime(0, t + o.dur) } s.start(0, o.at ?? 0, o.dur)
  }
  private side = 0
  step(kind: 'sable' | 'pierre' | 'bois', run: boolean) { const k = kind === 'sable' ? 'sable' : 'dalle', b = this.buf.get('s/' + k); if (!b) return; const at = STEPS[k][this.side++ % STEPS[k].length]; this.play(k, { at, dur: .42, gain: (kind === 'sable' ? .55 : .42) * (run ? 1.25 : 1), rate: .92 + Math.random() * .16, pan: this.side % 2 ? .12 : -.12 }) }
  loop(k: string, v: number) {
    if (!this.ctx) return; const l = this.loops[k]; if (l) { if (Math.abs(l.v - v) > .005) { l.v = v; l.g.gain.setTargetAtTime(v, this.ctx.currentTime, .5) } return }
    const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.amb); const n = this.loops[k] = { src: this.ctx.createBufferSource(), g, v: 0 }; n.src.connect(g); n.src.loop = true; this.load('s/' + k).then(b => { if (b) { n.src.buffer = b; n.src.start() } })
  }
  echo(v: number) { if (this.ctx) this.hallIn.gain.setTargetAtTime(v, this.ctx.currentTime, .4) }
  /** Joue une réplique et renvoie sa durée. */
  async voice(id: string): Promise<number> { if (!this.ctx) return 0; const b = await this.load('v/' + id); if (!b) return 0; this.hush(); const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.voiceBus); s.start(); this.current = s; this.music.duck(b.duration); return b.duration }
  hush() { try { this.current?.stop() } catch { /* déjà fini */ } this.current = null }
  /** Volume instantané de la voix, pour animer Khep. */
  meter() { if (!this.ctx) return 0; this.an.getByteTimeDomainData(this.data); let m = 0; for (const v of this.data) m = Math.max(m, Math.abs(v - 128)); return this.level = m / 128 }
  pause(on: boolean) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume() }
}
const STEPS: Record<string, number[]> = { sable: [0, .48, 1.2, 1.72], dalle: [.12] }
