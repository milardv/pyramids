import * as THREE from 'three'
import { G, COMMON } from '../core/shade'
import type { Game } from '../game'

interface Genre { n: number; vie: number; taille: number; col: string; freine: number; pousse: [number, number, number]; force: number; feu?: boolean }
/** Réserve de particules en anneau : les plus vieilles laissent la place, tout le mouvement est calculé par la carte graphique. */
class Nuage {
  pts: THREE.Points; private i = 0; private a: Record<'position' | 'dv' | 'born' | 'gros', THREE.BufferAttribute>; private neuf = false
  constructor(readonly k: Genre) {
    const g = new THREE.BufferGeometry(), at = (s: number, v = 0) => new THREE.BufferAttribute(new Float32Array(k.n * s).fill(v), s).setUsage(THREE.DynamicDrawUsage); this.a = { position: at(3), dv: at(3), born: at(1, -999), gros: at(1, 1) }; for (const q in this.a) g.setAttribute(q, this.a[q as 'dv'])
    const f = (v: number) => v.toFixed(3), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: k.feu ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: COMMON + `attribute vec3 dv; attribute float born, gros; varying float vA, vS, vT; varying vec3 vW; void main(){ float t=(uTime-born)/${f(k.vie)}; vT=t; vS=fract(born*37.7+gros*3.1); if(t<0.||t>=1.){ vA=0.; gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=1.; return; }
        vec3 p=position+dv*t*(1.-${f(k.freine)}*t)+vec3(${k.pousse.map(f).join(',')})*t*t${k.feu ? '+vec3(sin(uTime*7.+vS*40.),0.,cos(uTime*6.+vS*70.))*.05*t' : ''}; vW=p; vec4 v=viewMatrix*vec4(p,1.); float d=max(-v.z,.05); vA=${k.feu ? 'smoothstep(.15,.5,d)*(1.-t)' : 'smoothstep(0.,.10,t)*pow(1.-t,1.5)*smoothstep(.5,2.2,d)'}; gl_Position=projectionMatrix*v; gl_PointSize=clamp(gros*${f(k.taille)}*${k.feu ? '(1.-.6*t)' : '(.3+2.*sqrt(t))'}*700./d,1.5,${k.feu ? 14 : 230}.); }`,
      fragmentShader: COMMON + (k.feu ? 'varying float vA, vS, vT; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(mix(vec3(7.,2.4,.35),vec3(2.4,.22,.01),vT)*smoothstep(1.,.2,r)*vA,1.); }'
        : `uniform vec4 uLightP[6]; uniform vec3 uLightC[6]; uniform int uLightN; varying float vA, vS, vT; varying vec3 vW; void main(){ vec2 q=gl_PointCoord-.5; float n=texture2D(uNoise,gl_PointCoord*.30+vS).r; float a=smoothstep(.5,.06,length(q)+.24*(n-.5))*vA*${f(k.force)}; if(a<.004) discard;
          vec3 c=uInside>.5?vec3(.012):uSunCol*.30*(.7+.6*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),3.))+uHorCol*.45+uSkyCol*.2; for(int i=0;i<uLightN;i++){ vec3 l=uLightP[i].xyz-vW; c+=uLightC[i]*.16/(dot(l,l)+1.); } gl_FragColor=vec4(vec3(${k.col})*c,a); }`) })
    m.uniforms = G as any; this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = 77; this.pts.visible = false
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, gros = 1) { const i = this.i = (this.i + 1) % this.k.n, a = this.a; a.position.setXYZ(i, x, y, z); a.dv.setXYZ(i, vx, vy, vz); a.born.setX(i, G.uTime.value - Math.random() * .02); a.gros.setX(i, gros); this.neuf = true; this.fin = G.uTime.value + this.k.vie }
  private fin = 0
  pousser() { this.pts.visible = G.uTime.value < this.fin; if (this.neuf) { this.neuf = false; for (const q in this.a) this.a[q as 'dv'].needsUpdate = true } }
}
const h = (a = 1) => (Math.random() * 2 - 1) * a

/** Tout ce qui vole : poussière des pas et des outils, étincelles, fumée, sable qui coule des plafonds. */
export class Particules {
  group = new THREE.Group()
  private sable = new Nuage({ n: 260, vie: 1.9, taille: .34, col: '.86,.68,.48', freine: .4, pousse: [.7, .25, .25], force: .72 })
  private fumee = new Nuage({ n: 120, vie: 5.5, taille: 1.0, col: '.20,.175,.155', freine: .1, pousse: [2.6, .6, .9], force: .46 })
  private feu = new Nuage({ n: 200, vie: 1.25, taille: .022, col: '1.,1.,1.', freine: .2, pousse: [.15, .35, .05], force: 1, feu: true })
  private filet = new Nuage({ n: 220, vie: 1.5, taille: .085, col: '.80,.70,.56', freine: 0, pousse: [0, 0, 0], force: .62 })
  private t = { torche: 0, feux: 0, outils: 0, filet: 9 }; private chute: { p: THREE.Vector3; h: number; t: number } | null = null
  constructor() { for (const n of [this.sable, this.fumee, this.feu, this.filet]) this.group.add(n.pts) }
  /** Un pied se pose. */
  pas(p: THREE.Vector3, v: THREE.Vector3, sable: boolean, court: boolean) { const n = sable ? court ? 5 : 2 : court ? 1 : 0; for (let i = 0; i < n; i++) this.sable.add(p.x + h(.14), p.y + .04, p.z + h(.14), -v.x * .16 + h(.35), .18 + Math.random() * (court ? .6 : .25), -v.z * .16 + h(.35), court ? .8 + Math.random() * .6 : .55) }
  update(dt: number, g: Game) {
    if (dt) { const p = g.player, t = this.t, c = g.view.camera.position
      if (p.inside && p.torchOn > .5 && (t.torche -= dt) < 0) { t.torche = .05 + Math.random() * .22; const f = p.torch; this.feu.add(f.x + h(.03), f.y + .06, f.z + h(.03), h(.25), .5 + Math.random() * .8, h(.25), .7 + Math.random() * .6) }
      if (!p.inside && (t.feux -= dt) < 0) { t.feux = .07; for (const f of g.world.works.fires(p.pos)) { this.feu.add(f.x + h(.2), f.y + .1, f.z + h(.2), h(.7), 1.2 + Math.random() * 1.8, h(.7), 1.3 + Math.random()); if (Math.random() < .34) this.fumee.add(f.x + h(.15), f.y + .7, f.z + h(.15), h(.4), 3.4 + Math.random(), h(.4), .7 + Math.random() * .6) } }
      if (!p.inside && g.world.works.key && (t.outils -= dt) < 0) { t.outils = .06; const A = g.world.crowd.agents, ici = (a?: typeof A[0]) => a && !a.hidden && a.clip !== 'idle' && a.clip !== 'sit' && Math.hypot(a.x - c.x, a.z - c.z) < 55; let a = A[0]; for (let i = 0; i < 12; i++) { a = A[Math.random() * A.length | 0]; if (ici(a)) break } if (ici(a)) { const s = Math.sin(a.yaw), k = Math.cos(a.yaw)
        if (a.clip === 'chisel') for (let i = 0; i < 3; i++) this.sable.add(a.x + s * .62 + h(.1), a.y + .75 + h(.2), a.z + k * .62 + h(.1), h(.5), .2 + Math.random() * .5, h(.5), .5)
        else if (a.clip === 'haul' || a.clip === 'walk' || a.clip === 'carry') this.sable.add(a.x + h(.2), a.y + .05, a.z + h(.2), -s * .4 + h(.3), .25 + Math.random() * .3, -k * .4 + h(.3), a.clip === 'haul' ? 1.1 : .6) } }
      // de temps en temps, un filet de sable s'échappe entre deux dalles du plafond
      if (p.inside && !g.cine && !g.ui.open) { if (this.chute) { const q = this.chute; q.t -= dt; for (let i = 0; i < 2; i++) this.filet.add(q.p.x + h(.05), q.p.y + q.h - .05, q.p.z + h(.16), h(.10), -q.h * (.85 + Math.random() * .3), h(.10), .5 + Math.random() * .8); if (Math.random() < .3) this.sable.add(q.p.x + h(.15), q.p.y + .05, q.p.z + h(.15), h(.5), .2, h(.5), .5); if (q.t < 0) this.chute = null }
        else if ((t.filet -= dt) < 0) { t.filet = 8 + Math.random() * 11; const d = p.dir, l = Math.hypot(d.x, d.z) || 1, r = 2.2 + Math.random() * 2, x = p.pos.x + d.x / l * r, z = p.pos.z + d.z / l * r, q = g.inner.at(x, p.pos.y, z, .2); if (q && q.h > 1.2) this.chute = { p: new THREE.Vector3(x, q.y, z), h: Math.min(q.h, 9), t: 1.1 + Math.random() * 1.4 } } } else this.chute = null
    }
    for (const n of [this.sable, this.fumee, this.feu, this.filet]) n.pousser()
  }
}
