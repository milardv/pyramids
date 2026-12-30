import * as THREE from 'three'
import { G, CASTER, COMMON, LIGHTING, type Surface } from './shade'

const QUAD = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'
const pass = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: 'varying vec2 vUv;' + frag, uniforms, depthTest: false, depthWrite: false })

export type Quality = 'legere' | 'equilibree' | 'elevee'
/** Ce que chaque qualité s'offre : occlusion, lumière volumétrique, reflets plans (fraction de l'image), pénombre, flou. */
interface Niveau { max: number; msaa: number; shadow: number; ao: number; vol: number; refl: number; pen: boolean; flou: boolean }
const LEVEL: Record<Quality, Niveau> = {
  legere: { max: .62, msaa: 0, shadow: 1024, ao: 0, vol: 0, refl: 0, pen: false, flou: false },
  equilibree: { max: .85, msaa: 2, shadow: 1536, ao: .42, vol: .2, refl: .28, pen: true, flou: true },
  elevee: { max: 1, msaa: 4, shadow: 2048, ao: .5, vol: .25, refl: .5, pen: true, flou: true },
}
/** Position dans le repère de la caméra, à partir de la profondeur. */
const PROF = `uniform sampler2D prof; uniform vec2 tan2; float ze(vec2 u){ float z=texture2D(prof,u).r; return .08*9000./(9000.-z*8999.92); } vec3 vue(vec2 u){ float d=ze(u); return vec3((u*2.-1.)*tan2*d,-d); }`

/** Occlusion ambiante : creux et contacts assombris, à partir de la seule profondeur. */
const occlusion = () => pass(COMMON + PROF + `uniform vec2 px; void main(){
  vec3 p=vue(vUv); float d=-p.z; if(d>520.){ gl_FragColor=vec4(1.,1.,1.,d); return; }
  vec3 a=dFdx(p), b=dFdy(p), N=normalize(cross(a,b)); float R=clamp(.45+d*.022,.45,6.), rad=min(R/(d*2.*tan2.y),.16), o=0., an=ign(gl_FragCoord.xy)*6.2832;
  for(int i=0;i<6;i++){ float k=(float(i)+.6)/6., q=an+float(i)*2.39996; vec3 v=vue(vUv+vec2(cos(q)*tan2.y/tan2.x,sin(q))*k*rad)-p; float vv=dot(v,v), vn=dot(v,N)-.012*d*.1-.012; o+=sq(max(1.-vv/(R*R),0.))*max(vn,0.)/sqrt(vv+.0004); }
  float ao=clamp(1.-o/6.*2.6,0.,1.); gl_FragColor=vec4(vec3(mix(ao,1.,smoothstep(240.,520.,d))),d); }`, { prof: { value: null }, tan2: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, uNoise: G.uNoise })
/** Lumière volumétrique : on avance le long du regard et on demande à chaque pas si le soleil, ou la torche, y arrive. */
const volume = () => { const m = pass(COMMON + LIGHTING + PROF + `uniform vec3 uCam; uniform mat3 uRot; uniform float k;
  float jour(vec3 P){ if(uShadowP.y<.5) return 1.; vec4 s=uShadowM*vec4(P,1.); s.xyz=s.xyz/s.w*.5+.5; if(s.x<0.||s.y<0.||s.x>1.||s.y>1.||s.z>1.||s.z<0.) return 1.; return texture(uShadow,vec3(s.xy,s.z-uShadowP.z)); }
  void main(){ vec3 v=vue(vUv); float d=-v.z, l=length(v); vec3 D=uRot*(v/l), c=vec3(0.); float j=ign(gl_FragCoord.xy);
    if(uInside<.5){
      float far=min(l,260.), s=0.; for(int i=0;i<10;i++){ float a=(float(i)+j)/10., t=far*a*sqrt(a); vec3 P=uCam+D*t; float f=exp(-max(P.y-uFog.z-20.,0.)*uFog.y)*(.55+.9*texture2D(uNoise,P.xz*.006+vec2(uTime*.008,P.y*.02)).r); s+=pyrShadow(P)*jour(P)*f*1.5*sqrt(a); }
      float m=max(dot(D,uSunDir),0.); c=uFogSun*(s*.1*far*uFog.x)*(.16+1.5*pow(m,5.)+1.6*pow(m,24.));
    } else {
      float far=min(l,15.); for(int i=0;i<10;i++){ float t=far*(float(i)+j)/10.; vec3 P=uCam+D*t; float f=.35+1.3*texture2D(uNoise,P.xz*.10+vec2(uTime*.011,P.y*.13-uTime*.017)).r*texture2D(uNoise,P.zy*.23-uTime*.013).g*2.;
        for(int n=0;n<uLightN;n++){ vec3 q=uLightP[n].xyz-P; float d2=dot(q,q), r=uLightP[n].w; float w=sq(clamp(1.-sq(d2/(r*r)),0.,1.))/(d2+.55); if(n==0) w*=mix(.10,1.,jour(P))*mix(.25,1.,smoothstep(uSpot.w-.45,uSpot.w+.2,dot(q,-uSpot.xyz)/sqrt(d2+.001))); c+=uLightC[n]*w*f; } }
      c*=far*.1*.0028; }
    gl_FragColor=vec4(c*k,d); }`, {}); m.uniforms = { ...G, prof: { value: null }, tan2: { value: new THREE.Vector2() }, uCam: { value: new THREE.Vector3() }, uRot: { value: new THREE.Matrix3() }, k: { value: 1 } } as any; return m }
/** Lissage qui respecte les arêtes : la profondeur est dans le canal alpha. */
const lisse = () => pass(`uniform sampler2D t; uniform vec2 px; void main(){ vec4 c=texture2D(t,vUv); vec3 s=c.rgb; float w=1.; for(int i=-2;i<3;i++){ if(i==0) continue; vec4 q=texture2D(t,vUv+px*float(i)); float k=max(0.,1.-abs(q.a-c.a)/(c.a*.045+.03)); s+=q.rgb*k; w+=k; } gl_FragColor=vec4(s/w,c.a); }`, { t: { value: null }, px: { value: new THREE.Vector2() } })

/** Rendu : reflets, carte d'ombre, image HDR, occlusion, volumes de lumière, halo, flou, étalonnage, mode papyrus. */
export class View {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(68, 1, .08, 9000)
  shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 500)
  spotCam = new THREE.PerspectiveCamera(88, 1, .12, 40)
  shadowRange = 46
  scale = .85; quality: Quality = 'equilibree'; adaptive = true
  private hdr!: THREE.WebGLRenderTarget; private sh!: THREE.WebGLRenderTarget; private mips: THREE.WebGLRenderTarget[] = []; private aoRT: THREE.WebGLRenderTarget[] = []; private volRT: THREE.WebGLRenderTarget[] = []; private reflRT: THREE.WebGLRenderTarget | null = null; private occ = occlusion(); private volu = volume(); private lisse = lisse()
  /** Plans réfléchissants du décor : le plus proche à l'écran est rendu en miroir. */
  miroirs: THREE.Mesh[] = []; /** Absents de tous les reflets, puis des seuls petits miroirs. */ legers: THREE.Object3D[] = []; lourds: THREE.Object3D[] = []; private vcam = new THREE.PerspectiveCamera(); private fru = new THREE.Frustum()
  /** Flou de mouvement voulu par le joueur, et silhouette à garder nette (centre, rayon). */
  flou = true; corps = new THREE.Vector4(0, 0, 0, 1); private vieille = new THREE.Matrix4(); private vieuxP = new THREE.Vector3(0, 1e6, 0); private vieuxQ = new THREE.Quaternion()
  /** Appelé avant chaque image : capte le ciel. */
  avant: (() => void) | null = null
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private qs = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; void main(){ vec3 c=texture2D(t,vUv).rgb*4.; c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb; c*=.125; if(first>.5){ c=min(c,vec3(24.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.85,2.6,l); } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } })
  private up = pass(`uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=texture2D(t,vUv+px*vec2(1,1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,-1)).rgb; c+=2.*(texture2D(t,vUv+px*vec2(1.6,0)).rgb+texture2D(t,vUv-px*vec2(1.6,0)).rgb+texture2D(t,vUv+px*vec2(0,1.6)).rgb+texture2D(t,vUv-px*vec2(0,1.6)).rgb); gl_FragColor=vec4(c/12.*k,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } })
  private rays = pass(`uniform sampler2D t; uniform vec2 c; uniform float k; void main(){ vec2 d=(c-vUv)/30.; vec2 u=vUv; vec3 a=vec3(0.); float w=1.; for(int i=0;i<30;i++){ a+=texture2D(t,clamp(u,.001,.999)).rgb*w; w*=.955; u+=d; } gl_FragColor=vec4(a*k/17.,1.); }`, { t: { value: null }, c: { value: new THREE.Vector2() }, k: { value: 0 } })
  final = pass(`
  uniform sampler2D t, bloom, rayT, noise; uniform vec2 px; uniform float time, ink, fade, storm, warm, vig, exposure, focus, bars, flash, eye, kAo, kFlou, gam, sat; uniform vec3 lift, gain; uniform sampler2D aoT, volT, prof; uniform mat4 inv, prev; uniform vec4 corps;
  vec3 agx(vec3 c){ c=max(c,0.); c=mat3(.842479,.0423283,.0423756,.0784336,.878469,.0784336,.0792237,.0791661,.879142)*c; c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.);
    vec3 x2=c*c,x4=x2*x2; c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
    float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.16,1.2,1.26)); c=l+(c-l)*1.38; 
    c=mat3(1.19688,-.0528968,-.0529716,-.0980209,1.1519,-.0980434,-.0990297,-.0989612,1.15107)*c; return pow(max(c,0.),vec3(2.2)); }
  float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
  vec3 look(vec2 u){ return texture2D(t,u).rgb; }
  float loin(vec2 u){ return .08/max(1.-texture2D(prof,u).r,1e-7); }
  // Trajet du pixel depuis l'image précédente ; le visiteur et son char restent nets.
  vec2 trajet(vec2 u){ vec4 r=inv*vec4(u*2.-1.,texture2D(prof,u).r*2.-1.,1.); vec3 d=r.xyz/r.w; vec4 q=prev*vec4(d,1.); if(q.w<=0.) return vec2(0.); return (u-q.xy/q.w*.5-.5)*kFlou*smoothstep(corps.w,corps.w*1.25,length((d-corps.xyz)*vec3(1.,.8,1.))); }
  void main(){
    vec2 u=vUv; vec2 q=u-.5;
    if(storm>.001){ vec4 n=texture2D(noise,u*vec2(1.2,.7)+vec2(time*.22,time*.05)); u+=(n.rg-.5)*.05*storm; }
    vec3 c=look(u);
    if(ink<.5){ vec3 n=look(u+vec2(px.x,0.)), s=look(u-vec2(px.x,0.)), e=look(u+vec2(0.,px.y)), w=look(u-vec2(0.,px.y)); vec3 b=(n+s+e+w)*.25; vec3 d=clamp((c-b)/(.25+max(c,b)),-.25,.25); c=max(c+c*d*.75,0.);
      if(kFlou>0.){ vec2 v=trajet(u); float L=length(v); if(L>px.y*1.6){ v*=min(1.,.030/L); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), W=1., pres=length(corps.xyz)+corps.w, moi=step(pres,loin(u)); for(int i=0;i<7;i++){ vec2 q=clamp(u+v*((float(i)+j)/7.-.5),.001,.999); float k=mix(1.,step(pres,loin(q))+.02,moi); c+=look(q)*k; W+=k; } c/=W; } }
      if(kAo>0.){ float a=texture2D(aoT,u).r; c*=mix(1.,a,kAo*mix(1.,.45,smoothstep(.25,1.6,lum(c)*exposure))); }
      c+=texture2D(volT,u).rgb; }
    c+=texture2D(bloom,u).rgb*.16+texture2D(rayT,u).rgb;
    c*=exposure*eye; c=agx(c);
    float l=lum(c); vec3 shC=vec3(.88,.97,1.1), hiC=vec3(1.05,1.,.91); c*=mix(vec3(1.),mix(shC,hiC,smoothstep(.03,.6,l)),warm); c=mix(vec3(l),c,1.08); c*=mix(vec3(1.),vec3(1.03,.97,.86),smoothstep(.55,1.,l)*warm);
    c=pow(max(c*gain+lift*(1.-c),0.),vec3(gam)); l=lum(c); c=max(mix(vec3(l),c,sat),0.);
    if(ink>.001){
      vec2 o=px*1.6; float a=lum(agx(look(u+vec2(-o.x,-o.y))*exposure)), b2=lum(agx(look(u+vec2(o.x,-o.y))*exposure)), c2=lum(agx(look(u+vec2(-o.x,o.y))*exposure)), d=lum(agx(look(u+o)*exposure));
      a=pow(a,.45);b2=pow(b2,.45);c2=pow(c2,.45);d=pow(d,.45); float e=length(vec2(a+c2-b2-d,a+b2-c2-d)); float g=pow(l,.45);
      vec2 f=vUv*vec2(px.y/px.x,1.); float fib=texture2D(noise,f*vec2(1.2,26.)).b*.5+texture2D(noise,f*vec2(22.,1.)).b*.5; float bl=texture2D(noise,f*.8).r;
      vec3 pap=mix(vec3(.60,.44,.24),vec3(.83,.69,.45),.25+.5*fib+.5*bl); pap*=.92+.16*fib;
      float ha=sin((f.x+f.y)*520.+bl*9.)*.5+.5, hb=sin((f.x-f.y)*520.+bl*9.)*.5+.5; float sh=smoothstep(.48,.30,g)*smoothstep(.35,.75,ha)*.75+smoothstep(.30,.14,g)*smoothstep(.35,.75,hb)*.8;
      float li=smoothstep(.05,.24,e+.05*(bl-.5)); vec3 inkC=vec3(.12,.05,.025); vec3 wash=mix(vec3(.62,.24,.10),vec3(.95,.86,.66),smoothstep(.12,.62,g)); vec3 im=pap*mix(vec3(1.),wash*1.12,.62); im=mix(im,inkC,clamp(sh*.55+li*.9,0.,.94));
      vec2 ed=abs(vUv-.5)*2.; float edge=smoothstep(.80,.99,max(ed.x,ed.y)+(bl-.5)*.28+(fib-.5)*.1); im=mix(im,pap*.92,edge); c=mix(c,im,ink);
    }
    float v=dot(q,q); c*=1.-v*vig*(1.-ink*.4);
    if(storm>.001){ float n=texture2D(noise,vUv*vec2(.7,.45)+vec2(-time*.30,time*.03)).r*.6+texture2D(noise,vUv*vec2(2.,1.1)+vec2(-time*.7,0.)).g*.4; float k=smoothstep(1.-storm*1.35,1.35-storm*1.35+.1,n); c=mix(c,vec3(.62,.36,.13)*(.55+.75*n),clamp(k,0.,1.)); }
    c+=vec3(1.,.74,.36)*flash;
    c=mix(c,vec3(.012,.007,.004),fade);
    float g=fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5; c=pow(max(c,0.),vec3(1./2.2)); c+=g*.022*(1.-l*.5);
    if(abs(q.y)>.5-bars*.115) c=vec3(0.);
    gl_FragColor=vec4(c,1.); }`, { t: { value: null }, bloom: { value: null }, rayT: { value: null }, noise: G.uNoise, px: { value: new THREE.Vector2() }, time: G.uTime, ink: { value: 0 }, fade: { value: 1 }, storm: { value: 0 }, warm: { value: 1 }, vig: { value: .75 }, exposure: { value: 1 }, focus: { value: 0 }, bars: { value: 0 }, flash: { value: 0 }, eye: { value: 1 }, kAo: { value: 0 }, kFlou: { value: 0 }, gam: { value: 1 }, sat: { value: 1 }, lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) }, aoT: { value: null }, volT: { value: null }, prof: { value: null }, inv: { value: new THREE.Matrix4() }, prev: { value: new THREE.Matrix4() }, corps: { value: this.corps } })
  private w = 1; private h = 1; private rayRT!: THREE.WebGLRenderTarget; sunVisible = 1; ms = 16; private hist = 0
  private noir = new THREE.DataTexture(new Uint8Array(4), 1, 1)

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.autoClear = false; this.renderer.info.autoReset = false; this.noir.needsUpdate = true
    this.quad.frustumCulled = false; this.qs.add(this.quad); this.scene.matrixWorldAutoUpdate = true
    addEventListener('resize', () => this.resize()); this.setQuality('equilibree')
  }
  /** Effets coupés un à un quand la machine peine : reflets, pénombre, lumière volumétrique, occlusion. */
  private eco = 0; private calme = 0
  get niveau(): Niveau { const n = LEVEL[this.quality], e = this.eco; return e ? { ...n, refl: 0, pen: n.pen && e < 2, vol: e < 3 ? n.vol : 0, ao: e < 4 ? n.ao : 0 } : n }
  setQuality(q: Quality) { this.quality = q; this.eco = 0; this.scale = LEVEL[q].max; this.resize(true) }
  resize(force = false) {
    const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio, 1.5), s = this.scale
    this.renderer.setPixelRatio(1); this.renderer.setSize(Math.round(W * dpr), Math.round(H * dpr), false)
    const w = Math.max(2, Math.round(W * dpr * s)), h = Math.max(2, Math.round(H * dpr * s))
    this.camera.aspect = W / H; this.camera.updateProjectionMatrix()
    if (!force && w === this.w && h === this.h) return
    this.w = w; this.h = h; this.hdr?.depthTexture?.dispose(); this.hdr?.dispose(); [...this.aoRT, ...this.volRT].forEach(m => m.dispose()); this.reflRT?.dispose(); this.mips.forEach(m => m.dispose()); this.rayRT?.dispose()
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false } as const
    this.hdr = new THREE.WebGLRenderTarget(w, h, { ...o, type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, depthBuffer: true, samples: LEVEL[this.quality].msaa }); this.hdr.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType)
    const N = LEVEL[this.quality], part = (k: number, f = 1, m = o as object) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k * f)), m)
    this.aoRT = N.ao ? [part(N.ao), part(N.ao)] : []; this.volRT = N.vol ? [part(N.vol), part(N.vol)] : []; this.reflRT = N.refl ? part(N.refl, 1, { ...o, depthBuffer: true }) : null; G.uPen.value.w = N.pen ? 1 : 0
    this.mips = [2, 4, 8, 16, 32].map(k => new THREE.WebGLRenderTarget(Math.max(1, w / k | 0), Math.max(1, h / k | 0), { ...o, type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat }))
    this.rayRT = new THREE.WebGLRenderTarget(Math.max(1, w / 4 | 0), Math.max(1, h / 4 | 0), { ...o, type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat })
    const S = LEVEL[this.quality].shadow
    if (!this.sh || this.sh.width !== S) { this.sh?.dispose(); this.sh = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true, generateMipmaps: false, format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const d = new THREE.DepthTexture(S, S, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.sh.depthTexture = d; G.uShadow.value = d; G.uShadowZ.value = this.sh.texture; G.uShadowP.value.x = 1 / S }
  }
  private shadow(focus: THREE.Vector3) {
    const inside = G.uInside.value > .5; let cam: THREE.Camera
    if (inside) { cam = this.spotCam; G.uShadowP.value.z = .0009; G.uShadowP.value.w = .02 } else {
      const r = this.shadowRange, c = this.shadowCam, d = G.uSunDir.value; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 420; c.updateProjectionMatrix()
      const S = this.sh.width, texel = 2 * r / S; c.up.set(0, 1, 0); c.position.copy(focus).addScaledVector(d, 220); c.lookAt(focus); c.updateMatrixWorld()
      const v = new THREE.Vector3().copy(focus).applyMatrix4(c.matrixWorldInverse); const ox = Math.round(v.x / texel) * texel - v.x
      const wq = c.quaternion, right = new THREE.Vector3(1, 0, 0).applyQuaternion(wq), upv = new THREE.Vector3(0, 1, 0).applyQuaternion(wq)
      const fx = focus.dot(right), fy = focus.dot(upv); c.position.addScaledVector(right, Math.round(fx / texel) * texel - fx + ox * 0).addScaledVector(upv, Math.round(fy / texel) * texel - fy); c.updateMatrixWorld()
      cam = c; G.uShadowP.value.z = .0006; G.uShadowP.value.w = .05; G.uPen.value.x = 1 / (2 * r)
    }
    cam.layers.set(CASTER); (G.uShadowM.value as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const swap: [THREE.Mesh, THREE.Material][] = []
    this.scene.traverseVisible(o => { const m = o as THREE.Mesh; if (m.isMesh && m.layers.isEnabled(CASTER)) { const s = (m.material as Surface).shadowMaterial; if (s) { swap.push([m, m.material as THREE.Material]); m.material = s } } })
    this.renderer.setRenderTarget(this.sh); this.renderer.setClearColor(0xffffff, 1); this.renderer.clear(true, true, false); this.renderer.setClearColor(0, 0); G.uShadow.value = G.uShadowZ.value = null; this.renderer.render(this.scene, cam); G.uShadow.value = this.sh.depthTexture; G.uShadowZ.value = this.sh.texture
    for (const [m, a] of swap) m.material = a
  }
  /** Déclare un plan réfléchissant. La carte graphique dit s'il se voit vraiment : caché par une dune, il ne coûte rien. */
  refleter(m: THREE.Mesh, portee: number) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, d = m.userData; d.portee = portee; d.vu = 0; let q: WebGLQuery | null = null, attente = false
    m.onBeforeRender = () => { if (q && attente && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { d.vu = gl.getQueryParameter(q, gl.QUERY_RESULT) ? 20 : Math.max(0, d.vu - 4); attente = false } if (!attente) { q ??= gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED, q!); d.mesure = true } }
    m.onAfterRender = () => { if (d.mesure) { gl.endQuery(gl.ANY_SAMPLES_PASSED); d.mesure = false; attente = true } }
    this.miroirs.push(m)
  }
  /** Rend la scène vue de l'autre côté du plan réfléchissant le plus proche, s'il est à l'écran. */
  private reflet() {
    G.uReflK.value = 0; const rt = this.reflRT, c = this.camera; if (!rt || !this.niveau.refl || G.uInside.value > .5) return
    this.fru.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); let best: THREE.Mesh | null = null, bd = 1e9
    for (const m of this.miroirs) { let v = m.userData.vu > 0; for (let o: THREE.Object3D | null = m; o; o = o.parent) if (!o.visible) { v = false; break } if (!v || c.position.y < m.position.y + .05 || !this.fru.intersectsObject(m)) continue; const g = m.geometry; g.boundingBox ?? g.computeBoundingBox(); const d = g.boundingBox!.clone().applyMatrix4(m.matrixWorld).distanceToPoint(c.position); if (d > m.userData.portee) continue; if (d < bd) { bd = d; best = m } }
    if (!best) return
    const y = best.position.y, v = this.vcam, d = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion); v.position.set(c.position.x, 2 * y - c.position.y, c.position.z); v.up.set(up.x, -up.y, up.z); v.lookAt(v.position.x + d.x, v.position.y - d.y, v.position.z + d.z); v.projectionMatrix.copy(c.projectionMatrix); v.updateMatrixWorld()
    G.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse)
    // plan de coupe oblique : rien de ce qui est sous l'eau
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + .04).applyMatrix4(v.matrixWorldInverse), P = v.projectionMatrix.elements, k = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), q = new THREE.Vector4((Math.sign(k.x) + P[8]) / P[0], (Math.sign(k.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); k.multiplyScalar(2 / k.dot(q)); P[2] = k.x; P[6] = k.y; P[10] = k.z + 1; P[14] = k.w
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert(); best.visible = false; const cache = [...this.legers, ...(best.userData.portee < 100 ? this.lourds : [])].filter(o => o.visible); cache.forEach(o => { o.visible = false }); const pen = G.uPen.value.w; G.uPen.value.w = 0; G.uRefl.value = null; this.renderer.setRenderTarget(rt); this.renderer.clear(true, true, false); this.renderer.render(this.scene, v); best.visible = true; cache.forEach(o => { o.visible = true }); G.uPen.value.w = pen; G.uRefl.value = rt.texture; G.uReflK.value = 1
  }
  private flouter(c: THREE.PerspectiveCamera, dt: number) {
    const u = this.final.uniforms, R = new THREE.Matrix4().extractRotation(c.matrixWorld), saut = this.vieuxP.distanceTo(c.position) > 5 || this.vieuxQ.angleTo(c.quaternion) > .6
    u.inv.value.copy(R).multiply(c.projectionMatrixInverse); u.prev.value.copy(this.vieille).multiply(new THREE.Matrix4().makeTranslation(c.position)); u.kFlou.value = this.flou && LEVEL[this.quality].flou && !saut && dt > 0 && (this.vieuxQ.angleTo(c.quaternion) > .0016 || this.vieuxP.distanceTo(c.position) > .02) ? Math.min(1, .5 * .0167 / Math.max(dt, .008)) : 0
    this.corps.x -= c.position.x; this.corps.y -= c.position.y; this.corps.z -= c.position.z; this.vieille.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.vieuxP.copy(c.position); this.vieuxQ.copy(c.quaternion)
  }
  private blit(m: THREE.ShaderMaterial, rt: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.renderer.setRenderTarget(rt); this.renderer.render(this.qs, this.qc) }
  render(focus: THREE.Vector3, dt: number) {
    const r = this.renderer, N = this.niveau, cam = this.camera; G.uPen.value.w = N.pen ? 1 : 0; r.info.reset(); this.avant?.(); this.scene.updateMatrixWorld()
    if (G.uShadowP.value.y > .5) this.shadow(focus)
    this.reflet()
    r.setRenderTarget(this.hdr); r.clear(true, true, false); r.render(this.scene, this.camera)
    const prof = this.hdr.depthTexture, ty = Math.tan(cam.fov * Math.PI / 360), F = this.final.uniforms; F.prof.value = prof
    const adoucir = (a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget) => { const u = this.lisse.uniforms; u.t.value = a.texture; u.px.value.set(1 / a.width, 0); this.blit(this.lisse, b); u.t.value = b.texture; u.px.value.set(0, 1 / a.height); this.blit(this.lisse, a) }
    if (N.ao) { const [a, b] = this.aoRT, u = this.occ.uniforms; u.prof.value = prof; u.tan2.value.set(ty * cam.aspect, ty); this.blit(this.occ, a); adoucir(a, b); F.aoT.value = a.texture; F.kAo.value = .92 } else F.kAo.value = 0
    if (N.vol) { const [a, b] = this.volRT, u = this.volu.uniforms; u.prof.value = prof; u.tan2.value.set(ty * cam.aspect, ty); u.uCam.value.copy(cam.position); u.uRot.value.setFromMatrix4(cam.matrixWorld); this.blit(this.volu, a); adoucir(a, b); F.volT.value = a.texture } else F.volT.value = this.noir
    this.flouter(cam, dt)
    let src = this.hdr.texture; let sw = this.w, sh = this.h
    this.mips.forEach((m, i) => { this.down.uniforms.t.value = src; this.down.uniforms.px.value.set(1 / sw, 1 / sh); this.down.uniforms.first.value = i ? 0 : 1; this.blit(this.down, m); src = m.texture; sw = m.width; sh = m.height })
    // rayons du soleil depuis l'image réduite
    const p = G.uSunDir.value.clone().multiplyScalar(1000).add(this.camera.position).project(this.camera); const front = G.uSunDir.value.dot(new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion))
    const u0 = this.final.uniforms, on = front > 0 && G.uInside.value < .5 ? Math.max(0, 1 - Math.max(Math.abs(p.x), Math.abs(p.y)) * .55) * this.sunVisible : 0
    this.rays.uniforms.t.value = this.mips[2].texture; this.rays.uniforms.c.value.set(p.x * .5 + .5, p.y * .5 + .5); this.rays.uniforms.k.value = on * .22; if (N.vol) u0.rayT.value = this.noir; else { this.blit(this.rays, this.rayRT); u0.rayT.value = this.rayRT.texture }
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true
    for (let i = this.mips.length - 1; i > 0; i--) { const a = this.mips[i], b = this.mips[i - 1]; this.up.uniforms.t.value = a.texture; this.up.uniforms.px.value.set(1 / a.width, 1 / a.height); this.up.uniforms.k.value = .9; this.blit(this.up, b) }
    const u = this.final.uniforms; u.t.value = this.hdr.texture; u.bloom.value = this.mips[0].texture; u.px.value.set(1 / this.w, 1 / this.h)
    this.blit(this.final, null)
    this.adapt(dt)
  }
  /** Ajuste la finesse pour rester fluide. */
  private adapt(dt: number) {
    if (dt > .2) return; this.ms += (dt * 1000 - this.ms) * .05; if (!this.adaptive || ++this.hist < 50) return; this.hist = 0
    const max = LEVEL[this.quality].max, old = this.scale
    if (this.ms > 21 && this.scale < max - .05 && this.eco < 4 && LEVEL[this.quality].ao) { this.eco++; this.calme = 0; return } if (this.ms < 17.4 && this.scale >= max - .01 && this.eco && ++this.calme > 14) { this.eco--; this.calme = -30; return }
    if (this.ms > 21) this.scale = Math.max(.45, this.scale - .07); else if (this.ms < 17.4 && this.scale < max) this.scale = Math.min(max, this.scale + .035)
    if (Math.abs(old - this.scale) > .01) this.resize()
  }
}
