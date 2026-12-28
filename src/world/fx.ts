import * as THREE from 'three'
import { G, COMMON } from '../core/shade'
import { rng } from './noise'

const R = rng(3)
/** Poussières et grains : un nuage de points replié autour du visiteur. */
export class Dust {
  pts: THREE.Points; u = { uC: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(16, 5, 16) }, uWindV: { value: new THREE.Vector3(1.6, .05, .5) }, uSize: { value: 26 }, uCol: { value: new THREE.Color(1, .75, .45) }, uAmt: { value: .5 }, uPx: { value: 720 } }
  constructor(n: number) {
    const p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p[i * 3] = R(); p[i * 3 + 1] = R(); p[i * 3 + 2] = R(); s[i] = R() }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('sd', new THREE.BufferAttribute(s, 1))
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: COMMON + `attribute float sd; uniform vec3 uC, uBox, uWindV; uniform float uSize, uPx; varying float vA; varying vec3 vW;
      void main(){ vec3 b=uBox; vec3 q=position*b+uWindV*uTime*(.6+.8*sd)+vec3(sin(uTime*.7+sd*40.),sin(uTime*.5+sd*90.)*.5,cos(uTime*.6+sd*70.))*.25; q=mod(q-uC,b)-b*.5; vec3 w=uC+q; vW=w; vec4 v=viewMatrix*vec4(w,1.); float d=-v.z; vec3 e=abs(q)/(b*.5); vA=(1.-smoothstep(.7,1.,max(e.x,max(e.y,e.z))))*smoothstep(.15,.9,d)*(.35+.65*sd); gl_Position=projectionMatrix*v; gl_PointSize=clamp(uSize*(.4+sd)*uPx/720./max(d,.2)*.1,1.,14.); }`,
      fragmentShader: COMMON + `uniform vec4 uLightP[6]; uniform vec3 uLightC[6]; uniform int uLightN; uniform vec3 uCol; uniform float uAmt; varying float vA; varying vec3 vW; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.1,r)*vA*uAmt; vec3 c=uCol*(uInside>.5?vec3(.0):uSunCol*.10*(.3+1.6*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),4.))); for(int i=0;i<uLightN;i++){ vec3 l=uLightP[i].xyz-vW; c+=uLightC[i]*.05*uCol/(dot(l,l)+.6); } gl_FragColor=vec4(c*a,1.); }` })
    m.uniforms = { ...G, ...this.u } as any; this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.renderOrder = 80
  }
}

/** Nappes de sable soulevées par le vent, au ras du sol. */
export function sandSheets(n = 26) {
  const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = R(); g.setAttribute('sd', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n
  const u = { uC: { value: new THREE.Vector3() }, uAmt: { value: 1 }, uGr: { value: 0 } }
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: COMMON + `attribute vec4 sd; uniform vec3 uC; uniform float uGr; varying vec2 vU; varying float vA; varying vec3 vW; varying float vS; void main(){ vec2 b=vec2(110.); vec2 p=mod(sd.xy*b+vec2(3.4,1.1)*uTime*(.7+.6*sd.z)-uC.xz,b)-b*.5; vec3 w=vec3(uC.x+p.x,uGr+.9+sd.w*1.1,uC.z+p.y); vec3 to=normalize(vec3(cameraPosition.x-w.x,0.,cameraPosition.z-w.z)); vec3 rt=vec3(to.z,0.,-to.x); w+=rt*position.x*(16.+14.*sd.z)+vec3(0.,1.,0.)*position.y*(2.4+2.4*sd.w); float d=distance(w,cameraPosition); vA=smoothstep(5.,18.,d)*(1.-smoothstep(38.,54.,length(p)))*sin(3.1416*fract(sd.w+uTime*.05*(.6+sd.x))); vU=uv; vS=sd.z; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: COMMON + `uniform float uAmt; varying vec2 vU; varying float vA, vS; varying vec3 vW; void main(){ float n=texture2D(uNoise,vU*vec2(.55,.16)+vec2(-uTime*.045+vS*7.,vS)).r*texture2D(uNoise,vU*vec2(1.4,.5)+vec2(-uTime*.10,vS*3.)).g; float e=smoothstep(0.,.25,vU.x)*smoothstep(1.,.75,vU.x)*smoothstep(0.,.35,vU.y)*smoothstep(1.,.3,vU.y); float a=smoothstep(.16,.62,n)*e*vA*uAmt*.55; vec3 c=mix(uFogCol,uFogSun,pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),3.)*.7)*1.02; gl_FragColor=vec4(c,a); }` })
  m.uniforms = { ...G, ...u } as any; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 70; return { o, u }
}

export function flame(size = 1) {
  const g = new THREE.PlaneGeometry(.17 * size, .34 * size); g.translate(0, .13 * size, 0)
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: COMMON + `varying vec2 vU; void main(){ vU=uv; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); vec3 rt=normalize(cross(up,vec3(0.,0.,1.))); float s=length(modelMatrix[0].xyz); vec3 p=c.xyz+(rt*position.x+up*position.y)*s; gl_Position=projectionMatrix*vec4(p,1.); }`,
    fragmentShader: COMMON + `varying vec2 vU; void main(){ vec2 u=vU; float t=uTime; float n=texture2D(uNoise,vec2(u.x*.35,u.y*.28-t*.62)).r-.5, n2=texture2D(uNoise,vec2(u.x*.8+.3,u.y*.5-t*1.1)).g-.5; float x=(u.x-.5)*2.+(n*1.1+n2*.55)*u.y; float w=mix(.62,.0,pow(u.y,.85))*smoothstep(0.,.13,u.y); float d=smoothstep(w,w*.15,abs(x)); float core=smoothstep(w*.6,0.,abs(x))*smoothstep(.62,.0,u.y); vec3 c=mix(vec3(2.6,.42,.03),vec3(7.,3.0,.62),core)*d; c+=vec3(.1,.18,.7)*smoothstep(.16,.02,u.y)*d; gl_FragColor=vec4(c*smoothstep(1.,.55,u.y),1.); }` })
  m.uniforms = G as any; const o = new THREE.Mesh(g, m); o.renderOrder = 90; o.frustumCulled = false; return o
}

/** Traces de pas du visiteur dans le sable. */
export class Footprints {
  mesh: THREE.InstancedMesh; private i = 0; private m = new THREE.Matrix4()
  constructor(readonly n = 90) {
    const g = new THREE.PlaneGeometry(.30, .42); g.rotateX(-Math.PI / 2); const t = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('born', t)
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: COMMON + 'attribute float born; varying vec2 vU; varying float vB; varying vec2 vS; void main(){ vU=uv*2.-1.; vB=born; mat3 r=mat3(instanceMatrix); vS=vec2(dot(normalize(r[0]),uSunDir),-dot(normalize(r[2]),uSunDir)); gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: COMMON + 'varying vec2 vU; varying float vB; varying vec2 vS; float sole(vec2 p){ float a=length((p-vec2(0.,.30))/vec2(.36,.42)); float b=length((p-vec2(0.,-.52))/vec2(.28,.28)); float c=length((p-vec2(.03,-.1))/vec2(.24,.45)); return min(a,min(b,c)); } void main(){ float d=sole(vU), dx=sole(vU+vS*.13); float inn=smoothstep(1.02,.86,d); float rim=smoothstep(1.35,1.02,d)*(1.-inn); float sh=clamp((dx-d)*2.2,-1.,1.); float a=inn*(.36+.26*sh)+rim*max(-sh,0.)*.35; vec3 c=sh>0.||inn>.5?vec3(.10,.055,.025):vec3(1.2,.85,.5); gl_FragColor=vec4(c,clamp(a,0.,.7)*clamp((40.-(uTime-vB))/8.,0.,1.)); }' })
    m.uniforms = G as any; this.mesh = new THREE.InstancedMesh(g, m, n); this.mesh.frustumCulled = false; this.mesh.renderOrder = 30; this.m.makeScale(0, 0, 0); for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, this.m)
  }
  add(p: THREE.Vector3, n: THREE.Vector3, yaw: number) { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)); this.mesh.setMatrixAt(this.i, this.m.compose(p, q, new THREE.Vector3(1, 1, 1))); const b = this.mesh.geometry.attributes.born as THREE.InstancedBufferAttribute; b.setX(this.i, G.uTime.value); b.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true; this.i = (this.i + 1) % this.n }
  clear() { this.m.makeScale(0, 0, 0); for (let i = 0; i < this.n; i++) this.mesh.setMatrixAt(i, this.m); this.mesh.instanceMatrix.needsUpdate = true }
}
