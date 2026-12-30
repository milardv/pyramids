import * as THREE from 'three'
import { surface } from '../core/shade'
import { T, binary } from '../core/assets'

export const CLIPS = ['walk', 'haul', 'chisel', 'idle', 'carry', 'lever', 'pour', 'clap', 'sit'] as const
export type Clip = typeof CLIPS[number]
export interface Agent { x: number; y: number; z: number; yaw: number; clip: Clip; t: number; rate: number; kind: number; seed: number; collar?: boolean; hidden?: boolean; scale: number; prev?: Clip; mix?: number }
interface Meta { bones: number; frames: number; clips: { name: Clip; stride: number; secs: number; start: number }[]; lods: Record<string, any>[]; mats: [number, number]; height: number }
export let META: Meta

const HEAD = `attribute vec4 jn, wt, ia, ib; attribute float part; uniform sampler2D bones; varying float vPart;
mat4 bm(int b,int f){ vec4 a=texelFetch(bones,ivec2(b*3,f),0),c=texelFetch(bones,ivec2(b*3+1,f),0),d=texelFetch(bones,ivec2(b*3+2,f),0); return transpose(mat4(a,c,d,vec4(0.,0.,0.,1.))); }`
const VERT = (n: number) => `
  float fr=ib.y; int st=int(ib.x); int f0=st+int(floor(fr)), f1=st+int(mod(floor(fr)+1.,24.)); float k=fract(fr);
  mat4 M=mat4(0.); ${Array.from({ length: n }, (_, i) => `M+=(bm(int(jn[${i}]+.5),f0)*(1.-k)+bm(int(jn[${i}]+.5),f1)*k)*wt[${i}];`).join('')} ${n < 4 ? 'M/=max(M[3][3],.001);' : ''}
  p=(M*vec4(p,1.)).xyz; n=normalize(mat3(M)*n);
  float sd=ib.z; int cl=st/24; int pt=int(part+.5); bool cloth=fract(sd*7.13)>.52; bool hide=(pt==2&&cloth)||(pt==3&&!cloth)||(pt==5&&ib.w<.5)||(pt==6&&cl!=2)||(pt==7&&cl!=4)||(pt==8&&cl!=6);
  float sc=fract(ib.w)*2.; p*=sc; if(hide) p=vec3(0.,.8,0.);
  float a=ia.w; mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a)); p.xz=R*p.xz; n.xz=R*n.xz; p+=ia.xyz; vPart=part; tn=vec4(sd,cl==2?1.:0.,0.,0.);`
const FRAG = `
  float sd=vTint.x; int pt=int(vPart+.5); vec3 sk=texture2D(map,vUv).rgb; float r=fract(sd*3.71), r2=fract(sd*11.3); vec4 nz=texture2D(uNoise,vUv*3.+sd);
  if(pt==0){ s.alb=pow(sk,vec3(1.15))*mix(vec3(.66,.42,.28),vec3(.30,.175,.11),r); s.rough=mix(.40,.62,nz.r); s.sss=vec3(.9,.36,.20); s.alb=mix(s.alb,vec3(.55,.42,.29),.22*smoothstep(.45,.8,nz.g)+.25*smoothstep(.35,.0,vUv.y*0.+fract(sd))*0.); }
  else if(pt==1){ s.alb=mix(vec3(.80,.72,.56),vec3(.58,.47,.32),r2*.8)*(.82+.3*nz.r); s.rough=.95; s.trans=.15; }
  else if(pt==2){ s.alb=vec3(.022,.017,.015); s.rough=.62; }
  else if(pt==3){ s.alb=vec3(.82,.76,.62)*(.85+.2*nz.r); s.rough=.95; }
  else if(pt==4){ float d=length(vUv-vec2(.5,.5)); s.alb=mix(vec3(.75,.72,.68),vec3(.03,.015,.01),smoothstep(.62,.80,-N.z*.0+abs(vUv.x-.5)*0.+.0)); s.alb=vUv.y<.21?vec3(.02,.01,.008):vec3(.72,.69,.65); s.rough=.15; }
  else if(pt==5){ float b=fract(vP.y*42.); s.alb=b<.34?vec3(.95,.62,.22):b<.67?vec3(.03,.32,.34):vec3(.05,.10,.42); s.metal=b<.34?1.:0.; s.rough=.3; }
  else if(pt==6){ s.alb=vec3(.30,.17,.08); s.rough=.7; } else { s.alb=vec3(.40,.18,.085)*(.8+.4*nz.r); s.rough=.8; }`

/** Foule animée : squelettes précalculés lus dans une texture, trois niveaux de détail. */
export class Crowd {
  group = new THREE.Group(); agents: Agent[] = []
  private meshes: { geo: THREE.InstancedBufferGeometry; a: Float32Array; b: Float32Array; n: number; kind: number; lod: number; mesh: THREE.Mesh }[] = []
  private fr = new THREE.Frustum(); private m = new THREE.Matrix4(); private s = new THREE.Sphere(new THREE.Vector3(), 1.5)
  static CAP = 420
  async load() {
    const all = await Promise.all([0, 1, 2].map(k => binary('worker' + k)))
    all.forEach(({ meta, buf }, kind) => {
      META = meta as Meta; const [o, n] = meta.mats, src = new Float32Array(buf, o, n), tex = new Float32Array(src.length); tex.set(src)
      const w = meta.bones * 3, bt = new THREE.DataTexture(tex, w, tex.length / 4 / w, THREE.RGBAFormat, THREE.FloatType); bt.needsUpdate = true
      meta.lods.forEach((l: any, lod: number) => {
        const g = new THREE.InstancedBufferGeometry(); const at = (k: string, C: any, s: number, norm: boolean) => new THREE.BufferAttribute(new C(buf, l[k][0], l[k][1]), s, norm)
        g.setAttribute('position', at('p', Float32Array, 3, false)); g.setAttribute('normal', at('n', Int8Array, 3, true)); g.setAttribute('uv', at('uv', Float32Array, 2, false)); g.setAttribute('jn', at('j', Uint8Array, 4, false)); g.setAttribute('wt', at('w', Uint8Array, 4, true)); g.setAttribute('part', at('part', Uint8Array, 1, false)); g.setIndex(at('index', Uint32Array, 1, false))
        const a = new THREE.InstancedBufferAttribute(new Float32Array(Crowd.CAP * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(Crowd.CAP * 4), 4); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('ia', a); g.setAttribute('ib', b); g.instanceCount = 0
        const mat = surface({ uniforms: { bones: { value: bt }, map: { value: T.skin } }, vertHead: HEAD, vert: VERT(lod === 0 ? 4 : 2), fragHead: 'uniform sampler2D map; varying float vPart;', frag: FRAG, side: THREE.DoubleSide })
        const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; if (lod < 2) mesh.layers.enable(1); this.group.add(mesh)
        this.meshes.push({ geo: g, a: a.array as Float32Array, b: b.array as Float32Array, n: 0, kind, lod, mesh })
      })
    })
  }
  clip(c: Clip) { return META.clips[CLIPS.indexOf(c)] }
  add(o: Partial<Agent> & { x: number; z: number }): Agent {
    const sd = Math.random() * 13; const a: Agent = { y: 0, yaw: 0, clip: 'idle', t: Math.random(), rate: .92 + Math.random() * .16, kind: Math.floor(Math.random() * 3), seed: sd, scale: .955 + Math.random() * .085, ...o }; this.agents.push(a); return a
  }
  clear() { this.agents.length = 0 }
  update(dt: number, cam: THREE.PerspectiveCamera) {
    this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m); for (const m of this.meshes) m.n = 0; const p = cam.position; let hi = 0
    for (const a of this.agents) {
      const c = META.clips[CLIPS.indexOf(a.clip)]; a.t = (a.t + dt * a.rate / c.secs) % 1; if (a.hidden) continue
      const d = Math.hypot(a.x - p.x, a.y + 1 - p.y, a.z - p.z); if (d > 620) continue; this.s.center.set(a.x, a.y + .9, a.z); this.s.radius = d < 60 ? 4.5 : 1.5; if (!this.fr.intersectsSphere(this.s)) continue
      let lod = d < 9 && hi < 14 ? 0 : d < 42 ? 1 : 2; if (lod === 0) hi++; const m = this.meshes[a.kind * 3 + lod]; if (m.n >= Crowd.CAP) continue; const i = m.n++ * 4
      m.a[i] = a.x; m.a[i + 1] = a.y; m.a[i + 2] = a.z; m.a[i + 3] = a.yaw; m.b[i] = c.start; m.b[i + 1] = Math.min(23.999, a.t * 24); m.b[i + 2] = a.seed; m.b[i + 3] = (a.collar ? 1 : 0) + a.scale * .5
    }
    for (const m of this.meshes) { m.geo.instanceCount = m.n; m.mesh.visible = m.n > 0; for (const k of ['ia', 'ib']) { const q = m.geo.attributes[k] as THREE.InstancedBufferAttribute; q.clearUpdateRanges(); q.addUpdateRange(0, m.n * 4); q.needsUpdate = true } }
  }
}
