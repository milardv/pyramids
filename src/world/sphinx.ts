import * as THREE from 'three'
import { surface, casts, type Surface } from '../core/shade'
import { T, model } from '../core/assets'
import { byName, dress } from './materials'
import { fbm, lerp, rng, smooth, vnoise } from './noise'

/** Le Sphinx, son enclos taillé dans le roc et les deux temples de Khéphren (relevé Lehner 1991, photos). */
export const SX = 327, SY = -40, SZ = 432
interface Chantier { h(x: number, z: number): number; add(o: THREE.Object3D): void; solid(x: number, z: number, hx: number, hz: number, y1: number, y0?: number): void }
type Tri = [number, number, number]

/** Repère du relevé : x vers l'est, y vers le nord, z depuis le sol de l'enclos. */
const LOCAL = `vec3 L=vec3(vP.x-${SX}.,${SZ}.-vP.z,vP.y+${-SY}.);`
const HEAD = /* glsl */ `
uniform sampler2D map, nrm;
float h2(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
// Assises : x hauteur de joint, y ton du bloc, zw pente
vec4 blocs(vec2 q, vec2 sz){
  float row=floor(q.y/sz.y); q.x+=h2(vec2(row,3.))*7.3; float w=sz.x*(.75+.6*h2(vec2(row,9.))); vec2 c=vec2(floor(q.x/w),row), f=vec2(fract(q.x/w)*w,fract(q.y/sz.y)*sz.y);
  vec2 e=min(f,vec2(w,sz.y)-f), aa=fwidth(q)*.75+.004; vec2 j=smoothstep(vec2(0.),vec2(.016)+aa,e); float fade=1.-smoothstep(.10,.34,max(aa.x,aa.y));
  vec2 s=(1.-j)*sign(f-vec2(w,sz.y)*.5)*vec2(1.,1.); return vec4(mix(1.,min(j.x,j.y),fade),h2(c+17.),s*fade);
}`
const ROC = /* glsl */ `${LOCAL}
vec2 q=abs(N.y)>.6?vP.xz:abs(N.x)>abs(N.z)?vP.zy:vP.xy; float far=length(vP-cameraPosition), nk=1.-smoothstep(40.,190.,far), m=smoothstep(.35,.65,vTint.a);
vec3 t=texture2D(map,q*.23).rgb; float l=dot(t,vec3(.3,.6,.1)), l2=dot(texture2D(map,q*.061).rgb,vec3(.33));
vec4 b=texture2D(nrm,q*.23), b2=texture2D(nrm,q*.9); vec4 n=texture2D(uNoise,vec2(q.x*.012,vP.y*.42)), n2=texture2D(uNoise,q*.045), n3=texture2D(uNoise,vec2(q.x*.05,vP.y*1.9));
vec3 roc=vTint.rgb*(.60+.62*l+.25*l2)*(.80+.24*n.r+.18*n3.g)*mix(vec3(1.),vec3(1.05,.97,.84),n2.g);
vec4 k=blocs(q+.05*(n2.xy-.5),vec2(.60,.27)); vec3 par=vTint.rgb*(.70+.40*l)*(.80+.34*k.y)*mix(vec3(1.06,.97,.80),vec3(.92,.95,.98),h2(vec2(k.y*31.,4.)))*mix(.52,1.,k.x)*(.86+.28*n2.r);
s.alb=mix(roc,par,m)*vec3(.62,.585,.54); s.ao=clamp(dot(vTint.rgb,vec3(.5)),.25,1.); s.rough=.93;
s.N=bump(N,q,(((b.xy*2.-1.)*.95+(b2.xy*2.-1.)*.55)*mix(1.,.45,m)+vec2(k.z,k.w)*.55*m+vec2(0.,(n3.r-.5)*.8)*(1.-m))*nk);`

const PEINT = /* glsl */ `${LOCAL}
vec2 q=abs(N.y)>.6?vP.xz:abs(N.x)>abs(N.z)?vP.zy:vP.xy; float tx=dot(texture2D(map,q*.3).rgb,vec3(.4)), aw=fwidth(L.z)+.004; vec3 c=vTint.rgb; float ay=abs(L.y), ao=clamp(dot(c,vec3(1.))/1.53,0.,1.);
vec3 bleu=vec3(.030,.095,.30), or=vec3(.80,.55,.16);
vec3 cru=vec3(.86,.80,.67)*ao*1.05, W=vec3(uFini.xyz); float nt=texture2D(uNoise,q*.21).r*1.1+texture2D(uNoise,q*.9).g*.35;
if(uFini.x+uFini.y+uFini.z<2.99) for(int i=0;i<40;i++){ vec4 t=uTache[i]; if(t.w==0.) continue; float g=floor(abs(t.w)/10.), r=abs(t.w)-g*10., m=smoothstep(r+.05,r-.12,distance(vP,t.xyz)+nt-.7); if(g<.5) W.x=max(W.x,m); else if(g<1.5) W.y=max(W.y,m); else W.z=max(W.z,m); }
#ifdef TETE
float a=vTint.a, XM=20.2, FOLD=16.43;
// plissé du némès : une bande large d'or, deux fines, séparées de bleu
float back=pow(clamp((FOLD-L.x)/5.3,0.,.97),1.7)*.93, tb=(L.z-16.1*back)/(1.-back);
float t=L.x>FOLD-.25?(ay>2.25?L.z+.16*(ay-5.):ay*(1.+.10*(L.z-19.))):tb; float u=fract(t/.48)*.48, w=max(fwidth(t),.004); w=min(w,.2);
float gold=smoothstep(-w,w,.24-abs(u-.24))*(1.-smoothstep(.20-w,.20+w,u)*(1.-smoothstep(.44-w,.44+w,u))); vec3 nem=mix(bleu,or,mix(gold,.55,smoothstep(.12,.3,w)));
float nm=smoothstep(.82,.95,a), bb=smoothstep(14.05,13.85,L.z)*step(17.2,L.x)*step(ay,1.6); { float kg=mix(gold,.55,smoothstep(.12,.3,w)); nem=mix(bleu*W.y+cru*(1.-W.y),mix(cru,or,W.z),kg); } c=mix(mix(cru,c,mix(W.x,W.y,bb)),nem*ao,nm);
// yeux, sourcils et fard, tracés sur le relief
float vis=1.-smoothstep(.12,.2,abs(a-.6)); if(vis>0.&&L.x>XM-2.9){
  float ey=1.07, ez=17.80, up=L.z-ez-.03*(ey-ay), lid=(ay<ey?.30:.27)*sqrt(max(0.,1.-sq((ay-ey)/.78)))*(up>0.?1.:.82), r=abs(up)-lid, in_=smoothstep(.86,.80,abs(ay-ey)), g=max(aw,.006);
  vec3 f=c, f0=c; f=mix(f,vec3(.015,.015,.02),(1.-smoothstep(.055-g,.055+g,abs(r-.03)))*in_);
  float far_=(1.-smoothstep(.085-g,.085+g,abs(L.z-17.76+.02*ay)))*smoothstep(1.66,1.72,ay); f=mix(f,bleu*.6,far_);
  float bz=18.36+.16*exp(-sq((ay-1.15)/.75))-.06*smoothstep(1.8,2.3,ay); f=mix(f,bleu*.7,(1.-smoothstep(.125-g,.125+g,abs(L.z-bz)))*smoothstep(.33,.39,ay));
  float bl=(1.-smoothstep(-.02-g,-.02+g,r))*step(abs(ay-ey),.78), d=length(vec2(ay-ey,L.z-ez-.05)); f=mix(f,vec3(.86,.82,.72),bl); f=mix(f,vec3(.13,.045,.015),bl*(1.-smoothstep(.265-g,.265+g,d))); f=mix(f,vec3(.008),bl*(1.-smoothstep(.13-g,.13+g,d))); s.rough=mix(s.rough,.25,bl*vis);
  c=mix(c,mix(f0,f,W.x),vis); }
#else
float u=abs(fract(L.z/.32)-.5)*2.; { float ks=1.-smoothstep(.42-aw*4.,.42+aw*4.,u); c=mix(c,mix(mix(cru,or,W.z),mix(cru,bleu,W.y),ks)*ao,smoothstep(.5,.9,vTint.a)); }
#endif
vec4 n2=texture2D(uNoise,q*.05); s.alb=c*.80*(.80+.36*tx)*(.93+.14*n2.r); s.rough=min(s.rough,.72); s.ao=ao; vec4 b=texture2D(nrm,q*.3); s.N=bump(N,q,(b.xy*2.-1.)*.22*(1.-smoothstep(30.,120.,length(vP-cameraPosition))));`

/** Peinture du Sphinx neuf : part finie du rouge, du bleu et de l'or, et taches posées (rayon + 10 × couleur). */
export const PEINTURE = { fini: { value: new THREE.Vector3(1, 1, 1) }, taches: Array.from({ length: 40 }, () => new THREE.Vector4(0, 0, 0, 0)), neuf: () => [corps.tete_neuf, corps.corps_neuf] }
let ROCHE: Surface, STELE: THREE.Material; const corps: Record<string, THREE.Object3D> = {}
export async function loadSphinx() {
  const uniforms = { map: { value: T.limestone.map }, nrm: { value: T.limestone.nrm } }; ROCHE = surface({ defines: { TINT: 1 }, uniforms, fragHead: HEAD, frag: ROC })
  const p = (tete: boolean) => surface({ defines: tete ? { TINT: 1, TETE: 1 } : { TINT: 1 }, uniforms: { ...uniforms, uTache: { value: PEINTURE.taches }, uFini: PEINTURE.fini }, fragHead: 'uniform sampler2D map, nrm; uniform vec4 uTache[40]; uniform vec3 uFini;', frag: PEINT })
  const M: Record<string, Surface> = { corps: ROCHE, tete: ROCHE, corps_neuf: p(false), tete_neuf: p(true) }; const k = Object.keys(M), m = await Promise.all(k.map(n => model(`sphinx_${n}.glb`)))
  k.forEach((n, i) => { dress(m[i]); m[i].traverse(o => { const x = o as THREE.Mesh; if (x.isMesh) x.material = M[n] }); m[i].position.set(SX, SY, SZ); corps[n] = m[i] })
  STELE = stele()
}

/** Stèle du Songe : Thoutmôsis IV offre à deux sphinx, sous le disque ailé ; le bas du texte est perdu. */
function stele() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 860; const g = c.getContext('2d')!, R = rng(8); g.fillStyle = '#808080'; g.fillRect(0, 0, 512, 860); g.strokeStyle = g.fillStyle = '#3c3c3c'; g.lineWidth = 4; g.lineCap = 'round'
  const P = (d: string, f = false) => { const p = new Path2D(d); f ? g.fill(p) : g.stroke(p) }; P('M40 170Q150 60 236 92M472 170Q362 60 276 92'); g.beginPath(); g.arc(256, 92, 22, 0, 7); g.fill(); for (let i = 0; i < 9; i++) P(`M${60 + i * 19} ${150 - i * 7}l-6 22M${452 - i * 19} ${150 - i * 7}l6 22`)
  for (const s of [1, -1]) { g.save(); g.translate(256, 0); g.scale(s, 1); P('M22 300H176V256Q170 238 150 240Q120 236 60 246Q34 250 26 280ZM150 240Q146 206 166 204Q184 206 180 226L186 244M176 262L214 262L214 272L176 272M22 300V322H222V300', false); P('M150 236L156 204L178 206L172 240Z', true); P('M232 322V240L226 206M232 262L204 244M232 322L240 262', false); g.beginPath(); g.arc(230, 196, 11, 0, 7); g.fill(); g.restore() }
  g.lineWidth = 2; for (let y = 352; y < 700; y += 36) { P(`M24 ${y}H488`); for (let x = 34; x < 480; x += 17 + R() * 6) { if (y > 590 && R() < (y - 560) / 150) continue; const k = Math.floor(R() * 7), a = x, b = y + 18; P(k === 0 ? `M${a} ${b - 9}v18` : k === 1 ? `M${a - 6} ${b}q3 -5 6 0t6 0` : k === 2 ? `M${a - 5} ${b - 6}h10v12h-10z` : k === 3 ? `M${a - 5} ${b + 8}l3 -14q6 -6 7 3l-2 11z` : k === 4 ? `M${a} ${b + 8}v-10a4 4 0 1 1 .1 0M${a - 5} ${b}h10` : k === 5 ? `M${a - 6} ${b + 4}q6 -12 12 0z` : `M${a - 6} ${b - 4}h12M${a - 6} ${b + 4}h12`) } }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter
  return surface({ uniforms: { gr: { value: t }, map: { value: T.granite.map } }, fragHead: 'uniform sampler2D gr, map;', frag: `vec3 g=texture2D(map,vP.zy*.8).rgb; float e=texture2D(gr,vUv).r; vec2 px=vec2(1./512.,1./860.); float f=step(.5,N.x); vec2 d=vec2(texture2D(gr,vUv+vec2(px.x,0.)).r-e,texture2D(gr,vUv+vec2(0.,px.y)).r-e); s.alb=vec3(dot(g,vec3(.33)))*vec3(.50,.40,.35)*mix(1.,.55+.9*e,f); s.rough=.7; s.N=bump(N,vUv,-d*2.2*f);` })
}

/** Bloc de carrière usé : boîte aux arêtes rongées, taille 1. */
function rocher(seed: number, wear: number) {
  const g = new THREE.BoxGeometry(1, 1, 1, 5, 4, 5), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)].sort((a, b) => b - a); const e = smooth(.28, .5, a[1]); const n = fbm(v.x * 3.1 + seed * 7 + v.y * 2, v.z * 3.1 + v.y * 2.7 + seed, 3) - .4; v.multiplyScalar(1 - wear * (.045 * e + .04 * smooth(.28, .5, a[2]) + .15 * n)); p.setXYZ(i, v.x, v.y, v.z) }
  g.computeVertexNormals(); const n = g.attributes.normal, w = new Map<string, THREE.Vector3>(); const key = (i: number) => p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3); for (let i = 0; i < p.count; i++) { const k = key(i); (w.get(k) ?? w.set(k, new THREE.Vector3()).get(k)!).add(new THREE.Vector3().fromBufferAttribute(n, i)) } for (let i = 0; i < p.count; i++) { const m = w.get(key(i))!.clone().normalize(); n.setXYZ(i, m.x, m.y, m.z) }
  const c = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const k = .74 + .2 * (p.getY(i) + .5); c.set([.74 * k, .58 * k, .40 * k, 0], i * 4) } g.setAttribute('tint', new THREE.BufferAttribute(c, 4)); return g
}
let BLOCS: THREE.BufferGeometry[]; const boite = () => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(24 * 4).map((_, i) => [.93, .86, .70, 1][i % 4]), 4)); return g }

export function buildSphinx(c: Chantier, now: boolean, blanc: THREE.Material) {
  const s = now ? '' : '_neuf'; c.add(corps['corps' + s]); c.add(corps['tete' + s]); BLOCS ??= [rocher(1, 1), rocher(2, 1.25), rocher(3, .8)]
  const m4 = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(); type B = { p: Tri; s: Tri; r?: Tri }
  const inst = (g: THREE.BufferGeometry, m: THREE.Material, l: B[]) => { if (!l.length) return; const im = new THREE.InstancedMesh(g, m, l.length); l.forEach((b, i) => im.setMatrixAt(i, m4.compose(new THREE.Vector3(...b.p), Q.setFromEuler(E.set(...(b.r ?? [0, 0, 0]), 'YXZ')), new THREE.Vector3(...b.s)))); im.computeBoundingSphere(); im.renderOrder = 4; c.add(casts(im)) }
  // le corps : collisions
  for (const [x, z, hx, hz, h] of [[-8, 0, 21, 5.6, 11], [-20, 0, 10, 9.4, 9], [15, 0, 7, 8.6, 9], [30.6, -4.45, 9.6, 2.9, 2.5], [30.6, 4.45, 9.6, 2.9, 2.5], [-10, 7.7, 7, 1.7, 1.9], [-10, -7.7, 7, 1.7, 1.9]] as number[][]) c.solid(SX + x, SZ + z, hx, hz, SY + h)
  if (now) {
    c.solid(SX - 2.6, SZ + 8.4, 2.8, 2.4, SY + 3.2); c.solid(SX - 13.2, SZ - 10.2, 2.1, 1.7, SY + 2.6)
    // chapelle entre les pattes : stèle du Songe, murets, socle de granite
    const sh = new THREE.Shape(); sh.moveTo(-1.09, 0); sh.lineTo(-1.09, 3.15); sh.quadraticCurveTo(-1.0, 3.6, 0, 3.62); sh.quadraticCurveTo(1.0, 3.6, 1.09, 3.15); sh.lineTo(1.09, 0); const sg = new THREE.ExtrudeGeometry(sh, { depth: .7, bevelEnabled: false, curveSegments: 10 }), u = sg.attributes.uv, q = sg.attributes.position; for (let i = 0; i < q.count; i++) u.setXY(i, q.getX(i) / 2.18 + .5, q.getY(i) / 3.62)
    const st = new THREE.Mesh(sg, STELE); st.rotation.y = Math.PI / 2; st.position.set(SX + 23.5, SY, SZ); c.add(casts(st)); c.solid(SX + 23.8, SZ, .6, 1.2, SY + 3.6)
    const mur: B[] = []; for (const z of [-1.38, 1.38]) for (let i = 0; i < 4; i++) mur.push({ p: [SX + 24.4 + i * .95, SY + .55 + .1 * (3 - i), z + SZ], s: [.98, 1.3 + .5 * (3 - i), .34] }); inst(BLOCS[2], ROCHE, mur); const gr = byName('granite'); inst(boite(), gr, [{ p: [SX + 31, SY, SZ], s: [1.25, .42, 1.25] }, { p: [SX + 31, SY + .42, SZ], s: [.85, .55, .85] }]); c.solid(SX + 31, SZ, .65, .65, SY + 1)
  }
  paroi(c, now); temples(c, now, blanc, inst)
}

/** Parois de l'enclos : le roc laissé par les carriers, en bancs durs et tendres. */
function paroi(c: Chantier, now: boolean) {
  const X0 = 330 - 47, X1 = 330 + 47, Z0 = SZ - 24, Z1 = SZ + 24, path: [number, number, number, number][] = [], st = .7; for (let x = X1; x > X0; x -= st) path.push([x, Z0, 0, -1]); for (let z = Z0; z < Z1; z += st) path.push([X0, z, -1, 0]); for (let x = X0; x <= X1; x += st) path.push([x, Z1, 0, 1])
  const N = 20, V: number[] = [], C: number[] = [], I: number[] = [], U: number[] = []; path.forEach(([x, z, dx, dz], i) => { const top = c.h(x + dx * 7.4, z + dz * 7.4) + .15, H = top - SY, end = Math.min(1, Math.min(i, path.length - 1 - i) * st / 5)
    for (let j = 0; j <= N; j++) { const t = Math.min(1, j / (N - 3)), y = SY - .4 + (H + .4) * t, lip = Math.max(0, j - (N - 3)) / 3, b = y * 1.05 + .03 * x, hard = vnoise(b * 1.15, 4.2), a = now ? 1 : .3; const e = a * (1.25 * smooth(.62, .3, hard) * (.5 + vnoise(x * .16 + z * .13, y * .3)) + .55 * fbm(x * .3 + z * .27, y * .9, 3)); const o = .35 + e * end + t * .7 + lip * 5.9; V.push(x + dx * o, y + (lip ? lip * .1 : 0), z + dz * o); U.push(0, 0); const k = (.62 + .38 * smooth(.35, .7, hard)) * lerp(.72, 1, t) * (now ? 1 : 1.08); C.push(.88 * k, .74 * k, .52 * k, 0) } if (i) { const p = (i - 1) * (N + 1), n = i * (N + 1); for (let j = 0; j < N; j++) I.push(p + j, p + j + 1, n + j, n + j, p + j + 1, n + j + 1) } })
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('tint', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals(); let face = 0; for (let i = 20; i < 100; i++) for (let j = 4; j < 14; j++) face += g.attributes.normal.getZ(i * (N + 1) + j); if (face < 0) { for (let i = 0; i < I.length; i += 3) { const a = I[i]; I[i] = I[i + 1]; I[i + 1] = a } g.setIndex(I); g.computeVertexNormals() }
  g.computeBoundingSphere(); const m = new THREE.Mesh(g, ROCHE); m.renderOrder = 4; c.add(casts(m)); c.solid(330, Z0 - 2.2, 47, 1.7, SY + 6); c.solid(330, Z1 + 2.2, 47, 1.7, SY + 6); c.solid(X0 - 2.2, SZ, 1.7, 24, SY + 6)
}

/** Temple du Sphinx, à l'est des pattes, et temple de la vallée, au sud. Aujourd'hui : gros œuvre rongé ; sous Khéphren : parement et granite. */
function temples(c: Chantier, now: boolean, blanc: THREE.Material, inst: (g: THREE.BufferGeometry, m: THREE.Material, l: { p: Tri; s: Tri; r?: Tri }[]) => void) {
  const R = rng(77), L: { p: Tri; s: Tri; r?: Tri }[][] = [[], [], []], W: { p: Tri; s: Tri }[] = [], G: { p: Tri; s: Tri; r?: Tri }[] = [], A: { p: Tri; s: Tri }[] = []
  const wall = (x0: number, z0: number, x1: number, z1: number, th: number, H: number, ruin = .35) => { const len = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / len, dz = (z1 - z0) / len, y = Math.min(c.h(x0, z0), c.h(x1, z1), c.h((x0 + x1) / 2, (z0 + z1) / 2)) - .5, ax = Math.abs(dx) > .5
    c.solid((x0 + x1) / 2, (z0 + z1) / 2, ax ? len / 2 : th / 2, ax ? th / 2 : len / 2, y + H * (now ? 1 - ruin : 1)); if (!now) { W.push({ p: [(x0 + x1) / 2, y, (z0 + z1) / 2], s: ax ? [len, H, th] : [th, H, len] }, { p: [(x0 + x1) / 2, y + H, (z0 + z1) / 2], s: ax ? [len + .5, .55, th + .5] : [th + .5, .55, len + .5] }); return }
    for (let h = 0, row = 0; h < H; row++) { const bh = 1.15 + R() * .75; for (let s = -R() * 1.6; s < len; ) { const bl = 1.9 + R() * 2.3, m = s + bl / 2; const lim = H * (1 - ruin * 2 * vnoise((x0 + dx * m) * .13 + 5, (z0 + dz * m) * .13)); if (h + bh * .5 < lim && m > 0 && m < len + .6) L[Math.floor(R() * 3)].push({ p: [x0 + dx * m + (R() - .5) * .16, y + h + bh / 2, z0 + dz * m + (R() - .5) * .16], s: ax ? [bl * 1.09, bh * 1.10, th * (.98 + R() * .2)] : [th * (.98 + R() * .2), bh * 1.10, bl * 1.09], r: [(R() - .5) * .02, (R() - .5) * .04, (R() - .5) * .02] }); s += bl } h += bh } }
  const pillar = (x: number, z: number, w: number, H: number) => { const y = c.h(x, z) - .4, h = now ? H * (.35 + R() * .75) : H; G.push({ p: [x, y, z], s: [w, Math.min(h, H), w] }); c.solid(x, z, w / 2, w / 2, y + Math.min(h, H)) }
  const beam = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => G.push({ p: [x, y, z], s: [sx, sy, sz] })
  { // temple du Sphinx : cour à piliers, deux portes à l'est
    const x0 = 382, x1 = 424, z0 = 409, z1 = 455, H = 6.6; wall(x0, z0, x0, z1, 3, H, .3); wall(x0 + 1.5, z0, x1, z0, 3, H, .3); wall(x0 + 1.5, z1, x1, z1, 3, H, .34); for (const [a, b] of [[z0, z0 + 6], [z0 + 10, z1 - 10], [z1 - 6, z1]]) wall(x1, a, x1, b, 2.8, H, .5)
    for (const z of [418, 446]) { wall(391, z, 400, z, 2.2, H, .45); wall(406, z, 415, z, 2.2, H, .45) } for (const x of [390, 416]) { wall(x, 422, x, 428, 2.2, H, .5); wall(x, 436, x, 442, 2.2, H, .5) } for (let i = 0; i < 6; i++) { pillar(394.5 + i * 3.7, 421.5, 1.15, 4.6); pillar(394.5 + i * 3.7, 442.5, 1.15, 4.6) } A.push({ p: [403, c.h(403, 432) - .42, 432], s: [27, .46, 21] }) }
  { // temple de la vallée : massif, salle en T à piliers de granite
    const x0 = 382, x1 = 424, z0 = 466, z1 = 508, H = 11.5; wall(x0, z0, x0, z1 - 25, 4.2, H, .16); wall(x0, z1 - 20, x0, z1, 4.2, H, .16); wall(x0 + 2, z0, x1, z0, 4.2, H, .14); wall(x0 + 2, z1, x1, z1, 4.2, H, .2); for (const [a, b] of [[z0, z0 + 7], [z0 + 11, z1 - 11], [z1 - 7, z1]]) wall(x1, a, x1, b, 4.0, H, .22)
    wall(393, 473, 393, 484.5, 4.5, H * .8, .2); wall(393, 489.5, 393, 501, 4.5, H * .8, .2); const y = c.h(404, 487) - .4; for (let i = 0; i < 6; i++) { const z = 474.5 + i * 5; G.push({ p: [412, y, z], s: [1.05, 4.2, 1.05] }); c.solid(412, z, .53, .53, y + 4.2); if (i < 5) beam(412, y + 4.2, z + 2.5, 1.05, 1.05, 5.02) } for (let i = 0; i < 4; i++) for (const z of [484.4, 489.6]) { const x = 399 + i * 3.6; G.push({ p: [x, y, z], s: [1.05, 4.2, 1.05] }); c.solid(x, z, .53, .53, y + 4.2) } for (const z of [484.4, 489.6]) beam(405.5, y + 4.2, z, 13, 1.05, 1.05); A.push({ p: [408, y, 487], s: [30, .46, 40] }) }
  const b = boite(); L.forEach((l, i) => inst(BLOCS[i], ROCHE, l)); inst(b, blanc, W); inst(b, byName('granite'), G); inst(b, now ? ROCHE : blanc, A)
}
