import * as THREE from 'three'
import { surface, type Surface } from '../core/shade'
import { T } from '../core/assets'

type Opt = { scale?: number; tint?: [number, number, number]; sat?: number; bump?: number; rough?: number; double?: boolean; sway?: number; trans?: number; vert?: string; head?: string; uniforms?: Record<string, THREE.IUniform> }
const cache = new Map<string, Surface>()

/** Matière texturée standard, teintée par sommet. */
export function textured(set: keyof typeof T, o: Opt = {}): Surface {
  const s = T[set] as { map: THREE.Texture; nrm: THREE.Texture }; const t = o.tint ?? [1, 1, 1]
  return surface({
    defines: { TINT: 1 }, uniforms: { map: { value: s.map }, nrm: { value: s.nrm }, ...(o.uniforms ?? {}) }, side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    vertHead: o.head, vert: (o.vert ?? '') + (o.sway ? `{ vec3 wp=(m*vec4(p,1.)).xyz; float k=max(0.,p.y-1.); float a=${o.sway.toFixed(3)}*k; p.x+=a*.05*sin(uTime*1.1+wp.x*.2+wp.z*.13)+a*.018*sin(uTime*3.7+wp.x*2.+p.y*3.); p.z+=a*.04*cos(uTime*.9+wp.z*.2); }` : ''),
    fragHead: 'uniform sampler2D map, nrm;',
    frag: `vec2 q=vUv*${(o.scale ?? 1).toFixed(3)}; vec4 t4=texture2D(map,q); vec3 t=t4.rgb; vec4 b=texture2D(nrm,q); float l=dot(t,vec3(.3,.6,.1)); s.ao=t4.a;
    s.alb=mix(vec3(l),t,${(o.sat ?? 1).toFixed(2)})*vec3(${t.map(x => x.toFixed(3)).join(',')})*vTint.rgb; s.N=bump(N,q,(b.xy*2.-1.)*${(o.bump ?? 1).toFixed(2)}); s.rough=clamp(b.z*${(o.rough ?? 1).toFixed(2)},.05,1.); s.trans=${(o.trans ?? 0).toFixed(2)};`,
  })
}
function plain(col: [number, number, number], rough: number, metal: number, extra = '', o: Opt = {}): Surface {
  return surface({ defines: { TINT: 1 }, side: o.double ? THREE.DoubleSide : THREE.FrontSide, uniforms: o.uniforms, vertHead: o.head,
    vert: (o.vert ?? '') + (o.sway ? `{ vec3 wp=(m*vec4(p,1.)).xyz; float k=max(0.,p.y-1.); float a=${o.sway.toFixed(3)}*k; p.x+=a*.05*sin(uTime*1.1+wp.x*.2+wp.z*.13)+a*.022*sin(uTime*3.7+wp.x*2.+p.y*3.); p.z+=a*.04*cos(uTime*.9+wp.z*.2); }` : ''),
    frag: `s.alb=vec3(${col.join(',')})*vTint.rgb; s.rough=${rough.toFixed(2)}; s.metal=${metal.toFixed(2)}; s.trans=${(o.trans ?? 0).toFixed(2)}; ${extra}` })
}

/** Correspondance entre les noms de matière des modèles Blender et celles du jeu. */
export function byName(name: string): Surface {
  let m = cache.get(name); if (m) return m
  const n = name.replace(/\.\d+$/, '')
  switch (n) {
    case 'ember': m = surface({ defines: { TINT: 1 }, frag: 'vec4 n=texture2D(uNoise,vUv*2.2); s.alb=vec3(.030,.020,.014); s.emi=vec3(1.9,.42,.05)*smoothstep(.55,.85,n.r+.15*sin(uTime*2.+n.g*9.)); s.rough=.95;' }); break
    case 'wood': m = textured('wood', { scale: .8, tint: [1.05, .95, .85] }); break
    case 'linen': m = textured('linen', { scale: 1.6, sat: 0, tint: [2.0, 1.78, 1.42], double: true, trans: .35, bump: .6 }); break
    case 'mud': m = textured('mud', { scale: .5, tint: [2.0, 1.85, 1.7], double: true }); break
    case 'bark': m = textured('bark', { scale: 1.2, tint: [2.3, 1.9, 1.5], double: true, sway: .1 }); break
    case 'thatch': m = textured('thatch', { scale: 1.6, tint: [3, 2.4, 1.5], double: true }); break
    case 'granite': m = textured('granite', { scale: 2.7, sat: .45, tint: [.66, .60, .58], rough: .75, bump: .3 }); break
    case 'limestone': m = textured('limestone', { scale: 1, sat: .5, tint: [1.05, .98, .86] }); break
    case 'white': m = textured('limestone', { scale: .7, sat: .12, tint: [1.5, 1.45, 1.34], bump: .6 }); break
    case 'leaf': m = plain([.115, .165, .045], .62, 0, '', { double: true, sway: .1, trans: .7 }); break
    case 'clay': m = plain([.42, .19, .09], .8, 0, 's.alb*=.8+.4*texture2D(uNoise,vUv*2.).r;'); break
    case 'rope': m = plain([.42, .31, .17], .95, 0, 's.alb*=.7+.5*step(.5,fract((vP.x+vP.y+vP.z)*14.));'); break
    case 'copper': m = plain([.85, .42, .22], .38, 1); break
    case 'gold': m = plain([1.0, .66, .24], .24, 1, 's.rough+=.12*texture2D(uNoise,vUv*3.).r;', { double: true }); break
    case 'lapis': m = plain([.015, .045, .30], .2, 0, 'float k=texture2D(uNoise,vP.xy*.0+vUv*2.3+vP.zy*.0).b; s.alb+=vec3(.55,.38,.1)*step(.80,k)*.6; s.alb*=.7+.6*k;', { double: true }); break
    case 'turq': m = plain([.02, .36, .33], .3, 0, '', { double: true }); break
    case 'carn': m = plain([.52, .045, .012], .22, 0, 's.emi=vec3(.05,.004,.0);', { double: true }); break
    case 'eye': m = plain([.012, .011, .014], .12, 0, '', { double: true }); break
    case 'skin': m = surface({ uniforms: { map: { value: T.skinGltf } }, fragHead: 'uniform sampler2D map;', frag: 's.alb=texture2D(map,vUv).rgb*vec3(.62,.46,.36); s.rough=.55; s.sss=vec3(1.,.42,.24);' }); break
    default: m = plain([.5, .45, .4], .9, 0)
  }
  cache.set(name, m); return m
}
export const glow = { value: new THREE.Color(1, .62, .22) }
export const glowPower = { value: 6 }
cache.set('glow', surface({ defines: { TINT: 1 }, uniforms: { uGlow: glow, uPow: glowPower }, fragHead: 'uniform vec3 uGlow; uniform float uPow;', frag: 'float f=pow(max(dot(N,normalize(cameraPosition-vP)),0.),1.2); s.alb=vec3(0.); s.rough=1.; s.emi=uGlow*vTint.rgb*uPow*(.35+.65*f);' }))

/** Remplace les matières d'un modèle chargé. */
export function dress(o: THREE.Object3D, shadow = true) {
  o.traverse(c => { const m = c as THREE.Mesh; if (!m.isMesh) return
    if (!m.geometry.attributes.tint) m.geometry.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 4).fill(1), 4))
    m.material = byName((m.material as THREE.Material).name); if (shadow) m.layers.enable(1) })
  return o
}
