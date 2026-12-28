import * as THREE from 'three'
import { surface, type Surface } from '../core/shade'
import { T } from '../core/assets'
import { fbm, clamp, lerp } from './noise'
import { single } from './props'
import { textured } from './materials'
import { Mason, masonry, BAKED, type Lamp, type P3, type Room, type Tube } from './masonry'
import { KHEOPS, KING, SARCO, TUBES, ASC, DESC } from './kheops'
import { KHEPHREN_IN } from './khephren'
import { ROUGE_IN } from './rouge'
import type { SiteId } from './sites'
export { KING, QUEEN, PIT, yAsc, yDesc } from './kheops'

export type InnerId = 'kheops' | 'khephren' | 'rouge'
export interface Coupe { z: number; y: number; half: number; H: number; ways: { p: [number, number][]; h: number }[]; names: [string, number, number, 'left' | 'right'][] }
/** Un réseau de galeries : volumes praticables, maçonnerie, entrée et itinéraire. */
export interface Complex {
  id: InnerId; name: string; site: SiteId; base: number; rooms: Room[]; tubes: Tube[]; build(m: Mason): void; route: P3[]
  door: P3; glow: P3; open?: boolean; out: { x: number; z: number; yaw: number }; enter(p: THREE.Vector3): boolean; leave(p: THREE.Vector3): boolean; solid(x: number, z: number, r: number, name: string): boolean; coupe?: Coupe
}
export const COMPLEXES: Complex[] = [KHEOPS, KHEPHREN_IN, ROUGE_IN]
export interface Spot { y: number; h: number; name: string }

const v3 = (q: number[]) => `vec3(${q.map(x => x.toFixed(3)).join(',')})`
const IN_TUBE = `float seg(vec3 p, vec3 a, vec3 b, float r, float h){ vec2 ab=b.xz-a.xz; float t=clamp(dot(p.xz-a.xz,ab)/dot(ab,ab),0.,1.); float d=length(p.xz-a.xz-ab*t)/r, y=(p.y-mix(a.y,b.y,t)-h*.5)/(h*.5); return pow(d,4.)+pow(abs(y),4.); }
` + TUBES.map((t, k) => `float tube${k}(vec3 p){ float m=9.; ${t.pts.slice(1).map((b, i) => `m=min(m,seg(p,${v3(t.pts[i])},${v3(b)},${t.r.toFixed(2)},${t.h.toFixed(2)}));`).join('')} return m; }
`).join('') + `bool inHall(vec3 p){ if(abs(p.x-7.3)>.50) return false; float d=17.-(p.z+101.8)*${DESC.toFixed(5)}, a=4.4+(p.z+76.6)*${ASC.toFixed(5)}; return (p.z>-80.8&&p.z<-40.&&p.y>d+.02&&p.y<d+1.30)||(p.z>-71.4&&p.z<-60.&&p.y>a+.02&&p.y<a+1.32); }
`

interface Built { m: Mason; mesh: THREE.Mesh; more: THREE.Object3D[]; tunnel?: THREE.Mesh }
/** Les galeries visitables ; une seule pyramide est active à la fois. */
export class Interior {
  group = new THREE.Group(); lit: { value: number }; cur: Complex = KHEOPS; on = false; private built = new Map<InnerId, Built>(); private exit: THREE.Mesh; private mat: Surface; private door: { value: THREE.Vector3 }; private near: Lamp[] = []; private at0 = new THREE.Vector3(1e9, 0, 0)
  constructor() {
    const s = masonry({ head: IN_TUBE, test: 'p.z<-66.&&p.z>-90.&&p.x<7.3&&p.x>-3.&&abs(n.x)>.5&&(tube0(p)<.62||tube1(p)<.62)' }); this.mat = s.lim; this.lit = s.lit; this.door = s.door
    // la lumière du dehors, vue depuis l'entrée
    this.exit = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 u; void main(){ gl_FragColor=vec4(mix(vec3(5.,3.1,1.5),vec3(2.4,2.6,3.0),smoothstep(.3,.8,u.y))*1.6,1.); }' })); this.group.add(this.exit)
    this.make(KHEOPS); this.inside(false)
  }
  private make(c: Complex) {
    let b = this.built.get(c.id); if (b) return b; const m = new Mason(); c.build(m); const mesh = m.mesh(this.mat); this.group.add(mesh); b = { m, mesh, more: [] }; mesh.visible = false
    if (c.tubes.length) this.group.add(b.tunnel = this.tunnels(c.tubes, m)); if (c === KHEOPS) { const sa = single('sarcophagus', { x: SARCO.x, y: KING.y, z: SARCO.z, yaw: Math.PI / 2 }), gm = textured('granite', { scale: 2.7, sat: .12, tint: [.60, .49, .43], rough: .7, bump: .3 }); sa.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = gm }); this.group.add(sa); b.more.push(sa) }
    this.built.set(c.id, b); return b
  }
  /** Tunnels taillés à la main, de section irrégulière. */
  private tunnels(tubes: Tube[], m: Mason) {
    const tv: number[] = [], tn: number[] = [], tu: number[] = [], tc: number[] = [], ti: number[] = []
    for (const t of tubes) { const c = new THREE.CatmullRomCurve3(t.pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'), L = c.getLength(), n = Math.ceil(L / .4), S = 28, base = tv.length / 3
      for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), d = c.getTangentAt(i / n), sx = new THREE.Vector3(-d.z, 0, d.x).normalize(); const end = t === tubes[0] && i > n - 4 ? 1 - (i - n + 4) * .10 : 1
        for (let k = 0; k <= S; k++) { const a = (k % S) / S * Math.PI * 2 - Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), q = 1 / Math.pow(Math.pow(Math.abs(ca), 4) + Math.pow(Math.abs(sa), 4), .25), kk = (k % S) / S * 20; const rr = (fbm(i * .28 + 4, kk * .55 + 3, 3) - .5) * .44 + (fbm(i * .8, kk * 1.3 + 9, 2) - .5) * .22; const lx = ca * q * (t.r + rr) * end, ly = t.h / 2 + sa * q * (t.h / 2 + (sa < -.5 ? rr * .25 : rr)) * (sa > 0 ? end : 1); tv.push(p.x + sx.x * lx, p.y + ly, p.z + sx.z * lx); tu.push(i * .4, k * .28); tc.push(2, Math.exp(-Math.max(0, p.z + 109.5) / 4.5) * .75 + .02, 1, t === tubes[1] ? 1 : 0) } }
      for (let i = 0; i < n; i++) for (let k = 0; k < S; k++) { const a = base + i * (S + 1) + k; ti.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tv, 3)); g.setIndex(ti); g.computeVertexNormals(); { const a = g.attributes.normal; for (let i = 0; i < a.count; i++) tn.push(-a.getX(i), -a.getY(i), -a.getZ(i)) }
    const o = new THREE.Mesh(Mason.geometry(tv, tn, tu, tc, ti, m.bake(tv, tn)), surface({ defines: { TINT: 1, BAKED: 1 }, side: THREE.DoubleSide, uniforms: this.mat.uniforms, vertHead: BAKED.vertHead, vert: BAKED.vert, fragHead: BAKED.head + IN_TUBE, frag: `if(vP.z>-90.){ if(vTint.w>.5?tube0(vP)<.60:tube1(vP)<.60) discard; if(inHall(vP)) discard; } N=normalize(vN); if(dot(N,cameraPosition-vP)<0.) N=-N;
      vec2 tuv=abs(N.y)>.6?vP.xz:abs(N.x)>abs(N.z)?vP.zy:vP.xy; vec4 nz=texture2D(uNoise,tuv*.13), n2=texture2D(uNoise,tuv*.031+.3), n3=texture2D(uNoise,tuv*.62+.7); vec3 t=texture2D(limM,tuv*.45).rgb; vec4 b=texture2D(limN,tuv*.45), b2=texture2D(limN,tuv*.11); float l=dot(t,vec3(.3,.6,.1)), fl=smoothstep(.55,.85,N.y), up=smoothstep(.2,-.7,N.y);
      vec3 rock=(l*.7+.1)*mix(vec3(.98,.86,.69),vec3(.58,.54,.50),smoothstep(.42,.66,n2.r*.6+nz.b*.4))*(.70+.5*nz.r)*mix(1.,.55,up*smoothstep(.3,.6,nz.g)); vec3 sand=vec3(.50,.42,.32)*(.75+.4*n3.r)*(.85+.3*nz.g); s.alb=mix(rock,sand,fl); s.N=bump(N,tuv,((b.xy*2.-1.)*1.2+(b2.xy*2.-1.)*1.2)*mix(1.,.35,fl)); s.rough=.95; s.ao=uInside>.5?mix(.55,1.,nz.g):vTint.y*mix(.5,1.,nz.g); ` + BAKED.end }))
    o.frustumCulled = false; o.layers.enable(1); return o
  }
  /** Prépare ce qui se voit du dehors : les entrées ouvertes du site, à l'époque actuelle. */
  scene(site: SiteId, past: boolean, p: THREE.Vector3) {
    if (this.on) return; const c = past ? undefined : COMPLEXES.find(q => q.open && q.site === site && Math.hypot(q.door[0] - p.x, q.door[2] - p.z) < 130); if (c) { this.make(c); this.door.value.set(...c.door) }
    for (const [id, b] of this.built) { b.mesh.visible = !!c && id === c.id; if (b.tunnel) b.tunnel.visible = site === 'gizeh' && !past }
  }
  /** Galeries dont on franchit l'entrée, s'il y en a. */
  entry(site: SiteId, past: boolean, p: THREE.Vector3) { return past ? null : COMPLEXES.find(c => c.site === site && c.enter(p)) ?? null }
  /** Ouverture à travers la masse de la pyramide. */
  hole(site: SiteId, past: boolean, p: THREE.Vector3) { return !past && COMPLEXES.some(c => c.site === site && Math.abs(p.x - c.door[0]) < 1.0 && p.y > c.door[1] - 1.4 && p.y < c.door[1] + 1.7 && Math.abs(p.z - c.door[2]) < 9) }
  /** Choisit les galeries qui contiennent ce point. */
  locate(p: THREE.Vector3) { const old = this.cur; for (const c of COMPLEXES) { this.cur = c; if (this.at(p.x, p.y, p.z, 0)) return c } return this.cur = old }
  inside(on: boolean, c: Complex = this.cur) { this.on = on; this.cur = c; const n = this.make(c); for (const b of this.built.values()) { b.mesh.visible = on && b === n; b.more.forEach(o => { o.visible = on && b === n }); if (b.tunnel) b.tunnel.visible = !on || b === n } this.exit.visible = on; this.exit.position.set(...c.glow); this.at0.x = 1e9 }
  /** Sol, plafond et nom du lieu ; nul hors des galeries. */
  at(x: number, y: number, z: number, r: number, cam = false): Spot | null {
    const c = this.cur; let best: Spot | null = null, bd = 1.35
    for (const q of c.rooms) { const w = r - (cam ? q.wide ?? 0 : 0); if (x < q.x0 + w || x > q.x1 - w || z < q.z0 || z > q.z1) continue; const f = q.y(x, z), d = Math.abs(f - y); if (d < bd && !c.solid(x, z, r, q.name)) { bd = d; best = { y: f, h: typeof q.h === 'number' ? q.h : q.h(x, z), name: q.name } } }
    for (const t of c.tubes) for (let i = 0; i < t.pts.length - 1; i++) { const a = t.pts[i], b = t.pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], u = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(x - a[0] - dx * u, z - a[2] - dz * u); if (d > t.r - r - .12) continue; const f = lerp(a[1], b[1], u) + .12, e = Math.abs(f - y); if (e < bd) { bd = e; best = { y: f, h: t.h - .2, name: t.name } } }
    return best
  }
  /** Force d'une lampe à une hauteur de galerie donnée : celles de Khep s'allument de bas en haut. */
  power(l: Lamp) { return l.lit ? clamp((this.lit.value - l.p.z + 5) / 6.5, 0, 1) : 1 }
  /** Lampes fixes les plus proches, pour éclairer ce qui bouge. */
  lamps(p: THREE.Vector3, n: number): Lamp[] { if (!this.on) return []; if (this.at0.distanceToSquared(p) > .16) { this.at0.copy(p); this.near = this.built.get(this.cur.id)!.m.lamps.filter(l => l.p.distanceTo(p) < l.r).sort((a, b) => a.p.distanceToSquared(p) - b.p.distanceToSquared(p)).slice(0, 5) } return this.near.slice(0, n) }
  /** Clarté reçue en un point, pour baisser la torche quand elle devient inutile. */
  glare(p: THREE.Vector3) { let s = 0; for (const l of this.lamps(p, 5)) s += Math.max(...l.c) * this.power(l) / (l.p.distanceToSquared(p) + 2); return s }
}
