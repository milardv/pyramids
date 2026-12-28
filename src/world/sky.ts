import * as THREE from 'three'
import { G, COMMON } from '../core/shade'

export const cloudiness = { value: .45 }
export const starlight = { value: 0 }
/** Voûte : dégradé, soleil, cirrus, étoiles. */
export function makeSky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: COMMON + `uniform float uCloud, uStar; varying vec3 vD;
    void main(){ vec3 d=normalize(vD); float y=d.y; float s=max(dot(d,uSunDir),0.);
      vec3 c=mix(uHorCol,uSkyCol,pow(clamp(y,0.,1.),.42)); c=mix(c,uFogSun,pow(s,5.)*.55*(1.-smoothstep(0.,.75,y)));
      vec3 hz=mix(uFogCol,uFogSun,pow(s,5.)*.75+pow(s,40.)*.25); 
      if(y>.0){ vec2 q=d.xz/(y+.16); float w=texture2D(uNoise,q*.05+uTime*.0006).r; float f=texture2D(uNoise,q*vec2(.11,.26)+w*.35+uTime*.0009).g*.6+texture2D(uNoise,q*vec2(.35,.8)+w*.5).g*.4;
        float cl=smoothstep(.56-.25*uCloud,.95,f*.75+w*.35)*smoothstep(.015,.28,y)*uCloud; vec3 cc=mix(uHorCol*1.05+uSkyCol*.25,uSunCol*.42,.30+.55*pow(s,3.)); c=mix(c,cc,cl*.75);
        if(uStar>0.){ vec3 g=floor(d*210.); float r=fract(sin(dot(g,vec3(12.9,78.2,37.7)))*43758.5); vec3 f3=fract(d*210.)-.5; c+=vec3(1.,.93,.82)*uStar*smoothstep(.9935,1.,r)*smoothstep(.38,.0,length(f3))*2.6*(.7+.3*sin(uTime*3.+r*999.)); float mw=smoothstep(.30,.0,abs(dot(d,normalize(vec3(.6,.35,-.5)))))*texture2D(uNoise,d.xz*1.4+d.y).g; c+=vec3(.20,.17,.24)*mw*mw*uStar*.55; }
      }
      c=mix(hz,c,smoothstep(-.01,.11,y)); 
      float disc=smoothstep(.99965,.99985,dot(d,uSunDir)); c+=uSunCol*(disc*26.+pow(s,900.)*2.2+pow(s,60.)*.12)*smoothstep(-.02,.02,y+.01);
      gl_FragColor=vec4(c,1.); }` })
  m.uniforms = { ...G, uCloud: cloudiness, uStar: starlight }
  const s = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), m); s.frustumCulled = false; s.renderOrder = 50; return s
}

export interface Mood { az: number; el: number; sun: [number, number, number]; sky: [number, number, number]; hor: [number, number, number]; gnd: [number, number, number]; fog: [number, number, number]; fogSun: [number, number, number]; dens: number; fall: number; base: number; cloud: number; star: number; exp: number }
/** Azimut en degrés depuis le nord vers l'est, hauteur en degrés. */
export const MOODS: Record<string, Mood> = {
  aube: { az: 88, el: 11, sun: [7.2, 4.1, 1.9], sky: [.20, .30, .52], hor: [.92, .56, .32], gnd: [.30, .19, .11], fog: [.62, .42, .29], fogSun: [2.1, 1.12, .46], dens: .00125, fall: .012, base: -30, cloud: .6, star: 0, exp: .86 },
  matin: { az: 112, el: 30, sun: [7.4, 5.7, 3.7], sky: [.17, .33, .66], hor: [.80, .68, .52], gnd: [.42, .30, .18], fog: [.68, .56, .42], fogSun: [1.35, .98, .60], dens: .0008, fall: .012, base: -30, cloud: .45, star: 0, exp: .60 },
  midi: { az: 150, el: 56, sun: [7.8, 6.7, 5.0], sky: [.13, .30, .70], hor: [.72, .70, .62], gnd: [.50, .38, .24], fog: [.70, .62, .50], fogSun: [1.0, .86, .64], dens: .0007, fall: .012, base: -30, cloud: .3, star: 0, exp: .41 },
  soir: { az: 262, el: 17, sun: [7.4, 4.3, 2.0], sky: [.18, .28, .52], hor: [1.0, .58, .30], gnd: [.36, .22, .12], fog: [.72, .45, .27], fogSun: [2.0, 1.0, .38], dens: .0010, fall: .012, base: -30, cloud: .7, star: 0, exp: .80 },
  crepuscule: { az: 268, el: 4, sun: [4.6, 1.7, .55], sky: [.10, .13, .30], hor: [.95, .36, .16], gnd: [.16, .09, .07], fog: [.40, .20, .14], fogSun: [1.8, .62, .18], dens: .0012, fall: .012, base: -30, cloud: .85, star: .25, exp: 1.15 },
  nuit: { az: 140, el: 42, sun: [.42, .55, .85], sky: [.012, .022, .060], hor: [.035, .05, .095], gnd: [.02, .022, .03], fog: [.03, .042, .075], fogSun: [.06, .075, .11], dens: .0009, fall: .012, base: -30, cloud: .35, star: 1, exp: 2.4 },
}
const cur: Mood = structuredClone(MOODS.aube)
export function applyMood(m: Mood, view: { final: THREE.ShaderMaterial }) {
  Object.assign(cur, structuredClone(m))
  const a = m.az * Math.PI / 180, e = m.el * Math.PI / 180
  G.uSunDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize()
  G.uSunCol.value.setRGB(...m.sun); G.uSkyCol.value.setRGB(...m.sky); G.uHorCol.value.setRGB(...m.hor); G.uGndCol.value.setRGB(...m.gnd); G.uFogCol.value.setRGB(...m.fog); G.uFogSun.value.setRGB(...m.fogSun)
  G.uFog.value.set(m.dens, m.fall, m.base, 1); cloudiness.value = m.cloud; starlight.value = m.star; view.final.uniforms.exposure.value = m.exp; view.final.uniforms.warm.value = 1
}
/** Obscurité des galeries : seule la torche compte. */
export function insideMood(view: { final: THREE.ShaderMaterial }) { G.uSkyCol.value.setRGB(.030, .027, .025); G.uHorCol.value.setRGB(.03, .025, .02); G.uGndCol.value.setRGB(.012, .010, .008); G.uFogCol.value.setRGB(.012, .010, .009); G.uFog.value.set(.012, 0, 0, 1); view.final.uniforms.exposure.value = .92; view.final.uniforms.warm.value = .3 }
export const currentMood = () => structuredClone(cur)
export function mixMood(a: Mood, b: Mood, t: number): Mood {
  const o: any = {}; for (const k of Object.keys(a) as (keyof Mood)[]) { const x = a[k], y = b[k]; o[k] = Array.isArray(x) ? x.map((v, i) => v + ((y as number[])[i] - v) * t) : (x as number) + ((y as number) - (x as number)) * t } return o
}
