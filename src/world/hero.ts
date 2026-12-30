import * as THREE from 'three'
import { surface } from '../core/shade'
import { T, binary } from '../core/assets'
import { single } from './props'
import { flame } from './fx'
import { byName } from './materials'
import { clamp, lerp, smooth } from './noise'

const NAMES = ['idle', 'walk', 'run', 'crouch', 'creep', 'jump', 'fall', 'land', 'haul', 'ride'] as const
type Name = typeof NAMES[number]
interface Meta { bones: number; frames: number; names: string[]; clips: { name: string; stride: number; secs: number; start: number }[]; mats: [number, number]; mesh: Record<string, [number, number]>; grip: number[]; axis: number[]; eye: number; height: number }
export interface Gait { x: number; y: number; z: number; face: number; speed: number; crouch: number; air: boolean; vy: number; slope: number; torch: number; pitch: number }

const VERT = `mat4 M=mat4(0.); for(int k=0;k<4;k++){ int b=int(jn[k]+.5)*3; vec4 a=texelFetch(bones,ivec2(b,0),0),c=texelFetch(bones,ivec2(b+1,0),0),d=texelFetch(bones,ivec2(b+2,0),0); M+=transpose(mat4(a,c,d,vec4(0.,0.,0.,1.)))*wt[k]; }
  vRest=p; p=(M*vec4(p,1.)).xyz; n=normalize(mat3(M)*n); p.y+=uLean*p.z*(1.-smoothstep(.05,.80,p.y)); vPart=part;`
const FRAG = `
  int pt=int(vPart+.5); vec4 nz=texture2D(uNoise,vRest.xy*1.7+vRest.z), n2=texture2D(uNoise,vRest.zy*.6+vRest.x*.4); vec2 q=vUv; float dust=smoothstep(.75,.0,vRest.y)*(.35+.65*n2.g);
  if(pt==0){ vec3 sk=texture2D(map,vUv).rgb; s.alb=pow(sk,vec3(1.1))*vec3(.74,.68,.62); s.rough=mix(.42,.58,nz.r); s.sss=vec3(1.,.42,.24); }
  else if(pt==2){ float h=texture2D(uNoise,vec2(vRest.x*9.+vRest.z*5.,vRest.y*.8)).r; s.alb=vec3(.055,.030,.018)*(.55+.9*h); s.rough=.5; }
  else if(pt==4){ s.alb=vUv.y<.20?vec3(.02,.01,.008):vUv.y<.30?vec3(.10,.07,.04):vec3(.66,.63,.59); s.rough=.12; }
  else if(pt==1||pt==5||pt==9||pt==11){ float k=pt==9?1.4:pt==5?1.9:2.3; vec3 t=texture2D(lin,q*k).rgb; vec4 b=texture2D(linN,q*k); float l=dot(t,vec3(.33)); vec3 c=pt==1?vec3(1.62,1.42,1.10):pt==5?vec3(.62,.49,.33):pt==9?vec3(1.05,.26,.10):vec3(.10,.07,.05);
    s.alb=l*c*(.72+.5*n2.r); if(pt==9) s.alb=mix(s.alb,l*vec3(1.3,.85,.35),smoothstep(.40,.5,abs(fract(vRest.y*21.+vRest.x*4.)-.5))*.55); s.N=bump(N,q*k,(b.xy*2.-1.)*.55+(nz.gb-.5)*.55); s.rough=.93; s.trans=pt==9?.25:.08; }
  else if(pt==8){ vec4 g=texture2D(leaN,q*1.6); s.alb=vec3(.20,.125,.070)*(.66+.6*n2.g)*(.85+.3*nz.r); s.N=bump(N,q*1.6,(g.xy*2.-1.)*.16); s.rough=.88; }
  else if(pt==10){ s.alb=vec3(.72,.50,.22); s.metal=1.; s.rough=.32; }
  else { vec4 g=texture2D(leaN,q*1.1), w=texture2D(uNoise,q*1.9); vec3 c=pt==3?vec3(.155,.074,.033):pt==6?vec3(.150,.078,.038):vec3(.085,.042,.021); float worn=smoothstep(.52,.78,w.r)*.55; s.alb=mix(c,c*2.3+vec3(.02,.012,.006),worn)*(.7+.5*nz.g); s.N=bump(N,q*1.1,(g.xy*2.-1.)*.32+(w.gb-.5)*.30); s.rough=mix(.42,.72,w.g);
    if(pt==6){ float z=vRest.y; s.alb*=.8+.2*smoothstep(.0,.02,abs(z-.085)); } }
  if(pt!=4&&pt!=10) s.alb=mix(s.alb,vec3(.50,.36,.21),dust*(pt==6||pt==7?.42:pt==5?.24:.0));
  s.ao=mix(.55,1.,smoothstep(-.9,.4,N.y))*mix(.62,1.,smoothstep(.0,.06,abs(vRest.y-uHat)))*1.;`

/** Le visiteur vu de l'extérieur : corps habillé, os calculés à chaque image par mélange des poses. */
export class Hero {
  group = new THREE.Group(); act: Name | null = null; actRate = 1; near = false; private bodies: (THREE.Mesh | null)[] = [null, null]; private metas: Meta[] = []; private mats: Float32Array[] = []; private kind = 0
  private bones = new Float32Array(22 * 12); private tex = new THREE.DataTexture(this.bones, 66, 1, THREE.RGBAFormat, THREE.FloatType); private lean = { value: 0 }; private w: Record<Name, number> = { idle: 1, walk: 0, run: 0, crouch: 0, creep: 0, jump: 0, fall: 0, land: 0, haul: 0, ride: 0 }; private ph = 0; private rest = 0; private torchW = 0; private landT = 0; private wasAir = false; private facing = 0; private lastVy = 0
  readonly flamePos = new THREE.Vector3(); private torch!: THREE.Group
  async load() {
    await Promise.all([0, 1].map(async k => {
      const { meta, buf } = await binary('hero' + k); const m = this.metas[k] = meta as Meta; this.mats[k] = new Float32Array(buf, m.mats[0], m.mats[1])
      const g = new THREE.BufferGeometry(), at = (n: string, C: any, s: number, norm: boolean) => new THREE.BufferAttribute(new C(buf, m.mesh[n][0], m.mesh[n][1]), s, norm)
      g.setAttribute('position', at('p', Float32Array, 3, false)); g.setAttribute('normal', at('n', Int8Array, 3, true)); g.setAttribute('uv', at('uv', Float32Array, 2, false)); g.setAttribute('jn', at('j', Uint8Array, 4, false)); g.setAttribute('wt', at('w', Uint8Array, 4, true)); g.setAttribute('part', at('part', Uint8Array, 1, false)); g.setIndex(at('index', Uint32Array, 1, false))
      const mat = surface({ side: THREE.DoubleSide, uniforms: { bones: { value: this.tex }, uLean: this.lean, uHat: { value: m.eye + .075 }, map: { value: k ? T.skinF : T.skin }, lin: { value: T.linen.map }, linN: { value: T.linen.nrm }, leaN: { value: T.mud.nrm } }, vertHead: 'attribute vec4 jn, wt; attribute float part; uniform sampler2D bones; uniform float uLean; varying float vPart; varying vec3 vRest;', vert: VERT, fragHead: 'uniform sampler2D map, lin, linN, leaN; uniform float uHat; varying float vPart; varying vec3 vRest;', frag: FRAG })
      const b = new THREE.Mesh(g, mat); b.frustumCulled = false; b.renderOrder = 2; b.layers.enable(1); b.visible = false; this.bodies[k] = b; this.group.add(b)
    }))
    const t = single('torch', { x: 0, y: -.17, z: 0 }); t.traverse(o => { o.layers.disable(1); o.frustumCulled = false }); const f = flame(1.15); f.position.set(0, .50, 0); t.add(f); t.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m !== f && m.material === byName('linen')) m.material = byName('ember') })
    this.torch = new THREE.Group(); this.torch.add(t); this.group.add(this.torch); this.group.visible = false; this.pick(0)
  }
  pick(k: number) { this.kind = k ? 1 : 0; this.bodies.forEach((b, i) => { if (b) b.visible = i === this.kind }) }
  get facingYaw() { return this.facing }
  /** Oriente le corps sans à-coup. */
  vise(a: number) { this.cap = a } private cap: number | null = null
  snap(face: number) { this.facing = face; this.wasAir = false; this.landT = 0 }
  update(dt: number, g: Gait) {
    const m = this.metas[this.kind], w = this.w, sp = g.speed; if (!m || !dt) { this.place(g); return }
    if (this.wasAir && !g.air && this.lastVy < -1.5) this.landT = clamp(-this.lastVy * .06, .18, .5); this.wasAir = g.air; this.lastVy = g.vy; this.landT = Math.max(0, this.landT - dt)
    const mv = smooth(.12, 1.1, sp), run = smooth(2.2, 5.2, sp), c = g.crouch, up = 1 - c; const goal: Record<Name, number> = { idle: 0, walk: 0, run: 0, crouch: 0, creep: 0, jump: 0, fall: 0, land: 0, haul: 0, ride: 0 }
    if (this.act) goal[this.act] = 1; else if (g.air) { goal.jump = g.vy > 0 ? 1 : .15; goal.fall = g.vy > 0 ? 0 : .85; const k = 1 - c * .8; goal.jump *= k; goal.fall *= k; goal.crouch = 1 - k } else { const l = this.landT > 0 ? Math.min(1, this.landT * 6) * (1 - mv * .55) * up : 0; goal.land = l; const r = 1 - l; goal.idle = r * up * (1 - mv); goal.walk = r * up * mv * (1 - run); goal.run = r * up * mv * run; goal.crouch = r * c * (1 - mv); goal.creep = r * c * mv }
    const k = 1 - Math.exp(-dt * (g.air ? 14 : 10)); let sum = 0; for (const n of NAMES) { w[n] += (goal[n] - w[n]) * k; if (w[n] < .002) w[n] = 0; sum += w[n] } this.torchW += (g.torch - this.torchW) * (1 - Math.exp(-dt * 6))
    const stride = lerp(lerp(1.42, 2.5, run), .92, c); this.ph = (this.ph + (this.act ? dt * this.actRate / 1.5 : Math.min(2.1, sp / stride) * dt)) % 1; this.rest = (this.rest + dt / 4.2) % 1
    const F0 = this.cap ?? g.face; this.cap = null; const da = Math.atan2(Math.sin(F0 - this.facing), Math.cos(F0 - this.facing)); this.facing += da * (1 - Math.exp(-dt * 11)); this.lean.value = lerp(this.lean.value, g.air ? 0 : clamp(g.slope, -.75, .75), 1 - Math.exp(-dt * 8))
    // mélange des poses
    const B = this.bones, src = this.mats[this.kind], F = m.frames, S = m.bones * 12; B.fill(0)
    for (const n of NAMES) { const wn = w[n] / sum; if (!wn) continue; const cyc = n === 'walk' || n === 'run' || n === 'creep' || n === 'haul', f = (cyc ? this.ph : this.rest) * F, f0 = Math.floor(f) % F, f1 = (f0 + 1) % F, fr = f - Math.floor(f); for (const tr of [0, 1]) { const tw = wn * (tr ? this.torchW : 1 - this.torchW); if (tw < .002) continue; const st = m.clips[NAMES.indexOf(n) * 2 + tr].start, a = (st + f0) * S, b = (st + f1) * S, wa = tw * (1 - fr), wb = tw * fr; for (let i = 0; i < S; i++) B[i] += src[a + i] * wa + src[b + i] * wb } }
    this.tex.needsUpdate = true; this.place(g)
  }
  /** Paume, dans le monde : 1 à droite, −1 à gauche. */
  palm(side: number) { const m = this.metas[this.kind], o = m.names.indexOf(side > 0 ? 'hand_r' : 'hand_l') * 12, B = this.bones, v = [m.grip[0] * side, m.grip[1], m.grip[2]]; return this.group.localToWorld(new THREE.Vector3(B[o] * v[0] + B[o + 1] * v[1] + B[o + 2] * v[2] + B[o + 3], B[o + 4] * v[0] + B[o + 5] * v[1] + B[o + 6] * v[2] + B[o + 7], B[o + 8] * v[0] + B[o + 9] * v[1] + B[o + 10] * v[2] + B[o + 11])) }
  private place(g: Gait) {
    const m = this.metas[this.kind]; this.group.position.set(g.x, g.y, g.z); this.group.rotation.y = this.facing + Math.PI; this.group.updateMatrixWorld(); this.torch.visible = this.torchW > .35
    const o = m.names.indexOf('hand_r') * 12, B = this.bones, mul = (v: number[], t: number) => new THREE.Vector3(B[o] * v[0] + B[o + 1] * v[1] + B[o + 2] * v[2] + B[o + 3] * t, B[o + 4] * v[0] + B[o + 5] * v[1] + B[o + 6] * v[2] + B[o + 7] * t, B[o + 8] * v[0] + B[o + 9] * v[1] + B[o + 10] * v[2] + B[o + 11] * t)
    this.torch.position.copy(mul(m.grip, 1)); this.torch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mul(m.axis, 0).normalize()); this.torch.updateMatrixWorld(true); this.flamePos.set(0, .40, 0).applyMatrix4(this.torch.matrixWorld)
  }
}
