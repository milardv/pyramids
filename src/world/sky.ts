import * as THREE from 'three'
import { G, COMMON } from '../core/shade'
import { T } from '../core/assets'

export const cloudiness = { value: .45 }
export const starlight = { value: 0 }
/** Passage du ciel de jour (cirrus) à celui du soir (ciel pommelé). */
const voute = { value: 0 }, sonde = { value: 0 }
/** Voûte : couleurs de l'heure, nuages tirés de deux ciels HDRI, soleil, étoiles. */
export function makeSky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: COMMON + `uniform float uCloud, uStar, uVoute, uSonde; uniform sampler2D uJour, uSoir; varying vec3 vD;
    void main(){ vec3 d=normalize(vD); float y=d.y; float s=max(dot(d,uSunDir),0.);
      vec3 c=mix(uHorCol,uSkyCol,pow(clamp(y,0.,1.),.42)); c=mix(c,uFogSun,pow(s,5.)*.55*(1.-smoothstep(0.,.75,y)));
      vec3 hz=mix(uFogCol,uFogSun,pow(s,5.)*.75+pow(s,40.)*.25); 
      if(y>.0){ vec2 q=vec2(atan(d.x,-d.z)-atan(uSunDir.x,-uSunDir.z)+uTime*.0004,asin(y)); q=vec2(q.x*.159155+.5,1.-q.y*.63662);
        vec3 n=mix(textureLod(uJour,q,0.).rgb,textureLod(uSoir,q,0.).rgb,uVoute)*5.-2.; float cl=clamp(dot(n,vec3(.3))-.25,0.,1.); c*=exp2(clamp(n*(.35+.85*uCloud),-2.,2.2)); c=mix(c,c*(vec3(.8)+uFogSun*.35),cl*pow(s,3.)*(1.-uStar));
        if(uStar>0.){ vec3 g=floor(d*210.); float r=fract(sin(dot(g,vec3(12.9,78.2,37.7)))*43758.5); vec3 f3=fract(d*210.)-.5; c+=vec3(1.,.93,.82)*uStar*(1.-cl)*(1.-uSonde)*smoothstep(.9935,1.,r)*smoothstep(.38,.0,length(f3))*2.6*(.7+.3*sin(uTime*3.+r*999.)); float mw=smoothstep(.30,.0,abs(dot(d,normalize(vec3(.6,.35,-.5)))))*texture2D(uNoise,d.xz*1.4+d.y).g; c+=vec3(.20,.17,.24)*mw*mw*uStar*.55; }
      }
      c=mix(hz,c,smoothstep(-.01,.11,y)); 
      float disc=smoothstep(.99965,.99985,dot(d,uSunDir))*(1.-uSonde); c+=uSunCol*(disc*26.+pow(s,900.)*2.2*(1.-uSonde)+pow(s,60.)*.12)*smoothstep(-.02,.02,y+.01);
      if(uSonde>.5&&y<0.) c=mix(uFogCol,uGndCol,smoothstep(0.,-.3,y));
      gl_FragColor=vec4(c*(1.+(ign(gl_FragCoord.xy)-.5)*.035),1.); }` })
  m.uniforms = { ...G, uCloud: cloudiness, uStar: starlight, uVoute: voute, uSonde: sonde, uJour: { value: T.cielJour }, uSoir: { value: T.cielSoir } }
  const s = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), m); s.frustumCulled = false; s.renderOrder = 50; return s
}

export interface Mood { az: number; el: number; sun: [number, number, number]; sky: [number, number, number]; hor: [number, number, number]; gnd: [number, number, number]; fog: [number, number, number]; fogSun: [number, number, number]; dens: number; fall: number; base: number; cloud: number; star: number; exp: number; /** Ciel du soir, de 0 à 1. */ soir: number; /** Étalonnage : ombres, lumières, contraste, saturation. */ lift: [number, number, number]; gain: [number, number, number]; gam: number; sat: number }
/** Azimut en degrés depuis le nord vers l'est, hauteur en degrés. */
export const MOODS: Record<string, Mood> = {
  aube: { az: 88, el: 11, sun: [7.2, 4.1, 1.9], sky: [.20, .30, .52], hor: [.92, .56, .32], gnd: [.30, .19, .11], fog: [.62, .42, .29], fogSun: [2.1, 1.12, .46], dens: .00125, fall: .012, base: -30, cloud: .6, star: 0, exp: .86, soir: .75, lift: [.004, .003, .010], gain: [1.02, 1, .97], gam: 1.02, sat: 1.04 },
  matin: { az: 112, el: 30, sun: [7.4, 5.7, 3.7], sky: [.17, .33, .66], hor: [.80, .68, .52], gnd: [.42, .30, .18], fog: [.68, .56, .42], fogSun: [1.35, .98, .60], dens: .0008, fall: .012, base: -30, cloud: .45, star: 0, exp: .60, soir: 0, lift: [.002, .003, .007], gain: [1, 1, 1], gam: 1.05, sat: 1.04 },
  midi: { az: 150, el: 56, sun: [7.8, 6.7, 5.0], sky: [.13, .30, .70], hor: [.72, .70, .62], gnd: [.50, .38, .24], fog: [.70, .62, .50], fogSun: [1.0, .86, .64], dens: .0007, fall: .012, base: -30, cloud: .3, star: 0, exp: .36, soir: 0, lift: [.003, .003, .004], gain: [1.0, 1, 1.01], gam: 1.14, sat: 1.04 },
  soir: { az: 262, el: 17, sun: [7.4, 4.3, 2.0], sky: [.18, .28, .52], hor: [1.0, .58, .30], gnd: [.36, .22, .12], fog: [.72, .45, .27], fogSun: [2.0, 1.0, .38], dens: .0010, fall: .012, base: -30, cloud: .7, star: 0, exp: .80, soir: 1, lift: [.003, .002, .010], gain: [1.03, .995, .95], gam: 1.03, sat: 1.05 },
  crepuscule: { az: 268, el: 4, sun: [4.6, 1.7, .55], sky: [.10, .13, .30], hor: [.95, .36, .16], gnd: [.16, .09, .07], fog: [.40, .20, .14], fogSun: [1.8, .62, .18], dens: .0012, fall: .012, base: -30, cloud: .85, star: .25, exp: 1.15, soir: 1, lift: [.004, .002, .014], gain: [1.03, .98, .98], gam: 1.0, sat: 1.06 },
  nuit: { az: 140, el: 42, sun: [.42, .55, .85], sky: [.012, .022, .060], hor: [.035, .05, .095], gnd: [.02, .022, .03], fog: [.03, .042, .075], fogSun: [.06, .075, .11], dens: .0009, fall: .012, base: -30, cloud: .35, star: 1, exp: 2.05, soir: .35, lift: [.001, .003, .009], gain: [.93, 1, 1.10], gam: 1.02, sat: .92 },
}
const cur: Mood = structuredClone(MOODS.aube)
export function applyMood(m: Mood, view: { final: THREE.ShaderMaterial }) {
  Object.assign(cur, structuredClone(m))
  const a = m.az * Math.PI / 180, e = m.el * Math.PI / 180
  G.uSunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize()
  G.uSunCol.value.setRGB(...m.sun); G.uSkyCol.value.setRGB(...m.sky); G.uHorCol.value.setRGB(...m.hor); G.uGndCol.value.setRGB(...m.gnd); G.uFogCol.value.setRGB(...m.fog); G.uFogSun.value.setRGB(...m.fogSun)
  G.uFog.value.set(m.dens, m.fall, m.base, 1); cloudiness.value = m.cloud; starlight.value = m.star; voute.value = m.soir; etalonner(view, m); ciel.vieux = true; view.final.uniforms.exposure.value = m.exp; view.final.uniforms.warm.value = 1
}
/** Obscurité des galeries : seule la torche compte. */
export function insideMood(view: { final: THREE.ShaderMaterial }) { G.uSkyCol.value.setRGB(.030, .027, .025); G.uHorCol.value.setRGB(.03, .025, .02); G.uGndCol.value.setRGB(.012, .010, .008); G.uFogCol.value.setRGB(.012, .010, .009); G.uFog.value.set(.012, 0, 0, 1); view.final.uniforms.exposure.value = .92; view.final.uniforms.warm.value = .3; etalonner(view, { lift: [.002, .003, .007], gain: [1.03, 1, .96], gam: 1.03, sat: 1.04 }, true) }
/** Le passé est plus doré, notre époque plus claire et plus froide. */
export const epoque = { value: 0 }
function etalonner(view: { final: THREE.ShaderMaterial }, m: Pick<Mood, 'lift' | 'gain' | 'gam' | 'sat'>, dedans = false) {
  const u = view.final.uniforms, e = dedans ? .5 : epoque.value, g = [lerp3(.985, 1.01, e), 1, lerp3(1.05, .99, e)]; u.lift.value.set(...m.lift); u.gain.value.set(m.gain[0] * g[0], m.gain[1] * g[1], m.gain[2] * g[2]); u.gam.value = m.gam; u.sat.value = m.sat * lerp3(.95, 1.01, e)
}
const lerp3 = (a: number, b: number, t: number) => a + (b - a) * t
/** Capte la voûte dans un petit cube, à chaque changement de lumière. */
export const ciel = { vieux: true, cube: null as THREE.CubeCamera | null, scene: new THREE.Scene(),
  capter(r: THREE.WebGLRenderer, dome: THREE.Mesh) {
    if (!this.vieux || !(T.cielJour.image && T.cielSoir.image)) return; this.vieux = false
    if (!this.cube) { const rt = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false }); this.cube = new THREE.CubeCamera(.1, 200, rt); this.scene.add(new THREE.Mesh(dome.geometry, dome.material)); this.scene.children[0].frustumCulled = false; G.uEnv.value = rt.texture }
    sonde.value = 1; const clear = r.autoClear; r.autoClear = true; this.cube.update(r, this.scene); r.autoClear = clear; sonde.value = 0
  } }
export const currentMood = () => structuredClone(cur)
export function mixMood(a: Mood, b: Mood, t: number): Mood {
  const o: any = {}; for (const k of Object.keys(a) as (keyof Mood)[]) { const x = a[k], y = b[k]; o[k] = Array.isArray(x) ? x.map((v, i) => v + ((y as number[])[i] - v) * t) : (x as number) + ((y as number) - (x as number)) * t } return o
}
