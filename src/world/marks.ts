import * as THREE from 'three'
import { G, COMMON } from '../core/shade'

const mat = (frag: string, u: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vU; varying vec3 vL; varying float vF; void main(){ vU=uv; vL=position; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(mv.xyz))); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: COMMON + 'varying vec2 vU; varying vec3 vL; varying float vF;' + frag, ...extra }); m.uniforms = { ...G, ...u } as Record<string, THREE.IUniform>; return m }

/** Colonne de lumière posée sur l'objectif. */
export class Beacon {
  o: THREE.Mesh; private a = { value: 0 }; want = 0
  constructor(c = 'vec3(1.5,.85,.28)') { const g = new THREE.CylinderGeometry(1.3, 1.3, 46, 32, 1, true); g.translate(0, 23, 0); this.o = new THREE.Mesh(g, mat('uniform float a; void main(){ float f=pow(clamp(1.-vU.y,0.,1.),2.6)*pow(clamp(vF,0.,1.),2.4)*(.65+.35*texture2D(uNoise,vec2(vU.x*2.,vU.y*2.-uTime*.12)).r); float s=smoothstep(0.,.08,vU.y); gl_FragColor=vec4(' + c + '*f*a*.42*(.5+.5*s),1.); }', { a: this.a })); this.o.frustumCulled = false; this.o.renderOrder = 75 }
  update(dt: number, p: THREE.Vector3 | null, cam: THREE.Vector3) { if (p) this.o.position.copy(p); const d = p ? Math.hypot(p.x - cam.x, p.z - cam.z) : 0; this.want = p ? Math.min(1, Math.max(0, (d - 3) / 9)) : 0; this.a.value += (this.want - this.a.value) * (1 - Math.exp(-dt * 3)); this.o.visible = this.a.value > .01; const s = 1 + d * .008; this.o.scale.set(s, 1, s) }
}
/** Silhouettes d'or de monuments connus, dressées à l'échelle devant la pyramide. */
export class Giants {
  group = new THREE.Group(); k = { value: 0 }
  constructor() {
    const S = (p: [number, number][], holes: [number, number][][] = []) => { const s = new THREE.Shape(p.map(q => new THREE.Vector2(...q))); holes.forEach(h => s.holes.push(new THREE.Path(h.map(q => new THREE.Vector2(...q))))); return new THREE.ShapeGeometry(s) }
    const arch = (cx: number, w: number, h: number): [number, number][] => { const o: [number, number][] = [[cx - w, 0]]; for (let i = 0; i <= 16; i++) { const a = Math.PI * (1 - i / 16); o.push([cx + Math.cos(a) * w, h - w + Math.sin(a) * w]) } o.push([cx + w, 0]); return o }
    const out = arch(0, 7.3, 29.2); const arc = S([[-22.4, 0], ...out, [22.4, 0], [22.4, 36], [23.6, 37], [23.6, 39], [22.4, 39.5], [22.4, 49.5], [-22.4, 49.5], [-22.4, 39.5], [-23.6, 39], [-23.6, 37], [-22.4, 36]])
    const lib = S([[-16, 0], [16, 0], [15, 9], [9.5, 10], [8.5, 27], [10, 28.5], [9, 33], [7.2, 36], [6.6, 45], [5.4, 47], [6.4, 52], [5.6, 60], [4.6, 68], [4.4, 72], [5.0, 77], [7.0, 83], [8.0, 87.5], [9.2, 88], [9.2, 90.5], [8.6, 93], [7.4, 90.5], [6.6, 88.2], [5.2, 84.2], [3.2, 79], [2.4, 78], [3.4, 80.4], [1.9, 79.6], [1.9, 82.4], [.8, 80.4], [-.4, 82.8], [-1.2, 80], [-3, 81.6], [-2.6, 79], [-4.4, 79], [-3, 77], [-2.8, 73.4], [-5.2, 71.5], [-6.2, 66], [-7.8, 60], [-6.2, 58], [-5.8, 50], [-6.8, 47], [-7.2, 36], [-9, 33], [-10, 28.5], [-8.5, 27], [-9.5, 10], [-15, 9]])
    const m = mat('uniform float k, H; void main(){ float y=vL.y; float top=k*(H+14.); float on=smoothstep(top,top-10.,y); float ed=smoothstep(10.,0.,abs(top-6.-y)); float h=.55+.45*step(.5,fract((vL.x+y)*.42)); float n=texture2D(uNoise,vL.xy*.03+uTime*.01).r; gl_FragColor=vec4(vec3(2.9,1.6,.5)*(on*h*(.26+.3*n)+ed*on*.8),1.); }', { k: this.k, H: { value: 95 } })
    const a = new THREE.Mesh(arc, m), b = new THREE.Mesh(lib, m); a.position.set(0, 0, 0); b.position.set(-58, 0, 0); this.group.add(a, b); this.group.position.set(158, 0, -118); this.group.rotation.y = Math.PI; this.group.traverse(o => { o.renderOrder = 76; o.frustumCulled = false }); this.group.visible = false
  }
}
