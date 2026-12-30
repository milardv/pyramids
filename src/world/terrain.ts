import * as THREE from 'three'
import { surface } from '../core/shade'
import { T } from '../core/assets'
import type { Site } from './sites'

const RES = 1024, SIZE = 2700, STEP = SIZE / RES
interface Field { h: Float32Array; tex: THREE.DataTexture; nrm: THREE.DataTexture }
const fields = new Map<string, Field>()

function build(site: Site, past: boolean): Field {
  const key = site.id + (past ? '-p' : ''), old = fields.get(key); if (old) return old
  const h = new Float32Array(RES * RES), n = new Uint8Array(RES * RES * 4)
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) h[j * RES + i] = site.height((i - RES / 2) * STEP, (j - RES / 2) * STEP, past)
  // teinte du sol : calculée une maille sur quatre
  const Q = 4, q = RES / Q, g = new Float32Array(q * q * 2)
  for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const [a, b] = site.ground((i * Q - RES / 2) * STEP, (j * Q - RES / 2) * STEP, past); g[(j * q + i) * 2] = a; g[(j * q + i) * 2 + 1] = b }
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const a = h[j * RES + Math.max(0, i - 1)], b = h[j * RES + Math.min(RES - 1, i + 1)], c = h[Math.max(0, j - 1) * RES + i], d = h[Math.min(RES - 1, j + 1) * RES + i]
    const nx = (a - b) / (2 * STEP), nz = (c - d) / (2 * STEP), l = Math.hypot(nx, nz, 1), k = (j * RES + i) * 4
    n[k] = 127.5 + 127.5 * nx / l; n[k + 1] = 127.5 + 127.5 * nz / l; const u = Math.min(q - 1.001, i / Q), v = Math.min(q - 1.001, j / Q), iu = u | 0, iv = v | 0, fu = u - iu, fv = v - iv, m = (iv * q + iu) * 2, w = q * 2; for (let c2 = 0; c2 < 2; c2++) n[k + 2 + c2] = 255 * ((g[m + c2] * (1 - fu) + g[m + 2 + c2] * fu) * (1 - fv) + (g[m + w + c2] * (1 - fu) + g[m + w + 2 + c2] * fu) * fv)
  }
  const tex = new THREE.DataTexture(h, RES, RES, THREE.RedFormat, THREE.FloatType); tex.needsUpdate = true
  const nrm = new THREE.DataTexture(n, RES, RES, THREE.RGBAFormat); nrm.minFilter = nrm.magFilter = THREE.LinearFilter; nrm.needsUpdate = true
  const f = { h, tex, nrm }; fields.set(key, f); return f
}

export class Terrain {
  mesh: THREE.Mesh; private inst: THREE.InstancedBufferAttribute; private f!: Field; private geo: THREE.InstancedBufferGeometry
  private u = { uH: { value: null as THREE.Texture | null }, uNrm: { value: null as THREE.Texture | null }, uH2: { value: null as THREE.Texture | null }, uNrm2: { value: null as THREE.Texture | null }, uMix: { value: 0 }, uWind: { value: 1 } }
  constructor() {
    const N = 24, V: number[] = [], I: number[] = [], M = N + 3
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = Math.min(N, Math.max(0, i - 1)), b = Math.min(N, Math.max(0, j - 1)); V.push(a / N, i === 0 || j === 0 || i === M - 1 || j === M - 1 ? -1 : 0, b / N) }
    for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) { const a = j * M + i; I.push(a, a + M, a + 1, a + 1, a + M, a + M + 1) }
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(V.length), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(V.length / 3 * 2), 2)); g.setIndex(I)
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array(700 * 3), 3); this.inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('patch3', this.inst)
    const m = surface({
      uniforms: { ...this.u, sandM: { value: T.sand.map }, sandN: { value: T.sand.nrm }, gravM: { value: T.gravel.map }, gravN: { value: T.gravel.nrm }, rockM: { value: T.limestone.map }, rockN: { value: T.limestone.nrm }, rip: { value: T.ripple } },
      vertHead: `attribute vec3 patch3; uniform sampler2D uH, uH2; uniform float uMix;
      float hAt(sampler2D t, vec2 g){ g=clamp(g,vec2(0.),vec2(${RES - 1}.001)); ivec2 i=ivec2(min(floor(g),vec2(${RES - 2}.))); vec2 f=g-vec2(i); float a=texelFetch(t,i,0).r,b=texelFetch(t,i+ivec2(1,0),0).r,c=texelFetch(t,i+ivec2(0,1),0).r,d=texelFetch(t,i+ivec2(1,1),0).r; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }`,
      vert: `vec2 xz=patch3.xy+p.xz*patch3.z; vec2 g=xz/${STEP.toFixed(8)}+${RES / 2}.; float h=hAt(uH,g); if(uMix>0.) h=mix(h,hAt(uH2,g),uMix); p=vec3(xz.x,h+p.y*patch3.z*.05,xz.y); n=vec3(0.,1.,0.);`,
      fragHead: 'uniform sampler2D uNrm, uNrm2, sandM, sandN, gravM, gravN, rockM, rockN, rip; uniform float uMix, uWind;',
      frag: `
      vec2 X=vP.xz; vec4 tn=texture2D(uNrm,X/${SIZE.toFixed(1)}+.5+.5/${RES}.); if(uMix>0.) tn=mix(tn,texture2D(uNrm2,X/${SIZE.toFixed(1)}+.5+.5/${RES}.),uMix);
      vec2 out2=max(abs(X)-vec2(${(SIZE / 2 - 20).toFixed(1)}),0.); if(out2.x+out2.y>0.) tn.xy=vec2(.5);
      vec2 nx=tn.xy*2.-1.; float D=length(vP-cameraPosition); vec3 G0=normalize(vec3(nx.x,sqrt(max(1.-dot(nx,nx),.05)),nx.y));
      vec4 big=texture2D(uNoise,X*.0021), mid=texture2D(uNoise,X*.017); float slope=1.-G0.y;
      float rock=clamp(tn.z*1.25+(mid.r-.5)*.9+smoothstep(.10,.32,slope)*1.4-.08,0.,1.); rock=smoothstep(.30,.72,rock);
      // sable : rides du vent à deux échelles, effacées au loin
      vec2 w=vec2(X.x*.92+X.y*.38,-X.x*.38+X.y*.92); float near=1.-smoothstep(9.,70.,D), farR=1.-smoothstep(60.,420.,D);
      vec2 dx=dFdx(X), dy=dFdy(X); bool loin=D+ign(gl_FragCoord.xy)*30.>130.; // au loin, une seule valeur moyenne suffit
      vec4 r1=loin?vec4(.5,.5,.5,1.):textureGrad(rip,w*.145,vec2(dx.x*.92+dx.y*.38,-dx.x*.38+dx.y*.92)*.145,vec2(dy.x*.92+dy.y*.38,-dy.x*.38+dy.y*.92)*.145), r2=texture2D(rip,w.yx*vec2(.021,.027)+.3); vec4 sn=loin?vec4(.5,.5,.9,1.):textureGrad(sandN,X*.42,dx*.42,dy*.42); vec4 s4=loin?textureLod(sandM,X*.42,8.):textureGrad(sandM,X*.42,dx*.42,dy*.42); vec3 st=s4.rgb; vec3 st2=texture2D(sandM,X*.031+.4).rgb;
      float rk=smoothstep(.38,.78,big.g+mid.g*.25)*(1.-smoothstep(.08,.25,slope)*.5); vec2 rn=(r1.xy*2.-1.)*near*.55*rk+(r2.xy*2.-1.)*farR*.24; rn=vec2(rn.x*.92-rn.y*.38,rn.x*.38+rn.y*.92);
      vec2 dn=rn+(sn.xy*2.-1.)*.55*near;
      vec3 sand=mix(vec3(.72,.485,.265),vec3(.86,.64,.40),big.r)*(.62+.95*dot(st,vec3(.9))) * (.90+.25*st2.g); sand*=mix(1.,.80+.36*r1.z,near*rk); sand=mix(sand,sand*vec3(1.05,.9,.75),mid.b*.35);
      // plateau calcaire, gravats
      vec2 Xw=slope>.22?vec2(dot(X,normalize(vec2(-nx.y,nx.x)+1e-4)),vP.y*1.6):X; vec4 gn=loin?vec4(.5,.5,.9,1.):textureGrad(gravN,X*.30,dx*.30,dy*.30); vec4 g4=loin?textureLod(gravM,X*.30,8.):textureGrad(gravM,X*.30,dx*.30,dy*.30), r4=texture2D(rockM,Xw*.085); vec3 gt=g4.rgb, rt=r4.rgb; vec4 rkN=texture2D(rockN,Xw*.085); vec3 rockC=mix(gt*vec3(1.10,.95,.74),rt*vec3(.98,1.02,1.02),smoothstep(.35,.7,mid.g))*(.72+.5*big.g);
      vec2 rnn=(gn.xy*2.-1.)*.8*(1.-smoothstep(20.,120.,D))+(rkN.xy*2.-1.)*.9*(1.-smoothstep(60.,300.,D));
      vec3 alb=mix(sand,rockC,rock); vec2 dd=mix(dn,rnn,rock);
      float green=smoothstep(.15,.6,tn.w); vec2 cell=floor(X/vec2(46.,27.)); float ch=hash1(cell.x*7.+cell.y*131.); vec3 gc=mix(vec3(.11,.17,.035),vec3(.30,.27,.07),step(.62,ch)*.8)*(.7+.6*mid.r); gc=mix(gc,vec3(.17,.11,.06),step(.92,ch)); vec2 fc=fract(X/vec2(46.,27.)); gc=mix(vec3(.24,.17,.09),gc,step(.03,fc.x)*step(.045,fc.y)); alb=mix(alb,gc,green*step(abs(X.x),1340.)); dd*=1.-green*.6;
      s.alb=alb; s.N=normalize(G0+vec3(dd.x,0.,dd.y)*.9); s.rough=mix(.86,.92,rock); s.ao=mix(1.,.86+.14*r1.z,near*rk)*mix(1.,mix(s4.a,g4.a*r4.a,rock),.8*(1.-smoothstep(25.,90.,D)));
      // grains qui scintillent
      if(near>0.&&uInside<.5){ vec2 gq=floor(X*170.); float h=hash1(gq.x+gq.y*57.31); vec3 vv=normalize(cameraPosition-vP); float gl=pow(max(dot(normalize(vv+uSunDir),normalize(vec3(hash1(h*91.)-.5,.9,hash1(h*17.)-.5))),0.),220.); s.emi=uSunCol*gl*step(.955,h)*(1.-rock)*(1.-smoothstep(3.,22.,D))*.55*pyrShadow(vP); }`,
    })
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20
  }
  prepare(site: Site, past: boolean) { build(site, past) }
  set(site: Site, past: boolean) { const f = this.f = build(site, past); this.u.uH.value = f.tex; this.u.uNrm.value = f.nrm; this.u.uMix.value = 0 }
  /** Fondu vers l'autre époque. */
  blend(site: Site, past: boolean, t: number) { const f = build(site, past); this.u.uH2.value = f.tex; this.u.uNrm2.value = f.nrm; this.u.uMix.value = t }
  height(x: number, z: number) {
    const gx = Math.min(RES - 1.001, Math.max(0, x / STEP + RES / 2)), gz = Math.min(RES - 1.001, Math.max(0, z / STEP + RES / 2)), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, h = this.f.h
    return (h[j * RES + i] * (1 - u) + h[j * RES + i + 1] * u) * (1 - v) + (h[(j + 1) * RES + i] * (1 - u) + h[(j + 1) * RES + i + 1] * u) * v
  }
  private fr = new THREE.Frustum(); private pm = new THREE.Matrix4(); private sp = new THREE.Sphere()
  update(cam: THREE.PerspectiveCamera) {
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm)
    const a = this.inst.array as Float32Array; let n = 0; const cx = cam.position.x, cz = cam.position.z, cy = cam.position.y
    const go = (x: number, z: number, s: number) => {
      const mx = x + s / 2, mz = z + s / 2; this.sp.center.set(mx, s > 600 ? 0 : this.height(mx, mz), mz); this.sp.radius = s * .72 + 12; if (!this.fr.intersectsSphere(this.sp)) return
      const dx = Math.max(Math.abs(cx - mx) - s / 2, 0), dz = Math.max(Math.abs(cz - mz) - s / 2, 0), d = Math.hypot(dx, dz, Math.max(0, cy - this.sp.center.y) * .7)
      if (s > 26 && d < s * 1.35) { const h = s / 2; go(x, z, h); go(x + h, z, h); go(x, z + h, h); go(x + h, z + h, h) } else if (n < 700) { a[n * 3] = x; a[n * 3 + 1] = z; a[n * 3 + 2] = s; n++ }
    }
    const R = 13312; go(-R / 2, -R / 2, R); this.geo.instanceCount = n; this.inst.clearUpdateRanges(); this.inst.addUpdateRange(0, n * 3); this.inst.needsUpdate = true
  }
}
