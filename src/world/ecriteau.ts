import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { G, COMMON, surface } from '../core/shade'
import { box } from './decor'
import { byName } from './materials'
import { Dessin, ENCRE, HAUT, LARGE, OCRE } from '../story/dessin'
import { ECRITEAUX, type Ecriteau } from '../story/ecriteaux'
import { VISUELS } from '../story/visuels'
import type { World } from './world'
import type { Interior } from './interior'
import type { Player } from './player'

interface Pose { e: Ecriteau; o: THREE.Group; map: { value: THREE.Texture | null }; oeil: THREE.Mesh; pret: boolean; an: number }
const part = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => { const g = box(w, h, d); g.rotateX(rx); g.translate(x, y, z); return g }

/** Fond de papyrus commun à toutes les feuilles. */
export function papyrus(x: CanvasRenderingContext2D, w: number, h: number) {
  const r = x.createRadialGradient(w * .42, h * .36, h * .1, w / 2, h / 2, w * .72); r.addColorStop(0, '#f0dfb4'); r.addColorStop(.65, '#dfc692'); r.addColorStop(1, '#b98f56'); x.fillStyle = r; x.fillRect(0, 0, w, h)
  x.save(); x.lineWidth = Math.max(1, w / 700); for (let i = 0; i < 150; i++) { const a = Math.sin(i * 91.7) * 9871.3, u = a - Math.floor(a), b = Math.sin(i * 37.1) * 5417.9, v = b - Math.floor(b); x.globalAlpha = .05; x.strokeStyle = i % 3 ? '#6b3f14' : '#fff6da'; x.beginPath(); if (i % 2) { x.moveTo(u * w, 0); x.lineTo(u * w + 3, h) } else { x.moveTo(0, v * h); x.lineTo(w, v * h + 2) } x.stroke() } x.restore()
}

/** Écriteaux accrochés aux murs ou plantés devant les monuments. */
export class Ecriteaux {
  private poses: Pose[] = []; private dehors = new THREE.Group(); private dedans = new THREE.Group(); private halo: THREE.Texture
  constructor(readonly w: World, readonly inner: Interior, readonly p: Player, readonly lu: (id: string) => boolean) {
    w.outdoor.add(this.dehors); inner.group.add(this.dedans); this.halo = this.dessineOeil(); const wood = byName('wood')
    const mur = mergeGeometries([part(.76, .055, .05, 0, -.275, 0), part(.76, .055, .05, 0, .22, 0), part(.055, .44, .05, -.352, -.22, 0), part(.055, .44, .05, .352, -.22, 0), part(.70, .46, .02, 0, -.23, -.012)])!, T = -.10
    const pied = mergeGeometries([part(.10, 2.25, .10, -.74, -.35, -.05), part(.10, 2.25, .10, .74, -.35, -.05), part(1.56, .09, .09, 0, .92, .055, T), part(1.56, .09, .09, 0, 1.80, -.035, T), part(1.42, .90, .03, 0, .95, .035, T), part(1.86, .07, .34, 0, 1.94, -.06), part(1.70, .06, .24, 0, 1.885, -.06)])!, feuilleM = new THREE.PlaneGeometry(.66, .44), feuilleP = new THREE.PlaneGeometry(1.40, .84); feuilleM.translate(0, 0, .012); feuilleP.rotateX(T); feuilleP.translate(0, 1.405, .035)
    for (const e of ECRITEAUX) {
      const map = { value: null as THREE.Texture | null }, o = new THREE.Group(), cadre = new THREE.Mesh(e.dans ? mur : pied, wood), f = new THREE.Mesh(e.dans ? feuilleM : feuilleP, surface({ uniforms: { map }, fragHead: 'uniform sampler2D map;', frag: `vec3 t=texture2D(map,vUv).rgb; s.alb=t*.82; s.rough=.85; s.emi=t*uInside*.055;` })); cadre.layers.enable(1); cadre.renderOrder = f.renderOrder = 4
      const oeil = this.oeil(e.dans ? .20 : .52); oeil.position.set(0, e.dans ? .43 : 2.42, .02); o.add(cadre, f, oeil); o.rotation.y = e.yaw; o.visible = false; (e.dans ? this.dedans : this.dehors).add(o); this.poses.push({ e, o, map, oeil, pret: false, an: NaN })
    }
  }
  /** Signe doré qui flotte au-dessus des écriteaux pas encore lus. */
  private oeil(s: number) {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u; void main(){ u=uv; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); c.xy+=position.xy*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*c; }', fragmentShader: COMMON + 'uniform sampler2D map; uniform float k; varying vec2 u; void main(){ vec4 t=texture2D(map,u); float d=length(u-.5)*2.; gl_FragColor=vec4((vec3(3.,1.75,.55)*t.a+vec3(.42,.20,.05)*pow(max(0.,1.-d),2.))*k,1.); }' }); m.uniforms = { ...G, map: { value: this.halo }, k: { value: 1 } } as Record<string, THREE.IUniform>
    const o = new THREE.Mesh(new THREE.PlaneGeometry(s * 1.5, s * 1.5), m); o.renderOrder = 78; return o
  }
  private dessineOeil() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 6; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(22, 62); x.quadraticCurveTo(60, 28, 106, 60); x.quadraticCurveTo(62, 84, 22, 62); x.moveTo(20, 40); x.quadraticCurveTo(60, 12, 108, 40); x.moveTo(58, 76); x.lineTo(54, 104); x.moveTo(74, 75); x.quadraticCurveTo(84, 104, 102, 98); x.quadraticCurveTo(110, 88, 98, 86); x.stroke(); x.beginPath(); x.arc(63, 57, 11, 0, 7); x.fill(); return new THREE.CanvasTexture(c)
  }
  /** Feuille affichée sur l'écriteau : son titre et son croquis. */
  private feuille(e: Ecriteau) {
    const W = 840, H = e.dans ? 560 : 504, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!; papyrus(x, W, H); x.fillStyle = OCRE; x.textAlign = 'center'; let s = 60; do { x.font = `${--s}px "IM Fell DW Pica SC"` } while (x.measureText(e.titre).width > W - 50); x.fillText(e.titre, W / 2, 62); const k = Math.min((W - 40) / LARGE, (H - 98) / HAUT); x.save(); x.translate((W - LARGE * k) / 2, 82); x.scale(k, k); x.beginPath(); x.rect(0, 0, LARGE, HAUT); x.clip(); x.lineJoin = x.lineCap = 'round'; const d = new Dessin(x); d.p = 2; d.t = 1.3; VISUELS[e.visuel](d); x.restore(); x.strokeStyle = ENCRE; x.lineWidth = 3; x.strokeRect(8, 8, W - 16, H - 16)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
  }
  ici(e: Ecriteau) { return e.site === this.w.site.id && e.ans.includes(this.w.stop.year) }
  /** Écriteaux plantés dehors, sur ce site et à cette époque. */
  dehorsIci() { return ECRITEAUX.filter(e => !e.dans && this.ici(e)) }
  /** Distance horizontale au plus proche encore visible, et lequel. */
  proche(r: number) { const q = this.p.pos; let b: Pose | null = null, bd = r; for (const s of this.poses) { if (!s.o.visible) continue; const v = s.o.position, d = Math.hypot(v.x - q.x, v.z - q.z); if (d < bd && Math.abs(v.y - (s.e.dans ? 1.5 : 0) - q.y) < 1.6) { bd = d; b = s } } return b?.e ?? null }
  collide(p: THREE.Vector3, r: number) { if (r < .3) return; for (const s of this.poses) { if (!s.o.visible || s.e.dans || Math.abs(p.y - s.o.position.y) > 2) continue; const c = Math.cos(s.e.yaw), n = Math.sin(s.e.yaw), dx = p.x - s.o.position.x, dz = p.z - s.o.position.z, l = dx * c - dz * n, m = dx * n + dz * c, u = Math.max(-.8, Math.min(.8, l)), a = l - u, d = Math.hypot(a, m), R = r + .10; if (d >= R || d < 1e-4) continue; const k = R / d - 1; p.x += (a * c + m * n) * k; p.z += (-a * n + m * c) * k } }
  update(t: number, cam: THREE.Vector3, busy: boolean) {
    const p = this.p; let fait = false; for (const s of this.poses) {
      const e = s.e, dedans = !!e.dans, on = this.ici(e) && !busy && (dedans ? p.inside && this.inner.cur.id === e.dans : !p.inside); if (!on) { s.o.visible = false; continue }
      if (dedans) s.o.position.set(e.x, e.y!, e.z); else if (s.an !== this.w.stop.year) { s.an = this.w.stop.year; s.o.position.set(e.x, this.w.terrain.height(e.x, e.z), e.z) }
      const d = s.o.position.distanceTo(cam); s.o.visible = d < (dedans ? 30 : 220); if (!s.pret && !fait && d < (dedans ? 14 : 45)) { s.pret = fait = true; s.map.value = this.feuille(e) } const lu = this.lu(e.id); s.oeil.visible = s.o.visible && !lu; if (!lu) { s.oeil.position.y = (dedans ? .43 : 2.42) + Math.sin(t * 1.8 + e.x) * (dedans ? .012 : .05); const m = s.oeil.material as THREE.ShaderMaterial; m.uniforms.k.value = (dedans ? .55 : 1) * (.8 + .2 * Math.sin(t * 2.4)); const g = dedans ? 1 : Math.max(1, Math.min(3, d / 22)); s.oeil.scale.setScalar(g); }
    }
  }
}
