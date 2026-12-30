// Shared lighting model: baked mountain/tree shadows, sky-matched fog, headlights and
// moving roadside reflections, injected into the stock three.js materials.
const U = { uSt: { value: new THREE.Vector4(0, 0, 0, 0) },
  uNz: { value: null }, uFogT: { value: null }, uIrr: { value: new THREE.Color() }, // noise table, blurred sky for haze, light from above
  uLMa: { value: new THREE.Vector3(1 / 4096, 0, .5) }, uLMb: { value: new THREE.Vector3(0, -1 / 4096, .5) }, uCT: { value: new THREE.Vector4(0, 1, 0, 0) }, // where a point lies in the baked light pictures; city highway: direction, on
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(.4, .7, .5) }, uSunCol: { value: new THREE.Color() },
  uSel: { value: new THREE.Vector4(1, 0, 0, 0) },           // day / sunset shadow channel, lamps, no-sun
  uLA: { value: null }, uLB: { value: null }, uSky: { value: null }, uHgt: { value: null },
  uAmbU: { value: new THREE.Color() }, uAmbD: { value: new THREE.Color() },
  uFog: { value: new THREE.Vector4(.00016, .0022, 1, 0) },   // density, height falloff, sky gain, sun glow
  uSpd: { value: 0 }, uWet: { value: 0 }, uNight: { value: 0 },
  uHP: { value: new THREE.Vector3() }, uHF: { value: new THREE.Vector3(0, 0, 1) }, uHR: { value: new THREE.Vector3(1, 0, 0) }, uHI: { value: 0 }, uKey: { value: 0 }, uKeyD: { value: new THREE.Vector3(0, 1, 0) }, uHB: { value: 0 },
  uLC: { value: new THREE.Vector3(1, .72, .42) }, uCW: { value: new THREE.Vector2(.9, .9) }, // colour of the street lamps; height of the city road's edges, left and right
  uBr: { value: new THREE.Vector4(0, 0, 0, 0) }, uBrC: { value: new THREE.Vector3(1, .035, .02) }, // glow behind the car: pos + intensity, colour (brake lights or exhaust flame)
  uShC: { value: new THREE.Vector3() }, uShR: { value: 52 }, uCam: { value: new THREE.Vector3() }, uRefl: { value: 1 },
  // tunnel: mouth xz + axis, (floor height, length, on, camera inside), lamp light, haze colour, haze length
  uTF: { value: new THREE.Vector4(1e6, 1e6, 0, 1) }, uTL: { value: new THREE.Vector4(0, 7200, 0, 0) }, uTC: { value: new THREE.Vector3() }, uTZ: { value: new THREE.Vector3() }, uTH: { value: 760 }, uTP: { value: [] }, uTQ: { value: new THREE.Vector2() },
};
const GLSL_COMMON = /* glsl */`
uniform float uTime,uWet,uNight,uHI,uHB,uShR,uRefl,uKey;uniform vec3 uKeyD;uniform vec3 uBrC,uSunDir,uSunCol,uAmbU,uAmbD,uHP,uHF,uHR,uShC,uCam;uniform vec4 uSel,uFog,uBr;uniform sampler2D uLA,uLB,uSky,uNz,uFogT;
varying vec3 vWP;
uniform vec3 uLMa,uLMb,uLC;uniform vec2 uCW;uniform vec4 uCT;vec2 lmUV(vec3 p){vec3 q=vec3(p.xz,1.);return vec2(dot(q,uLMa),dot(q,uLMb));}
vec2 skyUV(vec3 d){float el=asin(clamp(d.y,-1.,1.))/1.5707963;return vec2(atan(d.z,d.x)/6.2831853,pow(clamp((el+.055)/1.08,0.,1.),.7407407));}
vec3 skyDec(vec3 e){e=min(e,vec3(.985));vec3 q=e*e;return q/(1.-q);}
vec3 skyLod(vec3 d,float l){vec2 u=skyUV(d);u.x=fract(u.x);return skyDec(textureLod(uSky,u,l).rgb)*uFog.z;}
vec4 texLo(sampler2D t,vec2 u,float fw){return textureLod(t,u,log2(fw*float(textureSize(t,0).x)+1e-6));}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=p-i;return textureLod(uNz,(i+f*f*(3.-2.*f)+.5)/256.,0.).r;}
vec4 bakedLight(vec3 p){vec2 u=lmUV(p);vec3 a=texture2D(uLA,u).rgb,b=texture2D(uLB,u).rgb;
 float far=smoothstep(uShR*.72,uShR*.98,length(p.xz-uShC.xz));float s=dot(a.xy,uSel.xy)+uSel.w,t=dot(b.xy,uSel.xy)+uSel.w;
 s*=1.-.62*uSel.x*(1.-uNight)*smoothstep(.50,.72,textureLod(uNz,p.xz*.0001625+uTime*vec2(.00034,.00019),0.).g);
 return vec4(s*mix(1.,t,far),a.z,b.z*uSel.z,mix(1.,t,.0));}
vec3 headlight(vec3 p,vec3 n){if(uHI<=0.)return vec3(0);vec3 d=p-uHP;float f=dot(d,uHF);if(f<.2)return vec3(0);float x=dot(d,uHR)/f,y=d.y/f-uHF.y/max(length(uHF.xz),.1);
 float l=length(d);float cut=mix(smoothstep(.035,-.03,y-max(0.,-x)*.10),1.,uHB);float pat=uHB*.55*exp(-x*x*9.-y*y*16.)+exp(-x*x*5.5)*(cut*exp(-y*y*26.)*1.2+.05*exp(-y*y*9.));pat+=.55*exp(-(x*x*30.+(y+.045)*(y+.045)*700.))*cut;
 float at=1./(1.+l*l*mix(.0011,.00038,uHB)+l*.012);float nl=max(dot(n,-d/l),0.)*.92+.08;return vec3(1.,.95,.86)*uHI*pat*at*nl*smoothstep(.2,2.2,f)*smoothstep(mix(230.,460.,uHB),120.,l);}
uniform vec4 uTF,uTL;uniform vec3 uTC,uTZ;uniform float uTH;
vec3 tnL(vec3 p){vec2 q=p.xz-uTF.xy;return vec3(q.x*uTF.w-q.y*uTF.z,p.y-uTL.x,dot(q,uTF.zw));}
float tnIn(vec3 l){return uTL.z*step(abs(l.x),9.4)*step(-2.,l.y)*step(l.y,7.4)*smoothstep(-1.,18.,l.z);}
vec3 tnLit(vec3 l,vec3 n){float up=n.y*.5+.5;return uTC*(.13+.52*up)*(.84+.16*cos(l.z*.7853982))+uAmbU*.8*exp(-max(l.z,0.)*.08);}
vec3 tnEnv(vec3 l,vec3 r,float ro){vec3 d=vec3(r.x*uTF.w-r.z*uTF.z,r.y,dot(r.xz,uTF.zw));if(abs(d.x)<1e-3)d.x=1e-3;if(abs(d.y)<1e-3)d.y=1e-3;float tx=(8.6*sign(d.x)-l.x)/d.x,ty=(d.y>0.?6.6-l.y:-l.y-.02)/d.y,t=max(min(tx,ty),0.);vec3 h=l+d*t;
 float b=.10+ro*2.2+t*.012;float lx=smoothstep(.2+b,.2-b,abs(abs(h.x)-3.4)),z=abs(fract(h.z/8.+.5)-.5)*8.,lz=mix(smoothstep(1.3+b,1.3-b,z),.33,clamp(b*.35,0.,1.));
 vec3 c=ty<tx?(d.y>0.?uTC*(.10+8.5*lx*lz/(1.+b*1.6)):uTC*.07):uTC*(h.y>3.1?.10:.27);return mix(uAmbU*.42,c,smoothstep(-2.-b*9.,3.+b*9.,h.z));}
uniform vec4 uSt;vec3 stLight(vec3 p){vec3 d=uSt.xyz-p;return uSt.w*vec3(1.,.93,.82)*smoothstep(21.,4.,length(d.xz))*smoothstep(-.3,1.2,d.y);}
 vec3 brakeGlow(vec3 p){vec3 d=p-uBr.xyz;return uBrC*uBr.w/(1.+dot(d,d)*1.6);}
vec4 haze(vec3 p,out float l){vec3 v=p-uCam;l=length(v);vec3 d=v/max(l,1e-3);float a=uFog.y;float hy=max(uCam.y,0.);float k=abs(d.y)>1e-4?(1.-exp(-a*l*d.y))/(a*l*d.y):1.;float f=1.-exp(-uFog.x*l*exp(-a*hy)*clamp(k,0.,4.));
 float mu=max(dot(d,uSunDir),0.),m3=mu*mu*mu,m6=m3*m3;vec3 n=normalize(vec3(d.x,.045+max(d.y,0.)*.6,d.z)),h=skyDec(textureLod(uFogT,.5+.5*n.xz/(1.+n.y),0.).rgb)*uFog.z;return vec4(h+uSunCol*uFog.w*(m6*m6*.10+m3*.025),clamp(f,0.,1.));}
// city lamps: bars of light, five rows over the road, one every 40 m; seen in paint, glass and water
vec3 ctyLamps(vec3 p,vec3 r,float ro){if(r.y<.02||uSel.z<.05)return vec3(0.);vec2 d=uCT.xy;float X=p.x*d.y-p.z*d.x,S=dot(p.xz,d),rx=r.x*d.y-r.z*d.x,rs=dot(r.xz,d),t=(10.9-p.y)/r.y,lx=X+rx*t,ls=S+rs*t,w=.09+ro*t*1.1;
 vec2 q=vec2(max(min(abs(lx-5.8),abs(lx-12.))-.97,0.),max(abs(fract(ls*.025+.5)-.5)*40.-.12,0.)),k=vec2(max(min(abs(lx+8.8),abs(lx-26.6))-.97,0.),max(abs(fract(ls*.025)-.5)*40.-.12,0.));
 return uLC*(exp(-dot(q,q)/(w*w))+exp(-dot(k,k)/(w*w)))*min(9.,1.6/w)*smoothstep(420.,140.,t);}
// the same lamps on asphalt: a stretched highlight for the next lamps along the line of sight
vec3 ctySheen(vec3 p,float al){vec2 d=uCT.xy;vec3 v=uCam-p;vec3 V=normalize(vec3(v.x*d.y-v.z*d.x,v.y,dot(v.xz,d)));float X=p.x*d.y-p.z*d.x,S=dot(p.xz,d),a2=al*al,g=0.,sg=V.z>0.?-1.:1.;
 for(int i=0;i<3;i++){float b=float(i)*sg;for(int j=0;j<2;j++){float o=j==0?0.:20.;vec3 L=vec3((j==0?(X<8.9?5.8:12.):(X<8.9?-8.8:26.6))-X,10.9,(floor(S/40.-o*.025+.5)+b)*40.+o-S);float l2=dot(L,L);L/=sqrt(l2);float h=normalize(L+V).y,q=h*h*(a2-1.)+1.;g+=a2/(q*q)*L.y/(l2+60.)*(.04+.96*pow(1.-max(dot(L,normalize(L+V)),0.),5.));}}return uLC*g;}
// city: house fronts, the walls beside the road and the lamps mirrored in paint and wet asphalt
vec3 ctyRefl(vec3 p,vec3 r,float ro,vec3 sky){vec2 d=uCT.xy;float X=p.x*d.y-p.z*d.x,S=dot(p.xz,d),rx=r.x*d.y-r.z*d.x,rs=dot(r.xz,d);if(abs(rx)<.004)rx=.004;bool lf=rx>0.;float W=lf?48.:-30.,t=(W-X)/rx,hs=S+rs*t,hy=p.y+r.y*t,l=floor(hs/32.),hh=hash12(vec2(l,lf?7.:3.)),h=3.+30.*hh*hh,b=.5+ro*9.+t*.01,nt=smoothstep(.05,.45,uNight);
 float m=smoothstep(h+b,h-b,hy)*smoothstep(900.,260.,t);vec2 w=vec2(hs/6.4,hy/3.7),f=fract(w);float a=clamp(b*.30-.10,0.,1.),lit=step(.64,hash12(floor(w)+l))*step(.04,f.x)*step(f.x,.96)*smoothstep(.2,.75,f.y)*step(f.y,.86);
 vec3 al=mix(vec3(.30,.27,.23),vec3(.20,.23,.27),hash12(vec2(l,5.))),c=al*(uAmbU*.55+uSunCol*.045*(1.-uSel.w))+vec3(1.,.90,.74)*nt*mix(lit*.8,.13,a);c=mix(sky,c,m);
 float tn=((lf?8.5:-11.2)-X)/rx,hn=p.y+r.y*tn,sn=S+rs*tn,H=lf?uCW.x:uCW.y,bn=.05+ro*tn;if(tn>0.&&hn<H+bn){float po=smoothstep(.90-bn,.96+bn,abs(fract(sn*.25)-.5)*2.)*step(2.,H);vec3 wc=(H>2.?vec3(.15,.155,.165):vec3(.30,.295,.285))*(1.-.5*po);c=mix(c,wc*(uAmbU*.7+uSunCol*.05*(1.-uSel.w)+uLC*uSel.z*.55*exp(-max(hn,0.)*.05)),smoothstep(H+bn,H-bn,hn)*smoothstep(420.,140.,tn));}
 return c+ctyLamps(p,r,ro)*uSel.z;}
vec3 fogged(vec3 c,vec3 p){float l;vec4 h=haze(p,l);if(uTL.w>0.){float t=tnIn(tnL(p));c=mix(c,h.rgb,h.a*(1.-t));return mix(c,uTZ,(1.-exp(-l/uTH))*t);}return mix(c,h.rgb,h.a);}
`;
const LIGHTS_BEGIN = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color*=gBL.x;');
// roadside trees sliding through the paint: intersect the reflected ray with virtual walls beside the car
const ENV_PARS = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/return envMapColor\.rgb \* envMapIntensity;\s*#else/, () => `
 vec3 ec=envMapColor.rgb*envMapIntensity;
 #ifdef CAR_REFL
 if(uCT.z>.5){if(roughness<.6)ec=mix(ec,ctyRefl(vWP,reflectVec,roughness,ec),1.-roughness);}else if(uRefl>0.&&roughness<.45){vec3 r=reflectVec;float hl=length(r.xz)+1e-3;vec3 h=vWP+r*(11./hl);float t=vnoise(h.xz*.42)*.6+vnoise(h.xz*1.7)*.4;float top=vWP.y-1.+2.2+t*t*17.;float m=smoothstep(top+1.4,top-1.4,h.y)*smoothstep(.0,.12,hl);vec3 tc=(uAmbU*.10+uSunCol*.05*gBL.x*(.4+t))*vec3(.62,.82,.42)*envMapIntensity;tc*=.55+.9*vnoise(vec2(h.x*3.1+h.z*2.3,h.y*2.2));ec=mix(ec,tc,m*uRefl*(1.-roughness*1.6));}
 #endif
 if(gTn>0.)ec=mix(ec,tnEnv(gTl,reflectVec,roughness)*envMapIntensity,gTn);
 return ec;

		#else`);
// surfaces that always face up (road, forecourts): one sky lookup in place of the filtered environment cube
const ENV_FLAT = `
#ifdef USE_ENVMAP
uniform vec3 uIrr;
vec3 getIBLIrradiance(const in vec3 normal){return PI*uIrr*envMapIntensity;}
vec3 getIBLRadiance(const in vec3 viewDir,const in vec3 normal,const in float roughness){vec3 r=inverseTransformDirection(normalize(mix(reflect(-viewDir,normal),normal,roughness*roughness)),viewMatrix);r.y=max(r.y,.01);
 vec3 c=mix(skyLod(normalize(r),1.+roughness*5.),uIrr,smoothstep(.35,1.,roughness))*mix(1.,mix(.45,1.,smoothstep(.0,.75,r.y)),smoothstep(.1,.6,roughness));if(gTn>0.)c=mix(c,tnEnv(gTl,r,roughness),gTn);if(uCT.z>.5&&uWet>.1)c=ctyRefl(vWP,normalize(r),roughness,c);return c*envMapIntensity;}
#endif`;
// shadows: four hardware-filtered lookups in a depth texture instead of seventeen unpacked ones
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('uniform sampler2D directionalShadowMap[', 'uniform sampler2DShadow directionalShadowMap[')
  .replace(/float getShadow\( sampler2D shadowMap[\s\S]*?\n\t\}/, () => `float getShadow(sampler2DShadow m,vec2 sz,float k,float bias,float rad,vec4 q){vec3 c=q.xyz/q.w;c.z+=bias;if(c.x<=0.||c.y<=0.||c.x>=1.||c.y>=1.||c.z>=1.)return 1.;vec2 t=rad/sz;
 return mix(1.,.25*(texture(m,vec3(c.xy+vec2(-.9,-.35)*t,c.z))+texture(m,vec3(c.xy+vec2(.35,-.9)*t,c.z))+texture(m,vec3(c.xy+vec2(.9,.35)*t,c.z))+texture(m,vec3(c.xy+vec2(-.35,.9)*t,c.z))),k);}`);
function makeShadowMap(light) {
  const n = light.shadow.mapSize, d = new THREE.DepthTexture(n.x, n.y, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
  const t = new THREE.WebGLRenderTarget(n.x, n.y, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d }), c = t.textures[0]; t.lit = false; Object.defineProperty(t, 'texture', { get: () => t.lit ? d : c, set() { } }); light.shadow.map = t;
}
// the engine asks the map for its colour texture: hand it the depth texture once the shadow pass is over
function hookShadows(renderer, light) { const m = renderer.shadowMap, f = m.render; m.render = function () { const t = light.shadow.map; if (t) t.lit = false; f.apply(m, arguments); if (light.shadow.map) light.shadow.map.lit = true; }; }
// red: random numbers for vnoise(); green: ready-made cloud shadows, 32 cells across
function makeNoise() { const n = new Uint8Array(131072); let s = 1234567; for (let i = 0; i < 65536; i++) { s = (s * 16807) % 2147483647; n[i * 2] = s >> 8 & 255; } const vn = (x, y, m) => { const a = Math.floor(x), b = Math.floor(y), f = x - a, g = y - b, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (i, j) => n[(((j % m + m) % m) * 256 + ((i % m + m) % m)) * 2] / 255; return (h(a, b) * (1 - u) + h(a + 1, b) * u) * (1 - v) + (h(a, b + 1) * (1 - u) + h(a + 1, b + 1) * u) * v; }; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) n[(y * 256 + x) * 2 + 1] = 255 * (vn(x / 8, y / 8, 32) * .75 + vn(x / 2, y / 2, 128) * .25); const t = new THREE.DataTexture(n, 256, 256, THREE.RGFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uNz.value = t; }
makeNoise();
// once per time of day: a small map of the blurred sky for the haze, and the light a horizontal surface gets
let skyRT = null, irrRT = null;
function bakeSky(renderer) {
  const vs = 'varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,0.,1.);}', run = (rt, f) => { const g = new THREE.PlaneGeometry(2, 2), m = new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: vs, fragmentShader: GLSL_COMMON.replace('varying vec3 vWP;', 'varying vec2 q;') + f, depthTest: false, depthWrite: false }), o = new THREE.Mesh(g, m), s = new THREE.Scene(); o.frustumCulled = false; s.add(o); const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(s, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(old); g.dispose(); m.dispose(); };
  U.uFogT.value = null; skyRT = skyRT || new THREE.WebGLRenderTarget(128, 128, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); irrRT = irrRT || new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  run(skyRT, 'void main(){float r=dot(q,q);vec3 n=normalize(vec3(2.*q.x,max(1.-r,0.),2.*q.y));vec2 u=skyUV(n);gl_FragColor=vec4(textureLod(uSky,u,4.6).rgb,1.);}'); U.uFogT.value = skyRT.texture;
  run(irrRT, 'void main(){vec3 s=vec3(0.);for(int i=0;i<256;i++){float a=(float(i)+.5)/256.,f=float(i)*2.399963,r=sqrt(a);vec3 d=vec3(r*cos(f),sqrt(1.-a),r*sin(f));s+=min(skyLod(d,2.),vec3(24.));}gl_FragColor=vec4(s/256.,1.);}');
  const b = new Float32Array(4); renderer.readRenderTargetPixels(irrRT, 0, 0, 1, 1, b); U.uIrr.value.setRGB(b[0], b[1], b[2]);
}
const chunkOK = LIGHTS_BEGIN.includes('gBL.x') && ENV_PARS.includes('CAR_REFL');
if (!chunkOK) console.warn('three.js shader chunks changed');

// opt: vert (GLSL before project), color (GLSL after map), normal, rough, emissive, lambert (own ambient), car, defs
function patch(mat, opt = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, opt.uniforms || {});
    const lam = opt.lambert, fol = opt.fol, near = opt.near, vb = fol || near; // haze is worked out per corner; for leaves and the player's car the baked light too
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${GLSL_COMMON}${vb ? 'varying vec4 vBL;' : ''}${near ? '' : 'varying vec4 vFg;'}\n${opt.vpars || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${opt.vnormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${opt.vert || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n q=instanceMatrix*q;\n#endif\n vWP=(modelMatrix*q).xyz;}\n${vb ? 'vBL=bakedLight(vWP);' : ''}${near ? '' : '{float hl;vec4 hz=haze(vWP,hl);vFg=vec4(hz.rgb*hz.a,1.-hz.a);}'}${opt.vend || ''}`);
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\n${opt.car ? '#define CAR_REFL\n' : ''}vec4 gBL;float gTn;vec3 gTl;${vb ? 'varying vec4 vBL;' : ''}${near ? '' : 'varying vec4 vFg;'}\n${GLSL_COMMON}\n${opt.pars || ''}`)
      .replace('#include <envmap_physical_pars_fragment>', opt.flat ? ENV_FLAT : ENV_PARS)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\ngBL=${vb ? 'vBL' : 'bakedLight(vWP)'};${fol ? 'gTn=0.;gTl=vec3(0.);' : 'gTl=vec3(0.);gTn=0.;if(uTL.z>0.){gTl=tnL(vWP);gTn=tnIn(gTl);gBL.xz*=1.-gTn;}'}\n${opt.pre || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${opt.color || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${opt.rough || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${opt.normal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${opt.emissive || ''}`)
      .replace('#include <lights_fragment_begin>', opt.dao ? LIGHTS_BEGIN.replace('directLight.color*=gBL.x;', 'directLight.color*=gBL.x*mix(.35,1.,smoothstep(.05,.5,vAO));') : LIGHTS_BEGIN)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
 vec3 gWN=inverseTransformDirection(normal,viewMatrix);
 ${lam ? `{float up=gWN.y*.5+.5;reflectedLight.indirectDiffuse+=mix(uAmbD,uAmbU,up)*diffuseColor.rgb;}` : ''}
 {float ao=${opt.car ? 'mix(gBL.y,1.,.35)' : 'gBL.y'}*${opt.ao || '1.'};reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=mix(1.,ao,${opt.dao ? '.92' : '.55'});}
reflectedLight.indirectDiffuse*=1.-gTn;
 reflectedLight.directDiffuse+=diffuseColor.rgb*((gTn>0.?tnLit(gTl,gWN)*gTn*${opt.nohl ? '.42' : '1.'}:vec3(0.))+${opt.nohl ? 'vec3(0)' : opt.car ? `headlight(vWP,gWN)*smoothstep(1.4,3.,dot(vWP-uHP,uHF))*${opt.hl || '1.'}` : 'headlight(vWP,gWN)'}+brakeGlow(vWP)*${opt.car ? '.3' : '1.'}+(uLC*gBL.z*${opt.car ? '1.25' : '2.1'}+stLight(vWP)*${opt.car ? '.62' : '.40'})*${opt.car ? 'mix(.10+.90*pow(gWN.y*.5+.5,2.5),.30+.70*pow(gWN.y*.5+.5,1.6),uCT.z)*' : ''}${opt.lamp || '1.'}${opt.car ? '+uKey*max(dot(gWN,uKeyD),0.)' : ''});`)
      .replace('#include <fog_fragment>', '')
      .replace('#include <opaque_fragment>', `${opt.post || ''}\n#include <opaque_fragment>\n ${near ? '' : fol ? 'gl_FragColor.rgb=gl_FragColor.rgb*vFg.a+vFg.rgb;' : 'gl_FragColor.rgb=uTL.w>0.?fogged(gl_FragColor.rgb,vWP):gl_FragColor.rgb*vFg.a+vFg.rgb;'}`);
    sh.fragmentShader = f; mat.userData.sh = sh;
  };
  mat.customProgramCacheKey = () => opt.key || JSON.stringify([opt.color, opt.vert, opt.normal, opt.rough, opt.emissive, opt.car, opt.lambert, opt.post, opt.pre, opt.vend]);
  return mat;
}
