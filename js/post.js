// HDR pipeline: MSAA scene target -> dual-filter bloom -> filmic composite
class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const vs = 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}'; const mk = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 vUv;' + f, depthTest: false, depthWrite: false, toneMapped: false });
    this.down = mk({ t: { value: null }, p: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D t;uniform vec2 p;uniform float first;vec3 s(vec2 o){vec3 c=min(texture2D(t,vUv+o*p).rgb,vec3(40.));if(first>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.9,2.4,l)*min(1.,9./max(l,1e-3))/(1.+l*.05);}return c;}void main(){gl_FragColor=vec4((s(vec2(0))*4.+s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))/8.,1.);}`);
    this.up = mk({ t: { value: null }, b: { value: null }, p: { value: new THREE.Vector2() } }, `uniform sampler2D t,b;uniform vec2 p;vec3 s(float x,float y){return texture2D(t,vUv+vec2(x,y)*p).rgb;}void main(){vec3 c=(s(-2.,0.)+s(2.,0.)+s(0.,2.)+s(0.,-2.)+2.*(s(-1.,1.)+s(1.,1.)+s(1.,-1.)+s(-1.,-1.)))/12.;gl_FragColor=vec4(c*.85+texture2D(b,vUv).rgb,1.);}`);
    this.comp = mk({ t: { value: null }, b: { value: null }, uE: { value: 1 }, uB: { value: .1 }, uBlur: { value: 0 }, uC: { value: new THREE.Vector2(.5, .5) }, p: { value: new THREE.Vector2() }, uT: { value: 0 }, uSh: { value: .1 }, uG: { value: new THREE.Vector3(1, 1, 1) }, uA: { value: 1.6 }, uHz: { value: new THREE.Vector4() }, uHt: { value: 0 }, uFade: { value: 1 } }, `uniform sampler2D t,b;uniform float uE,uB,uBlur,uT,uSh,uA,uFade;uniform vec2 uC,p;uniform vec3 uG;uniform vec4 uHz;uniform float uHt;
vec3 tm(vec3 c){c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
void main(){vec2 d=vUv-uC,q0=vUv;
 // hot exhaust gas bends the light behind the car
 if(uHz.w>0.){vec2 e=(vUv-uHz.xy)*vec2(uA*.62,1.)/uHz.z;float r=dot(e,e);if(r<1.){float m=(1.-r)*(1.-r)*uHz.w;vec2 g=e*9.;q0+=m*vec2(sin(g.y*2.3-uHt*13.+sin(g.x*1.9+uHt*5.)*1.4)+.6*sin(g.y*4.9-uHt*21.+g.x*2.),.7*sin(g.x*2.7+uHt*7.+g.y*1.6));}}
 vec3 c=texture2D(t,q0).rgb;
 if(uSh>.0){vec3 n=(texture2D(t,vUv+vec2(p.x,0)).rgb+texture2D(t,vUv-vec2(p.x,0)).rgb+texture2D(t,vUv+vec2(0,p.y)).rgb+texture2D(t,vUv-vec2(0,p.y)).rgb)*.25;vec3 q=c+(c-n)*uSh;c=clamp(q,min(c,n)*.6,max(c,n)*1.35);}
 if(uBlur>.004){float r=length(d*vec2(uA,1.));float k=uBlur*smoothstep(.24,.95,r);vec3 a=c;for(int i=1;i<7;i++)a+=texture2D(t,vUv-d*k*float(i)/6.).rgb;c=a/7.;}
 c+=texture2D(b,vUv).rgb*uB;float v=dot(d*vec2(1.,.9),d*vec2(1.,.9));c*=uE*uG*(1.-v*.30);c=tm(c*1.42);
 c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.02);c=mix(c,c*c*(3.-2.*c),.03);c=c*.965+.012;
 c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;gl_FragColor=vec4(c*uFade,1.);}`);
    // edge smoothing on the finished picture: leaves, rails and wires stop crawling
    this.fx = mk({ t: { value: null }, p: { value: new THREE.Vector2() } }, `uniform sampler2D t;uniform vec2 p;float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){vec3 m=texture2D(t,vUv).rgb;float a=L(texture2D(t,vUv+vec2(-1,-1)*p).rgb),b=L(texture2D(t,vUv+vec2(1,-1)*p).rgb),c=L(texture2D(t,vUv+vec2(-1,1)*p).rgb),d=L(texture2D(t,vUv+vec2(1,1)*p).rgb),l=L(m);float mn=min(l,min(min(a,b),min(c,d))),mx=max(l,max(max(a,b),max(c,d)));
 if(mx-mn<max(.05,mx*.14)){gl_FragColor=vec4(m,1.);return;}vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float k=max((a+b+c+d)*.03125,.0078);g=clamp(g/(min(abs(g.x),abs(g.y))+k),-7.,7.)*p;
 vec3 q=.5*(texture2D(t,vUv+g*(1./3.-.5)).rgb+texture2D(t,vUv+g*(2./3.-.5)).rgb),w=q*.5+.25*(texture2D(t,vUv-g*.5).rgb+texture2D(t,vUv+g*.5).rgb);float o=L(w);gl_FragColor=vec4(o<mn||o>mx?q:w,1.);}`);
    // last step: enlarge to the screen's own pixels with a bicubic filter and bring back local contrast
    this.big = mk({ t: { value: null }, p: { value: new THREE.Vector2() }, k: { value: .5 } }, `uniform sampler2D t;uniform vec2 p;uniform float k;
void main(){vec2 s=vUv/p,c=floor(s-.5)+.5,f=s-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,q=(c+w2/w)*p,a=(c-1.)*p,b=(c+2.)*p;
 vec3 m=texture2D(t,q).rgb,l=texture2D(t,vec2(a.x,q.y)).rgb,r=texture2D(t,vec2(b.x,q.y)).rgb,u=texture2D(t,vec2(q.x,a.y)).rgb,d=texture2D(t,vec2(q.x,b.y)).rgb;
 float km=w.x*w.y,kl=w0.x*w.y,kr=w3.x*w.y,ku=w.x*w0.y,kd=w.x*w3.y;vec3 o=(m*km+l*kl+r*kr+u*ku+d*kd)/(km+kl+kr+ku+kd),mn=min(m,min(min(l,r),min(u,d))),mx=max(m,max(max(l,r),max(u,d)));
 vec3 h=sqrt(clamp(min(mn,1.-mx)/max(mx,vec3(1e-3)),0.,1.));o+=(o-(l+r+u+d)*.25)*h*k;gl_FragColor=vec4(clamp(o,mn,mx),1.);}`);
    this.lv = [];
  }
  setSize(w, h, samples, bloom) {
    this.w = w; this.h = h; this.bloom = bloom; const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }; if (this.rt) this.rt.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true, samples }); this.lv.forEach(l => { l.dispose(); }); this.lv = []; (this.ups || []).forEach(l => l.dispose()); this.ups = [];
    const lo = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }; if (this.ldr) { this.ldr.dispose(); this.ldr2.dispose(); } this.ldr = new THREE.WebGLRenderTarget(w, h, lo); this.ldr2 = new THREE.WebGLRenderTarget(w, h, lo); this._blk = 0; let a = w, b = h; for (let i = 0; i < (bloom ? 6 : 1); i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.lv.push(new THREE.WebGLRenderTarget(a, b, o)); this.ups.push(new THREE.WebGLRenderTarget(a, b, o)); }
  }
  pass(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.r.render(this.scene, this.cam); }
  render(scene, cam, o) {
    const r = this.r; r.setRenderTarget(this.rt); r.render(scene, cam); let last = null;
    if (this.bloom) {
      let src = this.rt.texture, w = this.w, h = this.h; this.lv.forEach((l, i) => { this.down.uniforms.t.value = src; this.down.uniforms.p.value.set(1 / w, 1 / h); this.down.uniforms.first.value = i ? 0 : 1; this.pass(this.down, l); src = l.texture; w = l.width; h = l.height; });
      let s = this.lv[this.lv.length - 1]; for (let i = this.lv.length - 2; i >= 0; i--) { this.up.uniforms.t.value = s.texture; this.up.uniforms.b.value = this.lv[i].texture; this.up.uniforms.p.value.set(.5 / s.width, .5 / s.height); this.pass(this.up, this.ups[i]); s = this.ups[i]; } last = s;
    } else if (!this._blk) { r.setRenderTarget(this.lv[0]); r.setClearColor(0, 1); r.clear(); this._blk = 1; }
    const u = this.comp.uniforms; u.t.value = this.rt.texture; u.b.value = (last || this.lv[0]).texture; u.p.value.set(1 / this.w, 1 / this.h); u.uE.value = o.exposure; u.uB.value = this.bloom ? .05 : 0; u.uBlur.value = o.blur; u.uT.value = Math.random() * 100; u.uA.value = this.w / this.h; u.uFade.value = o.fade; u.uC.value.set(.5, .46 + (o.cy || 0)); u.uSh.value = o.sharp; if (o.hz) { u.uHz.value.copy(o.hz); u.uHt.value = U.uTime.value % 300; } else u.uHz.value.w = 0; if (o.grade) u.uG.value.set(...o.grade); this.pass(this.comp, this.ldr); this.fx.uniforms.t.value = this.ldr.texture; this.fx.uniforms.p.value.set(1 / this.w, 1 / this.h); this.pass(this.fx, this.ldr2); this.big.uniforms.t.value = this.ldr2.texture; this.big.uniforms.p.value.set(1 / this.w, 1 / this.h); this.pass(this.big, null);
  }
}
