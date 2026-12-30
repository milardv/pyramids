import * as THREE from 'three'
import { surface, casts } from '../core/shade'
import { T } from '../core/assets'
import { courses, type PyrSpec, type PyrState } from './sites'
import { rng, clamp, lerp } from './noise'

const BLOCK_VERT = `attribute vec4 ia; attribute vec4 ib;`
const BLOCK = (hi: boolean) => `
  float sd=ib.w; vec3 dim=ib.xyz; float f=ia.w; vec3 b=p; 
  float fz=max(1.-uFall,clamp((uLevel-ia.y)/.9,0.,1.)); float hide=step(ia.y+dim.y,uMin)+step(uLevel,ia.y);
  float dn=distance(vec3(ia.x,ia.y,ia.z)+uOrg,uFocus); ${hi ? '' : 'hide+=step(dn,uNear);'}
  vec3 q=vec3(b.x*dim.x,b.y*dim.y,b.z*dim.z); vec2 uv2=abs(n.z)>.5?vec2(q.x+dim.x*.5,q.y):abs(n.y)>.5?vec2(q.x+dim.x*.5,-q.z):vec2(-q.z,q.y);
  vec2 dm=abs(n.z)>.5?dim.xy:abs(n.y)>.5?dim.xz:dim.zy; float r1=hash1(sd*13.7), r2=hash1(sd*51.3), r3=hash1(sd*91.1);
  ${hi ? `vec3 wq=q+vec3(sd*31.,sd*17.,sd*7.); vec3 e=vec3(.5-abs(b.x),min(b.y,1.-b.y),-b.z)*dim; float near2=min(min(max(e.x,e.y),max(e.y,e.z)),max(e.x,e.z)); 
  float nn=texture2D(uNoise,wq.xy*.23+wq.zz*.17).r-.5, n2=texture2D(uNoise,wq.zy*.6+wq.x*.31).g-.5; float ch=smoothstep(.16,.0,near2)*uAge; q-=normalize(vec3(b.x*2.,b.y*2.-1.,b.z*2.+1.)+1e-4)*(ch*(.075+.22*max(nn,0.))+ (nn*.10+n2*.05)*uAge);` : ''}
  q.z+=(r1-.5)*mix(.10,.34,uAge); q.x+=(r2-.5)*.03*uAge; q.y*=1.-.05*r3*uAge*step(.5,b.y);
  float a=(r2-.5)*.035*uAge; q.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xz;
  q.y+=pow(1.-fz,2.)*7.; 
  vec3 o=vec3(0.,0.,1.), t=vec3(1.,0.,0.); if(f>2.5){ o=vec3(-1.,0.,0.); t=vec3(0.,0.,1.); } else if(f>1.5){ o=vec3(0.,0.,-1.); t=vec3(-1.,0.,0.); } else if(f>.5){ o=vec3(1.,0.,0.); t=vec3(0.,0.,-1.); }
  p=ia.xyz+t*q.x+vec3(0.,q.y,0.)+o*q.z; if(hide>0.) p=vec3(ia.x,-60.,ia.z); vec3 n0=n; n=t*n0.x+vec3(0.,n0.y,0.)+o*n0.z;
  u=uv2; tn=vec4(sd,dm,abs(n0.y)); vFace=normalize(o+vec3(0.,uSlope,0.));`
const BLOCK_FRAG = `
  float sd=vTint.x; vec2 dm=vTint.yz; float top=step(.5,vTint.w); vec2 q=vUv; float D=length(vP-cameraPosition); float nk=1.-smoothstep(70.,240.,D);
  vec2 tq=q*.42+vec2(hash1(sd*3.1),hash1(sd*7.7)); vec4 t4=texture2D(map,tq); vec3 t=t4.rgb; vec4 b=texture2D(nrm,tq); vec4 nz=texture2D(uNoise,vP.xz*.013+vP.y*.021); vec4 fn=texture2D(uNoise,q*.31+sd);
  float lum=dot(t,vec3(.3,.6,.1)); float r=hash1(sd*23.7), r4=hash1(sd*61.); vec3 base=mix(vec3(lum),t,.42)*uTint*1.22; base*=.80+.34*r; base=mix(base,base*vec3(.92,.96,1.04),step(.7,r4)*.7); base*=.82+.36*nz.r; base*=.88+.24*fn.g;
  vec2 e2=min(q,dm-q); float w=mix(.045,.10+.10*fn.r,uAge); vec2 bv=vec2(q.x<w?-(1.-q.x/w):q.x>dm.x-w?1.-(dm.x-q.x)/w:0., q.y<w?-(1.-q.y/w):q.y>dm.y-w?1.-(dm.y-q.y)/w:0.);
  float ed=min(e2.x,e2.y); float jt=smoothstep(0.,mix(.02,.05,uAge),ed); vec2 cz=D<26.?ciseau(q,sd)*mix(.55,.16,uAge)*(1.-smoothstep(12.,26.,D))*jt:vec2(0.); s.N=bump(N,vUv,clamp(bv*vec2(.75,.6)*nk+(b.xy*2.-1.)*1.05*nk+cz,-.9,.9)); s.N=normalize(mix(vFace,s.N,nk*.92+.08));
  float ao=mix(.42,1.,jt); ao*=top>.5?mix(1.,.45,smoothstep(.15,.95,q.y/max(dm.y,.1))):mix(.55,1.,smoothstep(0.,.45,q.y));
  s.ao=mix(.80,ao*mix(1.,t4.a,.75),nk); base*=mix(.93,mix(.62,1.,jt),nk);
  float dust=top*uAge*smoothstep(.30,.62,fn.r+.35*smoothstep(.1,.9,q.y/dm.y)); base=mix(base,vec3(.70,.50,.30),dust*.75); s.N=normalize(mix(s.N,N,dust*.6));
  s.alb=base; s.rough=clamp(b.z*1.05,.5,1.);`

const FACE = `vec3 vf=vec3(0.);`
const wall = (kind: 'core' | 'case') => surface({
  uniforms: {}, defines: kind === 'case' ? { CASE: 1 } : {}, side: THREE.DoubleSide, cut: true,
  vertHead: 'varying vec3 vL;', vert: 'vL=p; ', fragHead: `uniform sampler2D map, nrm; uniform float uLevel, uAge, uWhite; uniform vec2 uCase; uniform vec3 uTint; uniform vec4 uHole; varying vec3 vL; `,
  frag: `
  if(uHole.z>0.&&vL.z<0.&&abs(vL.x-uHole.x)<uHole.z&&abs(vL.y-uHole.y)<uHole.w) discard;
  #ifdef DEPTH
  #ifdef CASE
  if(vL.y>uCase.y||vL.y<uCase.x) discard;
  #else
  if(vL.y>uLevel+.02) discard;
  #endif
  #else
  float al=abs(N.x)>abs(N.z)?vL.z:vL.x; vec2 q=vec2(al,vL.y); if(N.y>.95) q=vP.xz;
  #ifdef CASE
  float ch=1.02; float row=floor(q.y/ch); vec2 cell=vec2(floor((q.x+hash1(row)*2.)/(1.5+.7*hash1(row*3.))),row); float bh=hash1(cell.x*1.7+cell.y*37.); vec2 br=vec2(q.x*.05,row*.11); float rag=(texture2D(uNoise,br).r-.5)*2.*mix(3.6,7.,uAge);
  float fullTop=step(uLevel-.5,uCase.y); if(vL.y>uLevel||(fullTop<.5||uAge>.5)&&(vL.y>uCase.y+(uAge>.5&&uCase.y>uLevel*.9?9.:rag*step(uAge,.5)+(bh-.5)*1.5*step(uAge,.5)))||(uCase.x>.5&&vL.y<uCase.x+rag+(bh-.5)*2.)) discard;
  #else
  if(vL.y>uLevel+.02) discard; float ch=.74; float row=floor(q.y/ch); vec2 cell=vec2(floor((q.x+hash1(row)*2.)/(1.2+.5*hash1(row*3.))),row); float bh=hash1(cell.x*1.7+cell.y*37.);
  if(N.y>.95){ cell=floor(q/vec2(1.45,1.2)); bh=hash1(cell.x*1.7+cell.y*37.); }
  #endif
  float D=length(vP-cameraPosition), nk=1.-smoothstep(40.,190.,D); vec2 tq=q*(N.y>.95?.42:.21); vec3 t=texture2D(map,tq).rgb; vec4 b=texture2D(nrm,tq); float lum=dot(t,vec3(.3,.6,.1)); vec4 nz=texture2D(uNoise,q*.011), n2=texture2D(uNoise,q*vec2(.05,.012)+.4);
  #ifdef CASE
  float bw=1.5+.7*hash1(row*3.); vec2 fr=vec2(fract((q.x+hash1(row)*2.)/bw)*bw,fract(q.y/ch)*ch); vec2 e2=min(fr,vec2(bw,ch)-fr); float j=smoothstep(.0,.028+D*.0006,min(e2.x,e2.y));
  vec3 fresh=mix(vec3(lum),t,.10)*vec3(1.34,1.27,1.12)*(.93+.12*bh)*(.93+.13*nz.r); vec3 old=mix(vec3(lum),t,.34)*vec3(1.42,1.30,1.10)*(.84+.24*bh)*(.74+.42*nz.r)*(.80+.36*n2.r); s.alb=mix(fresh,old,uAge)*mix(1.,mix(.80,.62,uAge),(1.-j)*max(nk,.25)); s.rough=mix(.40+.2*lum,.85,uAge); s.N=bump(N,q,(b.xy*2.-1.)*mix(.10,.6,uAge)*nk); s.ao=mix(1.,.92,uAge);
  #else
  float fy=fract(q.y/ch); vec3 base=mix(vec3(lum),t,.42)*uTint*1.22*(.80+.34*bh)*(.82+.36*nz.r); float ln=N.y>.95?1.:mix(.62,1.05,smoothstep(.0,.35,fy)); s.alb=base*mix(.90,ln,nk); s.N=bump(N,q,(b.xy*2.-1.)*nk); s.ao=.85;
  if(N.y>.95){ vec2 fr=fract(q/vec2(1.45,1.2))*vec2(1.45,1.2); vec2 e2=min(fr,vec2(1.45,1.2)-fr); s.alb*=mix(.55,1.,smoothstep(.0,.06,min(e2.x,e2.y))); s.alb=mix(s.alb,vec3(.66,.50,.33),.35*nz.g); }
  #endif
  #endif` })

function boxGeo(hi: boolean) {
  const g = hi ? new THREE.BoxGeometry(1, 1, 1, 7, 5, 5) : new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, -.5)
  // sans dessous ni dos
  const p = g.attributes.normal, idx = g.index!.array as Uint16Array, keep: number[] = []
  for (let i = 0; i < idx.length; i += 3) { if (p.getY(idx[i]) < -.5 || p.getZ(idx[i]) < -.5) continue; keep.push(idx[i], idx[i + 1], idx[i + 2]) } g.setIndex(keep); return g
}
const LO = boxGeo(false), HI = boxGeo(true)
const CELL = 16

export class Pyramid {
  group = new THREE.Group(); state: PyrState; private chunks: { m: THREE.Mesh; c: THREE.Vector3; r: number; y0: number; y1: number; face: number }[] = []
  private u; private cas: THREE.Mesh; private core: THREE.Mesh; private top: THREE.Mesh; private cap: THREE.Mesh | null = null
  private near: THREE.Mesh; private nearGeo: THREE.InstancedBufferGeometry; private grid = new Map<number, number[]>(); private A: Float32Array; private B: Float32Array; private last = new THREE.Vector3(1e9, 0, 0)
  readonly rows: number[]
  constructor(readonly spec: PyrSpec, detail = 1) {
    const hole0 = spec.hole, s = spec, ys = this.rows = courses(s), slope = 1 / (s.H / s.halfX); this.state = { ...s.now, age: 1 }
    const u = this.u = { uLevel: { value: s.now.level }, uMin: { value: 0 }, uAge: { value: 1 }, uCase: { value: new THREE.Vector2(...s.now.cased) }, uTint: { value: new THREE.Vector3(...s.tint) }, uWhite: { value: 1 }, uOrg: { value: new THREE.Vector3(s.x, s.y, s.z) }, uNear: { value: 0 }, uFall: { value: 0 }, uSlope: { value: slope }, uHole: { value: new THREE.Vector4(...(hole0 ?? [0, 0, -1, -1])) }, map: { value: T.limestone.map }, nrm: { value: T.limestone.nrm } }
    this.group.position.set(s.x, s.y, s.z)
    // --- blocs ---
    const R = rng(s.id.charCodeAt(0) * 31 + 5), F: { a: number[]; b: number[]; k: number }[] = []; const bands = 8, cols = 4, lists = new Map<number, { a: number[]; b: number[] }>(); const allA: number[] = [], allB: number[] = []
    const inset = s.inset ?? (s.course[0] > .5 ? 1.05 : .35), hole = s.hole
    for (let k = 0; k < ys.length - 1; k++) {
      const y0 = ys[k], h = ys[k + 1] - y0, [hx, hz] = s.profile(y0 + h * .98), [nx, nz] = s.profile(Math.min(ys[k + 1] + h * .9, s.H)); const ax = hx - inset, az = hz - inset; if (ax < 1 || az < 1) break
      const band = Math.min(bands - 1, Math.floor(k / (ys.length - 1) * bands)), depth = clamp(Math.max(hx - nx, hz - nz) + .55, 1.1, 9.5)
      for (let f = 0; f < 4; f++) {
        const half = f % 2 ? az : ax, off = f % 2 ? ax : az; let x = -half - (f % 2 ? 0 : 0); const end = half
        while (x < end - .01) {
          let w = h * (1.05 + R() * .95) * (s.course[0] > .5 ? 1 : 1.7); w = clamp(w, .5, 2.6); if (end - x - w < .5) w = end - x; const c = x + w / 2, sd = R() * 97 + k * .01
          if (hole && f === 2 && Math.abs(-c - hole[0]) < hole[2] + w / 2 - .25 && y0 + h > hole[1] - hole[3] + .1 && y0 < hole[1] + hole[3] - .1) { x += w; continue }
          const px = f === 0 ? c : f === 2 ? -c : f === 1 ? off : -off, pz = f === 0 ? off : f === 2 ? -off : f === 1 ? -c : c
          const col = Math.min(cols - 1, Math.floor((c / half * .5 + .5) * cols)), key = f * 100 + band * 10 + col; let l = lists.get(key); if (!l) lists.set(key, l = { a: [], b: [] })
          l.a.push(px, y0, pz, f); l.b.push(w - .012, h + .01, depth, sd); const id = allA.length / 4; allA.push(px, y0, pz, f); allB.push(w - .012, h + .01, depth, sd)
          const gk = this.key(px, y0, pz); let g = this.grid.get(gk); if (!g) this.grid.set(gk, g = []); g.push(id); x += w
        }
      }
    }
    this.A = new Float32Array(allA); this.B = new Float32Array(allB)
    const mk = (hi: boolean) => surface({ uniforms: u, vertHead: BLOCK_VERT + 'uniform float uLevel, uMin, uAge, uNear, uSlope, uFall; uniform vec3 uOrg; varying vec3 vFace;', vert: BLOCK(hi), fragHead: 'uniform sampler2D map, nrm; uniform float uAge; uniform vec3 uTint; varying vec3 vFace;', frag: BLOCK_FRAG, shadowSide: THREE.FrontSide })
    const mat = mk(false)
    const inst = (g: THREE.BufferGeometry, a: Float32Array, b: Float32Array) => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const n of ['position', 'normal', 'uv']) q.setAttribute(n, g.attributes[n]); q.setAttribute('ia', new THREE.InstancedBufferAttribute(a, 4)); q.setAttribute('ib', new THREE.InstancedBufferAttribute(b, 4)); q.instanceCount = a.length / 4; return q }
    if (detail) for (const [key, l] of lists) {
      const bb = new THREE.Box3(); for (let i = 0; i < l.a.length; i += 4) bb.expandByPoint(new THREE.Vector3(l.a[i], l.a[i + 1], l.a[i + 2]))
      const sp = bb.getBoundingSphere(new THREE.Sphere()); sp.radius += 9; const g = inst(LO, new Float32Array(l.a), new Float32Array(l.b)); g.boundingSphere = sp
      const m = new THREE.Mesh(g, mat); m.renderOrder = 5; casts(m); this.group.add(m); this.chunks.push({ m, c: sp.center.clone().add(this.group.position), r: sp.radius, y0: bb.min.y, y1: bb.max.y, face: Math.floor(key / 100) })
    }
    this.nearGeo = inst(HI, new Float32Array(2600 * 4), new Float32Array(2600 * 4)); this.nearGeo.instanceCount = 0; this.near = new THREE.Mesh(this.nearGeo, mk(true)); this.near.frustumCulled = false; this.near.renderOrder = 1; casts(this.near); this.group.add(this.near)
    // --- enveloppe : noyau vu de loin et parement ---
    const shell = (d: number) => { const V: number[] = [], N: number[] = [], I: number[] = []; const br = [...s.breaks]; if (d && s.id !== 'djoser') { let y = s.H; while (y > 1 && s.profile(y)[0] < d) y -= .1; br[br.length - 1] = Math.max(y, Math.min(s.H, s.now.level + .05)) } /* le noyau reste parallèle aux gradins jusqu'en haut */
      for (let i = 0; i < br.length - 1; i++) { const y0 = br[i], y1 = br[i + 1], a = s.profile(y0).map(v => Math.max(.05, v - d)), b = (i === br.length - 2 ? (s.id === 'djoser' ? s.profile(s.H - .01) : [0, 0]) : s.profile(y1)).map(v => Math.max(0, v - d)); const lv = 10
        for (let f = 0; f < 4; f++) for (let r = 0; r < lv; r++) { const t0 = r / lv, t1 = (r + 1) / lv, n = V.length / 3; const P = (t: number, sg: number) => { const hx = lerp(a[0], b[0], t), hz = lerp(a[1], b[1], t), y = lerp(y0, y1, t); return f === 0 ? [sg * hx, y, hz] : f === 1 ? [hx, y, -sg * hz] : f === 2 ? [-sg * hx, y, -hz] : [-hx, y, sg * hz] }
          const q = [P(t0, -1), P(t0, 1), P(t1, 1), P(t1, -1)]; q.forEach(p => V.push(...p)); const dy = y1 - y0, dh = f % 2 ? a[0] - b[0] : a[1] - b[1], l = Math.hypot(dy, dh) || 1, o = dy < .01 ? [0, 1, 0] : f === 0 ? [0, dh / l, dy / l] : f === 1 ? [dy / l, dh / l, 0] : f === 2 ? [0, dh / l, -dy / l] : [-dy / l, dh / l, 0]; for (let k = 0; k < 4; k++) N.push(...o); I.push(n, n + 1, n + 2, n, n + 2, n + 3) } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(V.length / 3 * 2), 2)); g.setIndex(I); return g }
    const cm = wall('core'), km = wall('case'); Object.assign(cm.uniforms, u); Object.assign(km.uniforms, u)
    this.core = casts(new THREE.Mesh(shell(inset + (s.course[0] > .5 ? .75 : .3)), cm)); this.cas = casts(new THREE.Mesh(shell(0), km)); this.core.renderOrder = 6; this.cas.renderOrder = 4; this.group.add(this.core, this.cas)
    const tg = new THREE.PlaneGeometry(2, 2); tg.rotateX(-Math.PI / 2); this.top = new THREE.Mesh(tg, cm); this.group.add(this.top)
    this.set(this.state)
  }
  private key(x: number, y: number, z: number) { return (Math.floor(x / CELL) + 64) * 65536 + (Math.floor(y / CELL) + 8) * 256 + (Math.floor(z / CELL) + 64) }
  set(s: PyrState) {
    this.state = { level: s.level, cased: [...s.cased] as [number, number], age: s.age }; const u = this.u, sp = this.spec; u.uLevel.value = s.level; u.uAge.value = s.age; u.uCase.value.set(...s.cased)
    this.cas.visible = s.cased[1] > .5 && s.level > .1; u.uMin.value = s.age < .5 ? Math.max(0, s.cased[1] - 9) : 0; this.group.visible = s.level > .05
    const done = s.level >= sp.H - .5 && s.cased[1] >= sp.H - .5; this.top.visible = !done; const [hx, hz] = sp.profile(Math.min(s.level, sp.H)); this.top.scale.set(Math.max(.1, hx - 1), 1, Math.max(.1, hz - 1)); this.top.position.y = s.level; this.last.x = 1e9
    if (s.age > .5 && s.cased[0] > .5 && s.cased[0] < s.level * .5) u.uMin.value = 0
  }
  /** Blocs qui descendent en place pendant que le temps défile. */
  falling(on: boolean) { this.u.uFall.value = on ? 1 : 0 }
  /** Demi-largeur pleine à la hauteur y (sert aux collisions). */
  half(y: number): [number, number] { if (y >= this.state.level) return [0, 0]; const [a, b] = this.spec.profile(Math.max(0, y)); const k = this.state.cased[1] > y && this.state.cased[0] <= y ? 0 : 1; return [a - k, b - k] }
  update(cam: THREE.Vector3) {
    if (!this.group.visible) return; const s = this.spec, lv = this.state.level, min = this.u.uMin.value
    const lx = cam.x - s.x, ly = cam.y - s.y, lz = cam.z - s.z; const o = [lz > 0, lx > 0, lz < 0, lx < 0]
    for (const c of this.chunks) { const d = c.c.distanceTo(cam) - c.r; const full = this.cas.visible && this.state.age > .5 && this.state.cased[0] < 5 && this.state.cased[1] > s.H * .8; c.m.visible = d < 330 && c.y0 < lv && c.y1 + 2 > min && (d < 25 || o[c.face]) && !(full && c.y0 > 14 && c.y1 < s.H * .85) }
    if (this.last.distanceTo(cam) > 2.5) {
      this.last.copy(cam); const R = 24, a = this.nearGeo.attributes.ia as THREE.InstancedBufferAttribute, b = this.nearGeo.attributes.ib as THREE.InstancedBufferAttribute; let n = 0
      const inX = Math.abs(lx) - s.halfX, inZ = Math.abs(lz) - s.halfZ
      if (inX < R && inZ < R && ly < lv + R) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const l = this.grid.get(this.key(lx + i * CELL, ly + j * CELL, lz + k * CELL)); if (!l) continue
        for (const id of l) { const q = id * 4, dx = this.A[q] - lx, dy = this.A[q + 1] - ly, dz = this.A[q + 2] - lz; if (dx * dx + dy * dy + dz * dz < R * R && n < 2600) { a.array.set(this.A.subarray(q, q + 4), n * 4); b.array.set(this.B.subarray(q, q + 4), n * 4); n++ } } }
      this.nearGeo.instanceCount = n; this.near.visible = n > 0; a.needsUpdate = b.needsUpdate = true; this.u.uNear.value = n ? R : 0; this.nearFocus.copy(cam)
    }
  }
  nearFocus = new THREE.Vector3()
}
