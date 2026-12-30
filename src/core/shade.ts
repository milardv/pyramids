import * as THREE from 'three'

/** Réglages de lumière partagés par toutes les matières du jeu. */
export const G = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(.5, .5, .5).normalize() },
  uSunCol: { value: new THREE.Color(3, 2.4, 1.7) },
  uSkyCol: { value: new THREE.Color(.35, .45, .65) },
  uHorCol: { value: new THREE.Color(.8, .6, .4) },
  uGndCol: { value: new THREE.Color(.35, .26, .16) },
  uFogCol: { value: new THREE.Color(.75, .6, .45) },
  uFogSun: { value: new THREE.Color(1.6, 1.0, .5) },
  uFog: { value: new THREE.Vector4(.0012, .02, 0, 1) },
  uInside: { value: 0 },
  uShadow: { value: null as THREE.Texture | null },
  uShadowM: { value: new THREE.Matrix4() },
  uShadowP: { value: new THREE.Vector4(1 / 2048, 1, .0008, 50) },
  uFocus: { value: new THREE.Vector3() },
  uPyrA: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
  uPyrB: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
  uPyrN: { value: 0 },
  uLightP: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
  uLightC: { value: Array.from({ length: 6 }, () => new THREE.Color(0, 0, 0)) },
  uLightN: { value: 0 },
  /** Rang à partir duquel les lumières sont des lampes fixes, déjà cuites dans les parois. */
  uLightB: { value: 6 },
  uSpot: { value: new THREE.Vector4(0, 0, -1, .5) },
  uNoise: { value: null as THREE.Texture | null },
  /** Souffle de Khep : centre, rayon, puis force. */
  uOnde: { value: new THREE.Vector4() },
  uOndeK: { value: 0 },
  /** Ciel capté en cube, de plus en plus flou avec le niveau : reflets et lumière ambiante. */
  uEnv: { value: null as THREE.Texture | null },
  /** Profondeur vue du soleil, pour mesurer la pénombre ; x : mètre en UV, y : profondeur en mètres, z : ouverture, w : activée. */
  uShadowZ: { value: null as THREE.Texture | null },
  uPen: { value: new THREE.Vector4(.01, 419, .05, 0) },
  /** Image reflétée par le plan d'eau ou le dallage poli le plus proche. */
  uRefl: { value: null as THREE.Texture | null },
  uReflM: { value: new THREE.Matrix4() },
  uReflK: { value: 0 },
}

export const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform float uTime, uInside; uniform vec3 uSunDir, uSunCol, uSkyCol, uHorCol, uGndCol, uFogCol, uFogSun, uFocus; uniform vec4 uFog;
uniform sampler2D uNoise;
float hash1(float n){ return fract(sin(n*127.1)*43758.5453); }
float sq(float x){ return x*x; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`

export const LIGHTING = /* glsl */ `
uniform samplerCube uEnv; uniform sampler2D uShadowZ; uniform vec4 uPen;
uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform vec4 uShadowP, uSpot;
uniform vec4 uPyrA[8], uPyrB[8]; uniform int uPyrN;
uniform vec4 uLightP[6], uOnde; uniform vec3 uLightC[6]; uniform int uLightN, uLightB; uniform float uOndeK;

float mapShadow(vec3 P, vec3 N){
  if(uShadowP.y<.5) return 1.;
  vec4 s = uShadowM*vec4(P+N*uShadowP.w,1.); s.xyz/=s.w; s.xyz=s.xyz*.5+.5;
  if(s.x<0.||s.y<0.||s.x>1.||s.y>1.||s.z>1.) return 1.;
  float z=s.z-uShadowP.z, t=uShadowP.x*1.1, r=0., a=ign(gl_FragCoord.xy)*6.2832; vec2 e=abs(s.xy-.5)*2.; float bord=smoothstep(.85,1.,max(e.x,e.y))*(1.-uInside);
  if(uPen.w>.5){
    // pénombre : plus l'objet qui cache la lumière est loin, plus le bord de l'ombre est doux
    float m=uInside>.5?.020:uPen.x*uPen.z*12., b=0., n=0.;
    for(int i=0;i<6;i++){ float q=float(i)*2.39996, k=(float(i)+.25)/5.5; float d=texture2D(uShadowZ,s.xy+vec2(cos(q),sin(q))*k*m).r; if(d<z){ b+=d; n+=1.; } }
    if(n<.5) return 1.; b/=n;
    if(uInside>.5){ float dr=4.8/(40.-z*39.88), db=4.8/(40.-b*39.88); m=clamp(.05*(dr-db)/(db*dr),t,.020); } else m=clamp((z-b)*uPen.y*uPen.z*uPen.x,t,m);
    a*=smoothstep(2.5,9.,m/uShadowP.x); // le bord net reste sans grain, seul le flou large est tramé
    for(int i=0;i<9;i++){ float q=a+float(i)*2.39996, k=sqrt((float(i)+.5)/9.); r+=texture(uShadow,vec3(s.xy+vec2(cos(q),sin(q))*k*m,z)); }
    return mix(r/9.,1.,bord);
  }
  vec2 c=vec2(cos(a),sin(a))*t, d=vec2(-c.y,c.x);
  r+=texture(uShadow,vec3(s.xy+c,z)); r+=texture(uShadow,vec3(s.xy-c,z)); r+=texture(uShadow,vec3(s.xy+d*1.6,z)); r+=texture(uShadow,vec3(s.xy-d*1.6,z));
  return mix(r*.25,1.,bord);
}
// Ombre exacte des pyramides : on coupe le rayon solaire avec le volume.
float pyrShadow(vec3 P){
  float sh=1.; vec3 d=uSunDir;
  for(int i=0;i<uPyrN;i++){
    vec4 A=uPyrA[i], B=uPyrB[i]; vec3 o=P-vec3(A.x,A.y,A.z); float half0=A.w, k=B.x;
    float t0=0., t1=1e5;
    for(int j=0;j<4;j++){
      vec2 n = j==0?vec2(1,0):j==1?vec2(-1,0):j==2?vec2(0,1):vec2(0,-1);
      float dist=dot(o.xz,n)+o.y/k-half0, v=dot(d.xz,n)+d.y/k;
      if(v<0.) t0=max(t0,-dist/v); else if(dist>0.) t1=-1.; else t1=min(t1,-dist/max(v,1e-5));
    }
    float vy=d.y; t1=min(t1,(B.y-o.y)/max(vy,1e-4)); t0=max(t0,-o.y/max(vy,1e-4));
    float ch=t1-t0; if(ch>0.) sh=min(sh,1.-smoothstep(.2,1.+t0*.035,ch));
  }
  return sh;
}
vec3 envColor(vec3 R, float rough){ return textureLod(uEnv,R,rough*5.).rgb + uSunCol*.5*pow(max(dot(R,uSunDir),0.),180.)*(1.-rough)*(1.-uInside); }
float D_V(float nl,float nv,float nh,float r){ float a=r*r, a2=a*a; float d=nh*nh*(a2-1.)+1.; float k=a*.5+.0001; return a2/(3.1416*d*d)*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); }
struct Surf { vec3 alb; vec3 N; float rough; float metal; float ao; float trans; vec3 emi; vec3 sss; };
// Lumière qui entre dans la peau et ressort à côté : le rouge va plus loin que le bleu.
vec3 peau(float nl, vec3 k){ vec3 w=k*.26; return max((nl+w)/((1.+w)*(1.+w)),0.); }
vec3 lightSurf(Surf s, vec3 P, vec3 gN, float cloud){
  vec3 V=normalize(cameraPosition-P); float nv=max(dot(s.N,V),.03);
  vec3 f0=mix(vec3(.035),s.alb,s.metal), dif=s.alb*(1.-s.metal); vec3 c=s.emi; vec3 R=reflect(-V,s.N);
  bool chair=s.sss.r>0.; vec3 F=f0+(max(vec3(1.-s.rough),f0)-f0)*pow(1.-nv,5.);
  if(uInside<.5){
    float nl=dot(s.N,uSunDir); vec3 L=uSunDir;
    float wrap=s.trans>0.?max(0.,-nl)*s.trans:0.;
    if(chair){
      float py=pyrShadow(P); if(py>0.){ float m=mapShadow(P,gN); vec3 H=normalize(L+V), v=mix(vec3(m),vec3(1.),s.sss*.07); float n=max(nl,0.);
      c+=(dif*(peau(nl,s.sss)+s.sss*pow(max(dot(V,-normalize(L+s.N*.5)),0.),4.)*.045)*v+(F*D_V(n,nv,max(dot(s.N,H),0.),s.rough)+F*.35*D_V(n,nv,max(dot(s.N,H),0.),s.rough*.55))*n*m)*uSunCol*py; }
    } else if(nl>0.||wrap>0.){
      float sh=pyrShadow(P); if(sh>0.) sh*=mapShadow(P,gN)*cloud;
      vec3 H=normalize(L+V); float n=max(nl,0.);
      c+=(dif*(n+wrap)+F*D_V(n,nv,max(dot(s.N,H),0.),s.rough)*n)*uSunCol*sh;
    }
    float up=s.N.y*.5+.5; vec3 amb=mix(uGndCol,mix(uHorCol*.5,uSkyCol,.35+.65*up),smoothstep(0.,1.,up));
    amb=mix(amb,mix(uGndCol,textureLod(uEnv,vec3(s.N.x,max(s.N.y,0.)+.12,s.N.z),4.2).rgb,smoothstep(0.,1.,up)),.65);
    c+=dif*amb*s.ao;
    c+=envColor(R,s.rough)*F*s.ao*(1.-s.rough*.75)*mix(.35,1.,s.metal);
  } else {
    c+=dif*uSkyCol*s.ao*(.6+.4*s.N.y); c+=F*uSkyCol*s.ao*mix(.3,2.5,s.metal)*(1.-s.rough*.6);
  }
  for(int i=0;i<uLightN;i++){
    #ifdef BAKED
    if(i>=uLightB) break;
    #endif
    vec3 l=uLightP[i].xyz-P; float d2=dot(l,l), r=uLightP[i].w; if(d2>r*r) continue;
    float d=sqrt(d2); l/=d; float nl=dot(s.N,l); if(nl<=0.&&!chair) continue; vec3 dn=vec3(nl); if(chair){ dn=peau(nl,s.sss); nl=max(nl,0.); }
    float at=sq(clamp(1.-sq(d2/(r*r)),0.,1.))/(d2+1.3);
    if(i==0&&uInside>.5) at*=mix(.18,1.,mapShadow(P,gN))*mix(.35,1.,smoothstep(uSpot.w-.45,uSpot.w+.2,dot(-l,uSpot.xyz)));
    vec3 H=normalize(l+V); c+=(dif*dn+F*D_V(nl,nv,max(dot(s.N,H),0.),max(s.rough,.12))*nl)*uLightC[i]*at*mix(.45,1.,s.ao);
  }
  if(uOndeK>0.){ float q=length(P-uOnde.xyz)-uOnde.w; if(q<4.) c+=vec3(2.6,1.35,.35)*uOndeK*(exp(-q*q*mix(.5,4.,uInside))+.10*exp(min(q,0.)*mix(.12,.5,uInside)))*(.35+s.ao*.65); }
  return c;
}
`
/** Image en miroir du plan réfléchissant ; à défaut, le ciel. `dn` : pente de la surface, `r` : rugosité. */
export const MIROIR = /* glsl */ `
uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflK;
vec3 miroir(vec3 P, vec3 N, vec2 dn, float r){
  vec3 c=envColor(reflect(normalize(P-cameraPosition),N),r); if(uReflK<=0.) return c;
  vec4 p=uReflM*vec4(P,1.); vec2 u=p.xy/p.w+dn; float b=r*.035; vec3 m=texture2D(uRefl,clamp(u,.002,.998)).rgb;
  if(b>.001){ float a=ign(gl_FragCoord.xy)*6.2832; vec2 o=vec2(cos(a),sin(a))*b; m=(m+texture2D(uRefl,clamp(u+o,.002,.998)).rgb+texture2D(uRefl,clamp(u-o,.002,.998)).rgb+texture2D(uRefl,clamp(u+vec2(-o.y,o.x)*1.6,.002,.998)).rgb)*.25; }
  return mix(c,m,uReflK);
}`
export const FOG = /* glsl */ `
vec3 applyFog(vec3 c, vec3 P){
  vec3 d=P-cameraPosition; float l=length(d); d/=max(l,1e-4);
  if(uInside>.5){ return mix(c,uFogCol,1.-exp(-l*uFog.x)); }
  float k=uFog.y, dy=d.y*k; float base=uFog.x*exp(-max(cameraPosition.y-uFog.z,-40.)*k);
  float od=base*(abs(dy)<1e-5?l:(1.-exp(-l*dy))/dy); float a=(1.-exp(-od))*uFog.w;
  float s=max(dot(d,uSunDir),0.); vec3 f=mix(uFogCol,uFogSun,pow(s,5.)*.75+pow(s,40.)*.25);
  return mix(c,f,a);
}
`

/** Relief calculé : rangées de coups de ciseau obliques laissées par les carriers. `q` en mètres, `g` graine du bloc. */
const CISEAU = /* glsl */ `
vec2 ciseau(vec2 q, float g){
  q=mat2(.86,.51,-.51,.86)*q; float y=q.y*11., r=floor(y), fy=y-r, x=q.x*27.+hash1(r*1.7+g*17.)*9., c=floor(x), k=x-c-.5; float net=1.-smoothstep(.15,.5,fwidth(q.x)*27.);
  return vec2(k*1.5*smoothstep(0.,.2,fy)*smoothstep(1.,.7,fy),(fy-.5)*.45)*step(.22,hash1(c*3.1+r*7.7+g))*net;
}`

const VERT = (chunk: string, head: string) => /* glsl */ `
${COMMON}
#ifdef TINT
attribute vec4 tint;
#endif
varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vTint;
${head}
void main(){
  vec3 p=position; vec3 n=normal; vec2 u=uv; mat4 m=modelMatrix; vec4 tn=vec4(1.);
  #ifdef TINT
  tn=tint;
  #endif
  #ifdef USE_INSTANCING
  m=modelMatrix*instanceMatrix;
  #endif
  ${chunk}
  vec4 w=m*vec4(p,1.); vP=w.xyz; vN=normalize(mat3(m)*n); vUv=u; vTint=tn;
  gl_Position=projectionMatrix*viewMatrix*w;
}`

const FRAG = (chunk: string, head: string) => /* glsl */ `
${COMMON}
varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vTint;
#ifndef DEPTH
${LIGHTING}
${FOG}
${CISEAU}
// Perturbe une normale avec une texture XY, sans tangentes stockées.
vec3 bump(vec3 N, vec2 uv, vec2 xy){
  vec3 dp1=dFdx(vP), dp2=dFdy(vP); vec2 a=dFdx(uv), b=dFdy(uv);
  vec3 q=cross(dp2,N), r=cross(N,dp1); vec3 T=q*a.x+r*b.x, B=q*a.y+r*b.y; float inv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));
  return normalize(N*sqrt(max(1.-dot(xy,xy),.05))+(T*xy.x+B*xy.y)*inv);
}
#endif
${head}
void main(){
  #ifdef DEPTH
  #ifdef CUT
  ${chunk}
  #endif
  gl_FragColor=vec4(gl_FragCoord.z);
  #else
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N;
  Surf s; s.alb=vec3(.5); s.N=N; s.rough=.9; s.metal=0.; s.ao=1.; s.trans=0.; s.emi=vec3(0.); s.sss=vec3(0.); float cloud=1.; float alpha=1.;
  ${chunk}
  vec3 col=lightSurf(s,vP,N,cloud); col=applyFog(col,vP);
  gl_FragColor=vec4(col,alpha);
  #endif
}`

export interface SurfaceOptions {
  vert?: string; vertHead?: string; frag: string; fragHead?: string
  uniforms?: Record<string, THREE.IUniform>; defines?: Record<string, string | number>
  side?: THREE.Side; transparent?: boolean; depthWrite?: boolean; cut?: boolean; polygonOffset?: number; shadowSide?: THREE.Side
}
export interface Surface extends THREE.ShaderMaterial { shadowMaterial?: THREE.ShaderMaterial }

/** Matière du jeu : un morceau de shader, éclairé par le modèle commun, avec sa version pour la carte d'ombre. */
export function surface(o: SurfaceOptions): Surface {
  const uniforms = { ...G, ...(o.uniforms ?? {}) }
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT(o.vert ?? '', o.vertHead ?? ''), fragmentShader: FRAG(o.frag, o.fragHead ?? ''),
    defines: { ...(o.defines ?? {}) }, side: o.side ?? THREE.FrontSide, transparent: !!o.transparent, depthWrite: o.depthWrite ?? true,
  }) as Surface
  m.uniforms = uniforms
  if (o.polygonOffset) { m.polygonOffset = true; m.polygonOffsetFactor = o.polygonOffset; m.polygonOffsetUnits = o.polygonOffset }
  const cut = o.cut ? { CUT: 1 } : {}
  const d = new THREE.ShaderMaterial({ vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, defines: { ...(o.defines ?? {}), DEPTH: 1, ...cut }, side: o.shadowSide ?? THREE.DoubleSide })
  d.uniforms = uniforms
  m.shadowMaterial = d
  return m
}

export const CASTER = 1
/** Déclare un objet comme projetant une ombre. */
export function casts<T extends THREE.Mesh>(m: T): T { m.layers.enable(CASTER); return m }
