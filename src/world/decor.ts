import * as THREE from 'three'
import type { World } from './world'
import type { Site, Stop } from './sites'
import { surface, casts, G, MIROIR } from '../core/shade'
import { T } from '../core/assets'
import { scatter, type Place } from './props'
import { byName, textured } from './materials'
import { loadSphinx, buildSphinx } from './sphinx'
import { fbm, lerp, rng, clamp, smooth } from './noise'

interface Floor { a: [number, number, number]; b: [number, number, number]; r: number }
interface Box { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }
const white = () => textured('limestone', { scale: .35, sat: .2, tint: [1.28, 1.2, 1.04], bump: .7 })
const worn = () => textured('limestone', { scale: .3, sat: .45, tint: [.92, .84, .70] })
let WHITE: THREE.Material, WORN: THREE.Material

/** Boîte aux UV en mètres. */
export function box(w: number, h: number, d: number, taper = 0) {
  const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; if (taper) for (let i = 0; i < p.count; i++) if (p.getY(i) > h / 2) { p.setX(i, p.getX(i) * (1 - taper * h / w * 2)); p.setZ(i, p.getZ(i) * (1 - taper * h / d * 2)) }
  for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)) > .5 ? [p.getZ(i), p.getY(i)] : Math.abs(n.getY(i)) > .5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)]; u.setXY(i, a[0], a[1]) } g.computeVertexNormals(); g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(p.count * 4).fill(1), 4)); return g
}

/** Tout ce qui entoure les pyramides. */
export class Decor {
  group = new THREE.Group(); private cache = new Map<string, { g: THREE.Group; floors: Floor[]; boxes: Box[] }>(); private cur: { g: THREE.Group; floors: Floor[]; boxes: Box[] } | null = null
  constructor(readonly w: World) {}
  async load() { await loadSphinx() }
  private key(site: Site, stop: Stop) { return site.id === 'gizeh' ? 'gizeh' + (stop.past ? stop.year >= -2500 ? '3' : stop.year >= -2560 ? '2' : '1' : '0') : site.id + (stop.past ? stop.year >= -2650 ? '2' : '1' : '0') }
  hideAll() { if (this.cur) this.cur.g.visible = false }
  set(site: Site, stop: Stop) { WHITE ??= white(); WORN ??= worn(); this.hideAll(); const k = this.key(site, stop); let c = this.cache.get(k); if (!c) { c = { g: new THREE.Group(), floors: [], boxes: [] }; this.cur = c; if (site.id === 'gizeh') this.gizeh(c, +k.slice(-1)); else if (site.id === 'saqqarah') this.saqqarah(c, +k.slice(-1)); else this.dahchour(c, +k.slice(-1)); this.cache.set(k, c); this.group.add(c.g) } this.cur = c; c.g.visible = true }
  private h(x: number, z: number) { return this.w.terrain.height(x, z) }
  private add(o: THREE.Object3D) { this.cur!.g.add(o); return o }
  private inst(g: THREE.BufferGeometry, m: THREE.Material, list: { x: number; y: number; z: number; yaw?: number; s?: [number, number, number]; rz?: number; rx?: number }[], shadow = true) { if (!list.length) return; const im = new THREE.InstancedMesh(g, m, list.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); list.forEach((p, i) => im.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, p.y, p.z), Q.setFromEuler(E.set(p.rx ?? 0, p.yaw ?? 0, p.rz ?? 0, 'YXZ')), new THREE.Vector3(...(p.s ?? [1, 1, 1]))))); im.computeBoundingSphere(); if (shadow) casts(im); im.renderOrder = 4; this.add(im); return im }
  private solid(x: number, z: number, hx: number, hz: number, y1: number, y0 = -1e3) { this.cur!.boxes.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0, y1 }) }
  private rocks(n: number, area: (r: () => number) => [number, number], seed: number, smax = 1.3) { const R = rng(seed), L: Place[][] = [[], [], []]; for (let i = 0; i < n; i++) { const [x, z] = area(R); const s = .12 + Math.pow(R(), 4) * smax; L[i % 3].push({ x, y: this.h(x, z) - s * .12, z, yaw: R() * 6.28, rx: R() * .5, rz: R() * .5, s }) } ['rock_a', 'rock_b', 'rock_c'].forEach((k, i) => this.add(scatter(k, L[i]))) }
  private palms(list: Place[], near: number) { const c = this.w.site.spawn; void c; const hi = list.filter((_, i) => i < near); this.add(scatter('palm_a', hi.filter((_, i) => i % 2 === 0))); this.add(scatter('palm_b', hi.filter((_, i) => i % 2 === 1))); this.add(scatter('palm_lo', list.slice(near), { shadow: false })) }

  private gizeh(c: { floors: Floor[]; boxes: Box[] }, era: number) {
    const now = era === 0, R = rng(21)
    this.rocks(420, r => { const a = r() * 6.28, d = 126 + Math.pow(r(), 1.7) * 190; return [Math.cos(a) * d * 1.05, Math.sin(a) * d] }, 5); if (now) this.rocks(260, r => { const s = Math.floor(r() * 4), t = (r() * 2 - 1) * 116, d = 115.5 + r() * r() * 8; return s === 0 ? [t, d] : s === 1 ? [d, t] : s === 2 ? [t, -d] : [-d, t] }, 9, 1.0)
    // mastabas : cimetières ouest et est
    if (now || era >= 2) { const L: any[] = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { if (R() < .12) continue; const x = -178 - i * 31, z = -88 + j * 24, k = now ? .55 + R() * .4 : 1; L.push({ x, y: this.h(x, z) - .8, z, s: [1, k, 1] }); this.solid(x, z, 11.5, 5.4, this.h(x, z) - .8 + 5.2 * k) } for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { const x = 272 + i * 34, z = -70 + j * 36, k = now ? .5 + R() * .4 : 1; L.push({ x, y: this.h(x, z) - .8, z, yaw: Math.PI / 2, s: [1, k, 1] }); this.solid(x, z, 5.4, 11.5, this.h(x, z) - .8 + 5.2 * k) } this.inst(box(23, 5.2, 10.8, .11), now ? WORN : WHITE, L) }
    if (now) {
      // entrée d'origine : chevrons géants au-dessus de la porte
      const g = box(1.15, 4.4, 2.2); const X = 7.3; for (const [y, z] of [[17.6, -101.6], [20.1, -100.6]]) for (const s of [-1, 1]) { this.inst(g, WORN, [{ x: X + s * 1.75, y: y, z, rz: s * .72 }]) } this.inst(box(3.4, 1.4, 2.2), WORN, [{ x: X, y: 15.0, z: -103.2 }, { x: X - 3.3, y: 15.2, z: -102.8 }, { x: X + 3.4, y: 15.1, z: -102.9 }]); this.inst(box(1.1, 1.3, .6), byName('eye'), [{ x: X, y: 16.45, z: -102.35 }])
      // escalier moderne vers le tunnel
      const n = 30, st: any[] = []; for (let i = 0; i < n; i++) { const t = i / (n - 1); st.push({ x: lerp(-15.5, -1.6, t), y: lerp(-.2, 6.6, t) - 1.9, z: lerp(-116.6, -111.9, t) }) } this.inst(box(.62, 2.12, 1.5), WORN, st); this.inst(box(4.2, 5.4, 3.4), WORN, [{ x: .3, y: 1.23, z: -111.6 }]); this.inst(box(.05, .95, .05), byName('copper'), st.filter((_, i) => i % 4 === 0).map(s => ({ ...s, y: s.y + 2.1, z: s.z - .7 })))
      c.floors.push({ a: [-16.2, 0, -116.8], b: [-1.6, 6.64, -111.9], r: .82 }, { a: [-1.8, 6.63, -111.7], b: [1.9, 6.63, -111.7], r: 1.35 }, { a: [0, 6.63, -111.8], b: [0, 6.63, -107.5], r: 1.1 })
      // derniers blocs du parement, encore ajustés
      const cg = new THREE.BufferGeometry(); { const w = 1.0, h = 1.45, d = 2.1, k = h / 1.272; const P = [[-w, 0, 0], [w, 0, 0], [w, h, -k], [-w, h, -k], [-w, 0, -d], [w, 0, -d], [w, h, -d], [-w, h, -d]]; const F = [[0, 1, 2, 3], [3, 2, 6, 7], [1, 5, 6, 2], [4, 0, 3, 7]]; const V: number[] = [], U: number[] = [], I: number[] = []; F.forEach(f => { const o = V.length / 3; f.forEach((i, j) => { V.push(...P[i]); U.push(j === 1 || j === 2 ? 2 : 0, j > 1 ? 1.8 : 0) }); I.push(o, o + 1, o + 2, o, o + 2, o + 3) }); cg.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); cg.setIndex(I); cg.computeVertexNormals(); cg.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(V.length / 3 * 4).fill(1), 4)) }
      this.inst(cg, WHITE, Array.from({ length: 9 }, (_, i) => ({ x: 22 + i * 2.004, y: 0, z: -115.4, yaw: Math.PI, s: [1, 1 - .012 * (i % 3), 1] as [number, number, number] }))); this.solid(30, -114.6, 9.2, 1.6, 1.4)
      this.cairo()
      // escalier de pierre vers l'entrée haute de Khéphren
      { const k = 44, l: any[] = []; for (let i = 0; i < k; i++) { const t = i / (k - 1); l.push({ x: lerp(-342.4, -323.1, t), y: lerp(9.9, 21.5, t) - 1.9, z: lerp(244.3, 253.4, t) }) } this.inst(box(.56, 1.92, 1.6), WORN, l); this.inst(box(4.4, 4.2, 4.4), WORN, [{ x: -321.4, y: 17.32, z: 254.0 }]); this.inst(box(.05, .95, .05), byName('copper'), l.filter((_, i) => i % 4 === 0).map(s => ({ ...s, y: s.y + 1.9, z: s.z - .74 }))); c.floors.push({ a: [-343.2, 10, 244], b: [-323.1, 21.53, 253.4], r: .85 }, { a: [-323.4, 21.53, 253.4], b: [-320.2, 21.53, 253.4], r: 1.3 }, { a: [-321.6, 21.54, 253.2], b: [-321.6, 21.54, 259], r: 1.0 }) }
    }
    if (now || era >= 2) this.basalte(now)
    if (now || era === 3) { buildSphinx({ h: (x, z) => this.h(x, z), add: o => this.add(o), solid: (...a) => this.solid(...a) }, now, WHITE)
      // chaussée de Khéphren
      const cs: any[] = []; for (let i = 0; i < 62; i++) { const u = i / 61, x = lerp(-205, 379, u), z = lerp(356, 487, u); cs.push({ x, y: this.h(x, z) - .9, z, yaw: -.221, s: [10.2, now ? .95 : 1.1, 5] }); if (!now) for (const s of [-1, 1]) cs.push({ x: x - .22 * s * 2.6, y: this.h(x, z) - .2, z: z + s * 2.6, yaw: -.221, s: [10.2, 3.2, .8] }) } this.inst(box(1, 1, 1), now ? WORN : WHITE, cs) }
    if (!now) { this.add(this.water(900, 300, 1500, 2900)) }
    // palmeraie de la vallée
    const P: Place[] = []; let g = 0; while (P.length < (now ? 260 : 620) && g++ < 6000) { const x = 380 + R() * 800, z = -700 + R() * 1700; const y = this.h(x, z); if (y > -37.5 || y < -42.2 || fbm(x * .012, z * .012, 2) < .47) continue; P.push({ x, y: y - .1, z, yaw: R() * 6.28, s: .75 + R() * .5 }) } this.palms(P, 0)
    const near: Place[] = []; for (const [x, z] of [[392, 398], [398, 404], [385, 510], [402, 516], [470, 420], [462, 400], [455, 512], [474, 498]]) near.push({ x, y: this.h(x, z) - .1, z, yaw: R() * 6, s: .8 + R() * .4 }); this.palms(near, 8)
    const sh: Place[] = []; for (let i = 0; i < 90; i++) { const x = -300 + R() * 640, z = -330 + R() * 900; if (Math.max(Math.abs(x), Math.abs(z)) < 135) continue; sh.push({ x, y: this.h(x, z), z, yaw: R() * 6, s: .5 + R() * .8 }) } this.add(scatter('shrub', sh))
  }
  private cairo() {
    const R = rng(77), L: any[] = []; const m = surface({ defines: { TINT: 1 }, frag: `vec3 q=vP; vec2 u=abs(N.x)>.5?q.zy:q.xy; float id=hash1(floor(q.x/24.)*3.+floor(q.z/20.)*71.); vec3 c=mix(vec3(.62,.48,.34),mix(vec3(.50,.27,.17),vec3(.70,.60,.48),step(.5,id)),step(.35,id)); float w=0.; if(N.y<.5){ vec2 f=fract(u/vec2(3.1,3.)); float k=1.-smoothstep(500.,1100.,length(vP-cameraPosition)); w=step(.32,f.x)*step(f.x,.68)*step(.3,f.y)*step(f.y,.75)*k; } s.alb=c*mix(1.,.28,w)*(.8+.3*id); s.rough=.9;` })
    for (let i = 0; i < 2600; i++) { let x: number, z: number; if (R() < .72) { x = 640 + Math.pow(R(), 1.3) * 2300; z = -1500 + R() * 3300 } else { x = -500 + R() * 1500; z = -480 - R() * 1500 } if (x < 780 && Math.abs(z - 250) < 260 && R() < .6) continue; const hh = 9 + Math.pow(R(), 2.6) * 38 + smooth(700, 2200, x) * R() * 22; L.push({ x, y: -42, z, yaw: Math.round(R() * 3) * .06, s: [10 + R() * 14, hh, 10 + R() * 14] }) }
    this.inst(box(1, 1, 1), m, L, false); const mi: any[] = []; for (let i = 0; i < 16; i++) mi.push({ x: 720 + R() * 1200, y: -42, z: -1100 + R() * 2400, s: [2.6, 46 + R() * 22, 2.6] }); this.inst(box(1, 1, 1, .0), WORN, mi, false)
  }
  /** Dallage de basalte du temple haut de Khéops : poli comme un miroir à l'époque, usé et troué aujourd'hui. */
  private basalte(now: boolean) {
    const X = 136, Z = 0, W = 28, D = 42; let y = -1e9; for (let i = 0; i <= 14; i++) for (let j = 0; j <= 21; j++) y = Math.max(y, this.h(X + (i / 14 - .5) * W, Z + (j / 21 - .5) * D)); y += .05
    const m = surface({ defines: now ? { USE: 1 } : {}, uniforms: { map: { value: T.granite.map }, nrm: { value: T.granite.nrm } }, fragHead: 'uniform sampler2D map, nrm;' + MIROIR, frag: `
      vec2 q=vP.xz; vec4 n=texture2D(uNoise,q*.055), n2=texture2D(uNoise,q*.31); vec2 z=q+(n.gb-.5)*.26; float r=floor(z.y/1.05), l=.8+.75*hash1(r*3.7), x=z.x+hash1(r)*5., c=floor(x/l); vec2 f=vec2(fract(x/l)*l,fract(z.y/1.05)*1.05), e=min(f,vec2(l,1.05)-f); float D=length(vP-cameraPosition), h=hash1(c*5.1+r*13.), j=mix(smoothstep(.004,.016+D*.0012,min(e.x,e.y)),.93,smoothstep(8.,26.,D)); // les joints se fondent avant de scintiller
      vec4 b=texture2D(nrm,q*1.3+h); float g=dot(texture2D(map,q*1.3+h).rgb,vec3(.33)); s.alb=vec3(.050,.053,.058)*(.55+1.1*g)*(.75+.5*h); vec2 dn=(b.xy*2.-1.)*.05+(vec2(h,hash1(h*91.))-.5)*.006; float sable=smoothstep(.52,.80,n.r*.7+n2.g*.4);
      #ifdef USE
      if(N.y>.5&&(hash1(c*2.3+r*7.9)<.24||n.r<.30)) discard; s.alb=mix(s.alb*3.2+.03,vec3(.62,.46,.29),max(sable,.22)); s.rough=.72; s.N=bump(N,q,(b.xy*2.-1.)*.6+(n2.gb-.5)*.5); s.ao=mix(.35,1.,j);
      #else
      sable*=.55; s.alb=mix(s.alb,vec3(.62,.46,.29),sable*.8)*mix(.25,1.,j); s.rough=mix(.16,.8,sable); if(N.y>.5){ s.N=normalize(vec3(dn.x,1.,dn.y)); float fr=.05+.95*pow(1.-max(dot(normalize(cameraPosition-vP),s.N),0.),4.5); s.emi=miroir(vP,s.N,dn*vec2(.5,.9),.10+n2.r*.25)*fr*(1.-sable)*j*.9; }
      #endif` })
    const g = new THREE.BoxGeometry(W, .5, D).translate(0, -.25, 0), o = new THREE.Mesh(g, m); o.position.set(X, y, Z); o.renderOrder = 21; this.add(o); if (!now) this.w.view.refleter(o, 70)
    this.cur!.floors.push({ a: [X, y, Z - D / 2 + W / 2 - 1], b: [X, y, Z + D / 2 - W / 2 + 1], r: W / 2 })
  }
  water(x: number, z: number, w: number, d: number) {
    const m = surface({ transparent: true, uniforms: { rip: { value: T.ripple } }, fragHead: 'uniform sampler2D rip;' + MIROIR, frag: `vec2 q=vP.xz; float D=length(vP-cameraPosition); vec2 a=texture2D(uNoise,q*.05+vec2(uTime*.012,uTime*.006)).rg+texture2D(uNoise,q*.017-vec2(uTime*.004,-uTime*.007)).gr-1.; s.N=normalize(vec3(a.x*.16,1.,a.y*.16)); s.alb=vec3(.045,.062,.040); s.rough=.09; float fr=pow(1.-max(dot(normalize(cameraPosition-vP),s.N),0.),4.); s.emi=miroir(vP,s.N,s.N.xz*vec2(.10,.22),.02)*(.06+.80*fr); alpha=.94;` })
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); o.position.set(x, this.w.site.water!, z); o.renderOrder = 55; this.w.view.refleter(o, 400); return o
  }

  private saqqarah(c: { floors: Floor[]; boxes: Box[] }, era: number) {
    const now = era === 0, full = era === 2; this.rocks(520, r => { const a = r() * 6.28, d = 66 + r() * 260; return [Math.cos(a) * d * .8, Math.sin(a) * d] }, 15, .9)
    if (era !== 1) { // enceinte à redans, 277 x 544 m, 10,5 m de haut
      const X = 138.5, Z0 = -250, Z1 = 294, g1 = box(2.1, 10.5, 1.4), g2 = box(2.1, 10.5, .8), A: any[] = [], B: any[] = []; const at = (x: number, z: number, yaw: number, i: number) => { const near = !now || (z > 236 && x > 60) ; const k = near ? 1 : .06 + .16 * fbm(x * .05, z * .05, 2); if (z > 264.5 && z < 271.5 && x > 100) return; (i % 2 ? A : B).push({ x, y: this.h(x, z) - .4, z, yaw, s: [1, k, 1] }) }
      let i = 0; for (let x = -X; x <= X; x += 2.1) { at(x, Z0, 0, i); at(x, Z1, 0, i++) } for (let z = Z0; z <= Z1; z += 2.1) { at(-X, z, Math.PI / 2, i); at(X, z, Math.PI / 2, i++) } this.inst(g1, WHITE, A); this.inst(g2, WHITE, B)
      const wall = (x: number, z: number, hx: number, hz: number, h: number) => this.solid(x, z, hx, hz, h); if (now) { wall(X, 250, .9, 14.4, 10); wall(X, 283, .9, 11.6, 10); wall(99, Z1, 40, .9, 10) } else { wall(X, 7, .9, 257.5, 10); wall(X, 283, .9, 11.6, 10); wall(0, Z1, X, .9, 10); wall(0, Z0, X, .9, 10); wall(-X, 22, .9, 272, 10) }
      // colonnade d'entrée : colonnes engagées en faisceaux de roseaux
      const pr: THREE.Vector2[] = []; const col = new THREE.CylinderGeometry(.42, .52, 6.6, 28, 1); { const p = col.attributes.position; for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), r = Math.hypot(p.getX(k), p.getZ(k)) * (1 + .055 * Math.abs(Math.sin(a * 7))); p.setX(k, Math.cos(a) * r); p.setZ(k, Math.sin(a) * r) } col.computeVertexNormals(); col.translate(0, 3.3, 0); const u = col.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * 3, u.getY(k) * 6.6); col.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(p.count * 4).fill(1), 4)) } void pr
      const cs: any[] = [], wl: any[] = [], rf: any[] = []; const gy = this.h(110, 268); for (let k = 0; k < 20; k++) { const x = 134 - k * 2.7; for (const s of [-1, 1]) { cs.push({ x, y: gy, z: 268 + s * 1.75 }); wl.push({ x, y: gy, z: 268 + s * 2.75, s: [.7, 6.6, 1.3] }); this.solid(x, 268 + s * 2.1, .5, .9, gy + 6) } rf.push({ x, y: gy + 6.6, z: 268, s: [2.72, .55, 9.4] }) } this.inst(col, WHITE, cs); const u1 = box(1, 1, 1); this.inst(u1, WHITE, wl); this.inst(u1, WHITE, rf); this.inst(u1, WHITE, [-1, 1].map(s => ({ x: 108.3, y: gy, z: 268 + s * 4.1, s: [55, 7.1, 1.2] }))); this.solid(108.3, 264, 27.5, .7, gy + 7); this.solid(108.3, 272, 27.5, .7, gy + 7) }
    // cour : bornes du roi
    this.inst(box(3.2, 1.0, 5.4), now ? WORN : WHITE, [{ x: 8, y: this.h(8, 96) - .1, z: 96 }, { x: 8, y: this.h(8, 190) - .1, z: 190 }]); this.solid(8, 96, 1.6, 2.7, 1); this.solid(8, 190, 1.6, 2.7, 1); void full; void c
    const R = rng(8), P: Place[] = []; let g = 0; while (P.length < 260 && g++ < 5000) { const x = 640 + R() * 600, z = -900 + R() * 1800; const y = this.h(x, z); if (y > -22) continue; P.push({ x, y: y - .1, z, yaw: R() * 6, s: .8 + R() * .5 }) } this.palms(P, 0)
  }
  private dahchour(c: { floors: Floor[] }, era: number) {
    if (era === 0) { // montée au flanc de la pyramide rouge, jusqu'à l'entrée de la face nord
      const k = 112, l: any[] = []; for (let i = 0; i < k; i++) { const t = i / (k - 1); l.push({ x: -156, y: lerp(.1, 28, t) - 1.5, z: lerp(-1112.6, -1082.6, t) }) } this.inst(box(1.9, 1.52, .36), WORN, l); this.inst(box(4.6, 3.6, 3.6), WORN, [{ x: -156, y: 24.36, z: -1080.9 }]); for (const s of [-1, 1]) this.inst(box(.05, .95, .05), byName('copper'), l.filter((_, i) => i % 7 === 0).map(q => ({ ...q, x: -156 + s * .9, y: q.y + 1.5 }))); this.inst(box(.045, 41.2, .045), byName('copper'), [-1, 1].map(s => ({ x: -156 + s * .9, y: 1.04, z: -1112.6, rx: Math.atan2(30, 27.9) }))); c.floors.push({ a: [-156, 0, -1112.9], b: [-156, 28, -1082.6], r: .95 }, { a: [-156, 28, -1082.8], b: [-156, 28, -1076], r: 1.1 }) }
    this.rocks(420, r => { const b = r() > .5, a = r() * 6.28, d = (b ? 100 : 114) + r() * r() * 150; return [(b ? 160 : -160) + Math.cos(a) * d * 1.05, (b ? 1000 : -1000) + Math.sin(a) * d * 1.05] }, 31); const R = rng(4)
    const sh: Place[] = []; for (let i = 0; i < 120; i++) { const x = -300 + R() * 900, z = R() > .5 ? 760 + R() * 500 : -1250 + R() * 500; sh.push({ x, y: this.h(x, z), z, yaw: R() * 6, s: .5 + R() * .7 }) } this.add(scatter('shrub', sh)); void era
    const P: Place[] = []; let g = 0; while (P.length < 260 && g++ < 5000) { const x = 860 + R() * 460, z = -1300 + R() * 2600; if (this.h(x, z) > -18) continue; P.push({ x, y: this.h(x, z) - .1, z, yaw: R() * 6, s: .8 + R() * .5 }) } this.palms(P, 0)
  }

  floorKind(p: THREE.Vector3): 'sable' | 'pierre' | 'bois' { if (p.y - this.w.terrain.height(p.x, p.z) > .3) return this.w.works.ground(p.x, p.z, p.y) > -1e8 && Math.abs(this.w.works.ground(p.x, p.z, p.y) - p.y) < .3 ? 'sable' : 'pierre'; return this.w.site.ground(p.x, p.z, this.w.stop.past)[0] > .62 ? 'pierre' : 'sable' }
  ground(x: number, z: number, y: number) {
    let h = -1e9; if (!this.cur) return h; for (const f of this.cur.floors) { const dx = f.b[0] - f.a[0], dz = f.b[2] - f.a[2], u = clamp(((x - f.a[0]) * dx + (z - f.a[2]) * dz) / (dx * dx + dz * dz), 0, 1); if (Math.hypot(x - f.a[0] - dx * u, z - f.a[2] - dz * u) > f.r) continue; const v = lerp(f.a[1], f.b[1], u); if (v < y + .75) h = Math.max(h, v) }
    for (const b of this.cur.boxes) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y > b.y1 - .5 && y < 1e8) h = Math.max(h, b.y1); return h
  }
  /** Dessus d'un bloc à portée de bras au-dessus de `y`. */
  rebord(x: number, z: number, y: number): number | null { let h: number | null = null; if (this.cur) for (const b of this.cur.boxes) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 - y > .5 && b.y1 - y < 2.3 && b.y0 < y + 1) h = Math.max(h ?? -1e9, b.y1); return h }
  collide(p: THREE.Vector3, r: number) { if (!this.cur) return; for (const b of this.cur.boxes) { if (p.y > b.y1 - .5 || p.y < b.y0) continue; const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, ox = (b.x1 - b.x0) / 2 + r - Math.abs(p.x - cx), oz = (b.z1 - b.z0) / 2 + r - Math.abs(p.z - cz); if (ox > 0 && oz > 0) { if (ox < oz) p.x += Math.sign(p.x - cx || 1) * ox; else p.z += Math.sign(p.z - cz || 1) * oz } } }
  update(_dt: number, _c: THREE.PerspectiveCamera) { void G }
}
