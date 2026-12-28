// Shared lighting model: baked mountain/tree shadows, sky-matched fog, headlights and
// moving roadside reflections, injected into the stock three.js materials.
const U = { uSt: { value: new THREE.Vector4(0, 0, 0, 0) },
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(.4, .7, .5) }, uSunCol: { value: new THREE.Color() },
  uSel: { value: new THREE.Vector4(1, 0, 0, 0) },           // day / sunset shadow channel, lamps, no-sun
  uLA: { value: null }, uLB: { value: null }, uSky: { value: null }, uHgt: { value: null },
  uAmbU: { value: new THREE.Color() }, uAmbD: { value: new THREE.Color() },
  uFog: { value: new THREE.Vector4(.00016, .0022, 1, 0) },   // density, height falloff, sky gain, sun glow
  uWet: { value: 0 }, uNight: { value: 0 },
  uHP: { value: new THREE.Vector3() }, uHF: { value: new THREE.Vector3(0, 0, 1) }, uHR: { value: new THREE.Vector3(1, 0, 0) }, uHI: { value: 0 },
  uBr: { value: new THREE.Vector4(0, 0, 0, 0) },            // brake light glow: pos + intensity
  uShC: { value: new THREE.Vector3() }, uShR: { value: 52 }, uCam: { value: new THREE.Vector3() }, uRefl: { value: 1 },
  // tunnel: mouth xz + axis, (floor height, length, on, camera inside), lamp light, haze colour, haze length
  uTF: { value: new THREE.Vector4(1e6, 1e6, 0, 1) }, uTL: { value: new THREE.Vector4(0, 7200, 0, 0) }, uTC: { value: new THREE.Vector3() }, uTZ: { value: new THREE.Vector3() }, uTH: { value: 760 }, uTP: { value: [] }, uTQ: { value: new THREE.Vector2() },
};
const GLSL_COMMON = /* glsl */`
uniform float uTime,uWet,uNight,uHI,uShR,uRefl;uniform vec3 uSunDir,uSunCol,uAmbU,uAmbD,uHP,uHF,uHR,uShC,uCam;uniform vec4 uSel,uFog,uBr;uniform sampler2D uLA,uLB,uSky;
varying vec3 vWP;
vec2 lmUV(vec3 p){return vec2(p.x+2048.,2048.-p.z)/4096.;}
vec2 skyUV(vec3 d){float el=asin(clamp(d.y,-1.,1.))/1.5707963;return vec2(atan(d.z,d.x)/6.2831853,pow(clamp((el+.055)/1.08,0.,1.),.7407407));}
vec3 skyDec(vec3 e){e=min(e,vec3(.985));vec3 q=e*e;return q/(1.-q);}
vec3 skyLod(vec3 d,float l){vec2 u=skyUV(d);u.x=fract(u.x);return skyDec(textureLod(uSky,u,l).rgb)*uFog.z;}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y);}
vec4 bakedLight(vec3 p){vec2 u=lmUV(p);vec3 a=texture2D(uLA,u).rgb,b=texture2D(uLB,u).rgb;
 float far=smoothstep(uShR*.72,uShR*.98,length(p.xz-uShC.xz));float s=dot(a.xy,uSel.xy)+uSel.w,t=dot(b.xy,uSel.xy)+uSel.w;
 s*=1.-.62*uSel.x*(1.-uNight)*smoothstep(.50,.72,vnoise(p.xz*.0052+uTime*vec2(.011,.006))*.75+vnoise(p.xz*.021+uTime*vec2(.03,.012))*.25);
 return vec4(s*mix(1.,t,far),a.z,b.z*uSel.z,mix(1.,t,.0));}
vec3 headlight(vec3 p,vec3 n){if(uHI<=0.)return vec3(0);vec3 d=p-uHP;float f=dot(d,uHF);if(f<.2)return vec3(0);float x=dot(d,uHR)/f,y=d.y/f-uHF.y/max(length(uHF.xz),.1);
 float l=length(d);float cut=smoothstep(.035,-.03,y-max(0.,-x)*.10);float pat=exp(-x*x*5.5)*(cut*exp(-y*y*26.)*1.2+.05*exp(-y*y*9.));pat+=.55*exp(-(x*x*30.+(y+.045)*(y+.045)*700.))*cut;
 float at=1./(1.+l*l*.0011+l*.012);float nl=max(dot(n,-d/l),0.)*.92+.08;return vec3(1.,.95,.86)*uHI*pat*at*nl*smoothstep(.2,2.2,f)*smoothstep(230.,120.,l);}
uniform vec4 uTF,uTL;uniform vec3 uTC,uTZ;uniform float uTH;
vec3 tnL(vec3 p){vec2 q=p.xz-uTF.xy;return vec3(q.x*uTF.w-q.y*uTF.z,p.y-uTL.x,dot(q,uTF.zw));}
float tnIn(vec3 l){return uTL.z*step(abs(l.x),9.4)*step(-2.,l.y)*step(l.y,7.4)*smoothstep(-1.,18.,l.z);}
vec3 tnLit(vec3 l,vec3 n){float up=n.y*.5+.5;return uTC*(.13+.52*up)*(.84+.16*cos(l.z*.7853982))+uAmbU*.8*exp(-max(l.z,0.)*.08);}
vec3 tnEnv(vec3 l,vec3 r,float ro){vec3 d=vec3(r.x*uTF.w-r.z*uTF.z,r.y,dot(r.xz,uTF.zw));if(abs(d.x)<1e-3)d.x=1e-3;if(abs(d.y)<1e-3)d.y=1e-3;float tx=(8.6*sign(d.x)-l.x)/d.x,ty=(d.y>0.?6.6-l.y:-l.y-.02)/d.y,t=max(min(tx,ty),0.);vec3 h=l+d*t;
 float b=.10+ro*2.2+t*.012;float lx=smoothstep(.2+b,.2-b,abs(abs(h.x)-3.4)),z=abs(fract(h.z/8.+.5)-.5)*8.,lz=mix(smoothstep(1.3+b,1.3-b,z),.33,clamp(b*.35,0.,1.));
 vec3 c=ty<tx?(d.y>0.?uTC*(.10+8.5*lx*lz/(1.+b*1.6)):uTC*.07):uTC*(h.y>3.1?.10:.27);return mix(uAmbU*.42,c,smoothstep(-2.-b*9.,3.+b*9.,h.z));}
uniform vec4 uSt;vec3 stLight(vec3 p){vec3 d=uSt.xyz-p;return uSt.w*vec3(1.,.93,.82)*smoothstep(21.,4.,length(d.xz))*smoothstep(-.3,1.2,d.y);}
 vec3 brakeGlow(vec3 p){vec3 d=p-uBr.xyz;return vec3(1.,.035,.02)*uBr.w/(1.+dot(d,d)*1.6);}
vec3 fogged(vec3 c,vec3 p){vec3 v=p-uCam;float l=length(v);vec3 d=v/max(l,1e-3);float a=uFog.y;float hy=max(uCam.y,0.);float k=abs(d.y)>1e-4?(1.-exp(-a*l*d.y))/(a*l*d.y):1.;float f=1.-exp(-uFog.x*l*exp(-a*hy)*clamp(k,0.,4.));
 float mu=max(dot(d,uSunDir),0.);vec3 h=skyLod(normalize(vec3(d.x,.045+max(d.y,0.)*.6,d.z)),4.6);h+=uSunCol*uFog.w*(pow(mu,12.)*.10+pow(mu,3.)*.025);c=mix(c,h,clamp(f,0.,1.)*(1.-uTL.w*tnIn(tnL(p))));return uTL.w>0.?mix(c,uTZ,(1.-exp(-l/uTH))*tnIn(tnL(p))):c;}
`;
const LIGHTS_BEGIN = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color*=gBL.x;');
// roadside trees sliding through the paint: intersect the reflected ray with virtual walls beside the car
const ENV_PARS = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(/return envMapColor\.rgb \* envMapIntensity;\s*#else/, () => `
 vec3 ec=envMapColor.rgb*envMapIntensity;
 #ifdef CAR_REFL
 if(uRefl>0.&&roughness<.45){vec3 r=reflectVec;float hl=length(r.xz)+1e-3;vec3 h=vWP+r*(11./hl);float t=vnoise(h.xz*.42)*.6+vnoise(h.xz*1.7)*.4;float top=vWP.y-1.+2.2+t*t*17.;float m=smoothstep(top+1.4,top-1.4,h.y)*smoothstep(.0,.12,hl);vec3 tc=(uAmbU*.10+uSunCol*.05*gBL.x*(.4+t))*vec3(.62,.82,.42)*envMapIntensity;tc*=.55+.9*vnoise(vec2(h.x*3.1+h.z*2.3,h.y*2.2));ec=mix(ec,tc,m*uRefl*(1.-roughness*1.6));}
 #endif
 if(gTn>0.)ec=mix(ec,tnEnv(gTl,reflectVec,roughness)*envMapIntensity,gTn);
 return ec;

		#else`);
const chunkOK = LIGHTS_BEGIN.includes('gBL.x') && ENV_PARS.includes('CAR_REFL');
if (!chunkOK) console.warn('three.js shader chunks changed');

// opt: vert (GLSL before project), color (GLSL after map), normal, rough, emissive, lambert (own ambient), car, defs
function patch(mat, opt = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, opt.uniforms || {});
    const lam = opt.lambert;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;uniform vec3 uCam;uniform float uTime;\n${opt.vpars || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${opt.vnormal || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${opt.vert || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n q=instanceMatrix*q;\n#endif\n vWP=(modelMatrix*q).xyz;}\n${opt.vend || ''}`);
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\n${opt.car ? '#define CAR_REFL\n' : ''}vec4 gBL;float gTn;vec3 gTl;\n${GLSL_COMMON}\n${opt.pars || ''}`)
      .replace('#include <envmap_physical_pars_fragment>', ENV_PARS)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n gBL=bakedLight(vWP);gTl=tnL(vWP);gTn=tnIn(gTl);gBL.xz*=1.-gTn;\n${opt.pre || ''}`)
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
 reflectedLight.directDiffuse+=diffuseColor.rgb*(tnLit(gTl,gWN)*gTn*${opt.nohl ? '.42' : '1.'}+${opt.nohl ? 'vec3(0)' : opt.car ? 'headlight(vWP,gWN)*smoothstep(1.4,3.,dot(vWP-uHP,uHF))' : 'headlight(vWP,gWN)'}+brakeGlow(vWP)*${opt.car ? '.3' : '1.'}+(vec3(1.,.72,.42)*gBL.z*2.1+stLight(vWP)*${opt.car ? '.62' : '.40'})*${opt.lamp || '1.'});`)
      .replace('#include <fog_fragment>', '')
      .replace('#include <opaque_fragment>', `${opt.post || ''}\n#include <opaque_fragment>\n gl_FragColor.rgb=fogged(gl_FragColor.rgb,vWP);`);
    sh.fragmentShader = f; mat.userData.sh = sh;
  };
  mat.customProgramCacheKey = () => opt.key || JSON.stringify([opt.color, opt.vert, opt.normal, opt.rough, opt.emissive, opt.car, opt.lambert, opt.post, opt.pre, opt.vend]);
  return mat;
}
