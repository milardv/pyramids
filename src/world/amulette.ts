import * as THREE from 'three'
import { G, COMMON, surface } from '../core/shade'
import { AMULETTES, type Amulette } from '../story/amulettes'
import type { World } from './world'
import type { Interior } from './interior'
import type { Player } from './player'

interface Pose { a: Amulette; o: THREE.Group; corps: THREE.Group; halo: THREE.ShaderMaterial; vu: number; an: number; sur: THREE.Vector3 }
const VISIBLE = 9
/** Amulettes cachées : on ne les voit que de près, ou dans le souffle de Khep. */
export class Amulettes {
  private poses: Pose[] = []; private dehors = new THREE.Group(); private dedans = new THREE.Group()
  constructor(readonly w: World, readonly inner: Interior, readonly p: Player, readonly pris: (id: string) => boolean) {
    w.outdoor.add(this.dehors); inner.group.add(this.dedans); const disque = new THREE.CylinderGeometry(.17, .17, .035, 40); disque.rotateX(Math.PI / 2); disque.rotateZ(Math.PI / 2); const cercle = new THREE.TorusGeometry(.175, .022, 10, 44), carre = new THREE.PlaneGeometry(1, 1)
    for (const a of AMULETTES) {
      const map = new THREE.CanvasTexture(this.dessin(a)); map.anisotropy = 4; const or = surface({ uniforms: { map: { value: map } }, fragHead: 'uniform sampler2D map;', frag: `vec2 q=vUv; float f=step(.7,abs(N.y)+0.*q.x); float g=texture2D(map,q).r; s.alb=mix(vec3(.95,.62,.20),vec3(.10,.42,.44),g); s.metal=1.-g*.7; s.rough=.28; s.emi=mix(vec3(.10,.055,.012),vec3(.02,.25,.24),g)*1.2;` })
      const bord = surface({ frag: 's.alb=vec3(.10,.40,.42); s.rough=.25; s.emi=vec3(.01,.06,.06);' }), corps = new THREE.Group(); for (const [g, m] of [[disque, or], [cercle, bord]] as const) { const q = new THREE.Mesh(g, m); q.renderOrder = 4; corps.add(q) }
      const halo = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u; void main(){ u=uv; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); c.xy+=position.xy*max(1.3,-c.z*.085); gl_Position=projectionMatrix*c; }', fragmentShader: COMMON + 'uniform float k; varying vec2 u; void main(){ vec2 q=(u-.5)*2.; float d=length(q), a=atan(q.y,q.x); float r=pow(max(0.,1.-d),2.4)*(.75+.25*sin(a*8.+uTime*.8)); float c=smoothstep(.05,0.,abs(d-.42-.06*sin(uTime*2.2)))*.5; gl_FragColor=vec4(vec3(2.4,1.35,.40)*(r+c)*k,1.); }' }); halo.uniforms = { ...G, k: { value: 0 } } as Record<string, THREE.IUniform>
      const h = new THREE.Mesh(carre, halo); h.renderOrder = 79; h.frustumCulled = false; const o = new THREE.Group(); o.add(corps, h); o.visible = false; (a.dans ? this.dedans : this.dehors).add(o); this.poses.push({ a, o, corps, halo, vu: 0, an: NaN, sur: new THREE.Vector3() })
    }
  }
  private dessin(a: Amulette) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); x.translate(40, 40); x.scale(5.5, 5.5); x.strokeStyle = '#fff'; x.lineWidth = 2.4; x.lineCap = x.lineJoin = 'round'; x.stroke(new Path2D(a.d)); return c }
  private ici(a: Amulette) { return a.site === this.w.site.id && a.ans.includes(this.w.stop.year) && (a.dans ? this.p.inside && this.inner.cur.id === a.dans : !this.p.inside) }
  /** Distance à la plus proche encore cachée, dans le lieu où l'on est. */
  proche() { let b: Pose | null = null, d = 1e9; for (const s of this.poses) { if (this.pris(s.a.id) || !this.ici(s.a)) continue; this.situe(s); const e = s.sur.distanceTo(this.p.pos); if (e < d) { d = e; b = s } } return b ? { a: b.a, d, p: b.sur } : null }
  private situe(s: Pose) { if (s.an === this.w.stop.year) return; s.an = this.w.stop.year; s.sur.set(s.a.x, s.a.y ?? this.w.terrain.height(s.a.x, s.a.z) + 1.15, s.a.z) }
  /** Le souffle révèle celles qu'il atteint. */
  revele(c: THREE.Vector3, r: number) { let n = 0; for (const s of this.poses) if (!this.pris(s.a.id) && this.ici(s.a) && s.sur.distanceTo(c) < r) { if (s.vu <= 0) n++; s.vu = 8 } return n }
  /** Fait tourner les amulettes, et renvoie celle qu'on vient de toucher. */
  update(dt: number, t: number, busy: boolean): Amulette | null {
    let pris: Amulette | null = null; const p = this.p.pos; for (const s of this.poses) {
      if (busy || this.pris(s.a.id) || !this.ici(s.a)) { s.o.visible = false; s.vu = 0; continue } this.situe(s); s.vu = Math.max(0, s.vu - dt); const d = Math.hypot(s.sur.x - p.x, s.sur.z - p.z), dy = Math.abs(s.sur.y - p.y - 1); s.o.visible = s.vu > 0 || d < VISIBLE && dy < 6; if (!s.o.visible) continue
      s.o.position.copy(s.sur); s.o.position.y += Math.sin(t * 1.7 + s.a.x) * .05; s.corps.rotation.y = t * 1.3; const k = Math.max(Math.min(1, s.vu), Math.max(0, 1 - d / VISIBLE) * .55); s.halo.uniforms.k.value = k; if (d < 1.25 && dy < 1.7) pris = s.a } return pris
  }
}
