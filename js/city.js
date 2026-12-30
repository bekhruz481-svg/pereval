// Endless straight city expressway on a viaduct. The road is a straight table three patterns long; the car is kept in the
// middle one and moved back by one pattern (5120 m) when it leaves it, and everything standing beside the road is wrapped
// round the camera in the vertex shader, so the city never ends and never has to be rebuilt.
// X: metres to the left of our carriageway's middle, S: metres along the road, y = 0 on the deck, the streets lie 9 m lower.
const CTY = { on: 0, P: 5120, S0: 7680, WL: 8.5, WR: 11.2, D: 8.9, LOW: -9, LANES: [-5.4, -1.8, 1.8, 5.4], OPP: [12.4, 16, 19.6, 23.2], V: [24, 27, 30.5, 34], km: 0 };
{ const a = Math.atan2(.76, -.65) - .13; CTY.tx = Math.sin(a); CTY.tz = Math.cos(a); } // almost straight into the evening sun
const cityXZ = (X, S) => [CTY.tz * X + CTY.tx * (S - CTY.S0), -CTY.tx * X + CTY.tz * (S - CTY.S0)];
const cityLoc = (x, z) => { const s = x * CTY.tx + z * CTY.tz + CTY.S0, u = clamp(s / 4, 0, W.n - 1.001), i = Math.floor(u); return { i, f: u - i, off: x * CTY.tz - z * CTY.tx, s: clamp(s, 0, W.len - .01) }; };
const cityGround = () => { GR.h = 0; GR.grip = 1; GR.kind = 0; return GR; };
function cityWalls(r, hitAt) {
  const v = r.v; r.corners(_c); for (let k = 0; k < 8; k += 2) { const off = _c[k] * CTY.tz - _c[k + 1] * CTY.tx, sd = off > 0 ? 1 : -1, d = Math.abs(off) - (sd > 0 ? CTY.WL : CTY.WR); if (d <= 0) continue; const q = hitAt(_c[k], _c[k + 1], -sd * CTY.tz, sd * CTY.tx, d, .2, .14); r.corners(_c); if (q > 0) { r.scrape = Math.max(r.scrape || 0, Math.min(1, Math.abs(v.vx) / 20)); const al = Math.atan2(Math.sin(Math.atan2(CTY.tx, CTY.tz) - v.yaw), Math.cos(Math.atan2(CTY.tx, CTY.tz) - v.yaw)); if (Math.abs(al) < .5) v.r += al * .22; } }
}

// ---------------------------------------------------------------- what stands where (one pattern)
// stretches of the road: from, to, right edge, left edge (0 rail, 1 noise wall, 2 glass), 3: under an upper deck
const CSEC = [[0, 640, 0, 0], [640, 1216, 0, 1], [1216, 1536, 3, 3], [1536, 2112, 1, 0], [2112, 2688, 0, 0], [2688, 3264, 2, 2], [3264, 3840, 0, 1], [3840, 4096, 3, 3], [4096, 4672, 1, 1], [4672, 5120, 0, 0]];
const cityRoof = () => CTY.on && P && P.loc && citySec(P.loc.s)[2] === 3; // under the upper deck
const citySec = S => { S = ((S % CTY.P) + CTY.P) % CTY.P; return CSEC.find(c => S < c[1]) || CSEC[0]; };
CTY.over = [{ S: 420, foot: 0 }, { S: 1820, foot: 1 }, { S: 2976, foot: 0 }, { S: 4330, foot: 1 }, { S: 4880, foot: 0 }];
CTY.river = [2140, 2660]; CTY.arch = 2400;
// bus lane or a hatched wedge on the wide right shoulder
const HATCH = [[540, 720], [1440, 1600], [2690, 2850], [3700, 3860], [4600, 4790]];
const inRiver = (S, m = 0) => S > CTY.river[0] - m && S < CTY.river[1] + m;
function cityPlan() {
  let s = 90317; const R = () => (s = s * 16807 % 2147483647) / 2147483647, B = [], L = CTY.LOW, P = CTY.P;
  // st: 0 glass offices, 1..3 flats and older offices, 4 round tower, 5 plain, 6 light lines on the edges, 7 twisted, 8 sail, 9 floodlit stone, 10 copper
  const add = (x, S, w, d, h, st, y0 = L, o = {}) => B.push({ x, S, w, d, h, st, y0, g: o.g || 0, q: o.q === undefined ? R() : o.q });
  const keep = [[300, 125, 60], [900, -28, 75], [1800, -250, 40], [3480, -150, 170], [4500, 165, 75], [2790, -170, 60], [1010, 170, 90]]; // S, X, radius
  const skip = (S, x, r) => inRiver(S, r + 8) || CTY.over.some(o => !o.foot && Math.abs(S - o.S) < 16 + r) || keep.some(k => Math.hypot(S - k[0], x - k[1]) < k[2] + r);
  for (const sd of [1, -1]) {
    const e = sd > 0 ? 46 : 27;
    for (let k = 0; k < 160; k++) { const S = k * 32 + 16, w = 16 + R() * 12, d = 23 + R() * 7, h = L + 13 + Math.pow(R(), 1.5) * 34, x = sd * (e + w / 2 + R() * 4); if (R() < .10 || skip(S, x, 14)) continue; add(x, S, w, d, h, h > 24 ? (R() < .55 ? 0 : 3) : 1 + Math.floor(R() * 3)); if (R() < .25 && h < 26) add(x + sd * 1.5, S, w * .55, d * .55, h + 4 + R() * 4, 3); }
    for (let k = 0; k < 80; k++) { const S = k * 64 + 32 + (R() - .5) * 18, w = 22 + R() * 16, d = 26 + R() * 18, h = 30 + Math.pow(R(), 1.7) * 120, x = sd * (e + 46 + R() * 28); if (skip(S, x, 18)) continue; const cyl = R() < .10, st = h > 62 && R() < .42 ? 6 : R() < .7 ? 0 : 3; add(x, S, cyl ? 27 : w, cyl ? 27 : d, h, st === 6 && cyl ? 0 : st, L, { g: cyl ? 1 : 0 }); if (!cyl && h > 60 && st !== 6) { add(x, S, w * .66, d * .66, h * 1.16, st); if (h > 95) add(x, S, 1.4, 1.4, h * 1.42, 5); } }
    for (let k = 0; k < 64; k++) { const S = k * 80 + 40 + (R() - .5) * 40, h = 50 + Math.pow(R(), 1.6) * 170, x = sd * (165 + R() * 190); if (skip(S, x, 20)) continue; add(x, S, 26 + R() * 26, 26 + R() * 24, h, h > 110 && R() < .45 ? 6 : R() < .8 ? 0 : 1); }
  }
  // the business district: a twisted tower, a copper one in steps, two sails, a pair joined by light lines
  const C = (x, S, w, d, h, st, g = 0, q) => add(x, S, w, d, h, st, L, { g, q });
  C(-104, 3392, 34, 34, 238, 7, 2, .31); C(-150, 3470, 44, 40, 180, 10, 0, .2); C(-150, 3470, 34, 31, 262, 10, 0, .2); C(-150, 3470, 23, 21, 318, 10, 0, .2);
  C(-118, 3560, 52, 52, 292, 8, 3, .42); C(-178, 3574, 44, 44, 214, 8, 3, .47); C(-212, 3420, 38, 38, 250, 6, 0, .08); C(-222, 3506, 34, 34, 206, 6, 0, .52); C(-112, 3632, 30, 44, 128, 0, 0, .7); C(-88, 3476, 26, 40, 58, 0, 0, .72); C(-250, 3580, 36, 36, 168, 6, 0, .78); C(-92, 3326, 28, 30, 96, 6, 0, .15);
  // twins with a bridge between them, on the other side
  C(150, 980, 34, 34, 196, 6, 0, .22); C(196, 1040, 34, 34, 172, 6, 0, .64); C(112, 1034, 26, 34, 88, 0, 0, .3); C(232, 968, 34, 30, 226, 0, 0, .9); C(232, 968, 1.4, 1.4, 276, 5);
  // stepped stone tower with a spire
  for (const [x, S] of [[165, 4500], [-170, 2790]]) { for (const [w, d, h] of [[74, 60, 38], [44, 74, 38], [34, 34, 92], [26, 26, 112], [17, 17, 128], [9, 9, 142]]) add(x, S, w, d, h, 9, L, { q: .5 }); for (const a of [-1, 1]) for (const b of [-1, 1]) add(x + a * 27, S + b * 21, 15, 15, 58, 9, L, { q: .5 }); add(x, S, 1.6, 1.6, 178, 5, 142); }
  // a tower of four cylinders and a television tower
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(125 + a * 12.5, 300 + b * 12.5, 23, 23, 92, 4, 2, { g: 1 }); add(125, 300, 13, 13, 100, 5); add(125, 358, 46, 34, 6, 0);
  add(-250, 1800, 13, 13, 212, 5, L, { g: 1 }); add(-250, 1800, 36, 36, 208, 4, 188, { g: 1 }); add(-250, 1800, 26, 26, 214, 5, 208, { g: 1 }); add(-250, 1800, 5, 5, 290, 5, L, { g: 1 }); return B;
}

// sunlight between the houses and the lamp pools, painted once: the same two pictures the mountain road uses
function cityLight(B) {
  const w = 256, h = 4096, P = CTY.P, kx = w / 256, ks = h / P, mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: false })]; }, [ca, a] = mk(), [cb, b] = mk();
  const cast = (g, sun, list) => { const sx = (sun[0] * CTY.tz - sun[2] * CTY.tx) / sun[1], sz = (sun[0] * CTY.tx + sun[2] * CTY.tz) / sun[1]; for (const q of list) { const hh = q.h, dx = -sx * hh, dz = -sz * hh, X0 = q.x - q.w / 2, X1 = q.x + q.w / 2, Z0 = q.S - q.d / 2, Z1 = q.S + q.d / 2, y0 = Math.max(0, q.y0 || 0), ax = -sx * y0, az = -sz * y0; const c = [[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1]], pts = [...c.map(p => [p[0] + ax, p[1] + az]), ...c.map(p => [p[0] + dx, p[1] + dz])]; const H = hull(pts); for (const o of [-P, 0, P]) { g.beginPath(); H.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((p[0] + 128) * kx, (p[1] + o) * ks)); g.closePath(); g.fill(); } } };
  const hull = p => { p = p.slice().sort((u, v) => u[0] - v[0] || u[1] - v[1]); const cr = (o, u, v) => (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]), f = q => { const r = []; for (const x of q) { while (r.length > 1 && cr(r[r.length - 2], r[r.length - 1], x) <= 0) r.pop(); r.push(x); } r.pop(); return r; }; return [...f(p), ...f(p.reverse())]; };
  const L = B.filter(q => q.h - Math.max(0, q.y0) > 3 && q.w > 3), br = CTY.over.map(o => ({ x: 9, S: o.S, w: 150, d: o.foot ? 4.4 : 14, h: o.foot ? 8.6 : 8.2, y0: 6.4 })), rf = CSEC.filter(c => c[2] === 3);
  for (const c of rf) br.push({ x: 8.9, S: (c[0] + c[1]) / 2, w: 44, d: c[1] - c[0], h: 9.4, y0: 7.4 });
  a.fillStyle = '#fff'; a.fillRect(0, 0, w, h); a.globalCompositeOperation = 'multiply'; a.fillStyle = '#0ff'; cast(a, MOODS.day.sun, L); cast(a, MOODS.day.sun, br); a.fillStyle = '#f0f'; cast(a, MOODS.set.sun, L); cast(a, MOODS.set.sun, br); a.globalCompositeOperation = 'source-over'; { const [c2, g2] = mk(); g2.filter = 'blur(1.2px)'; g2.drawImage(ca, 0, 0); a.drawImage(c2, 0, 0); } a.globalCompositeOperation = 'multiply';
  // less sky under the bridges and the upper deck
  const shade = (s0, s1, m, v) => { const g = a.createLinearGradient(0, (s0 - m) * ks, 0, (s1 + m) * ks), e = m * 2 / (s1 - s0 + 2 * m); g.addColorStop(0, 'rgb(255,255,255)'); g.addColorStop(e, `rgb(255,255,${v})`); g.addColorStop(1 - e, `rgb(255,255,${v})`); g.addColorStop(1, 'rgb(255,255,255)'); a.fillStyle = g; a.fillRect((128 - 13) * kx, (s0 - m) * ks, 44 * kx, (s1 - s0 + 2 * m) * ks); };
  for (const o of CTY.over) o.foot ? shade(o.S - 1.8, o.S + 1.8, 2, 190) : shade(o.S - 6.8, o.S + 6.8, 5, 80); for (const c of rf) shade(c[0], c[1], 9, 74);
  b.fillStyle = '#ff0000'; b.fillRect(0, 0, w, h); b.globalCompositeOperation = 'lighter'; b.fillStyle = 'rgb(0,255,0)'; b.fillRect(0, 0, w, h);
  const pool = (x, S, r, v) => { b.save(); b.translate((x + 128) * kx, S * ks); b.scale(kx, ks); const g = b.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(0,0,255,${v})`); g.addColorStop(.35, `rgba(0,0,255,${v * .62})`); g.addColorStop(.7, `rgba(0,0,255,${v * .18})`); g.addColorStop(1, 'rgba(0,0,255,0)'); b.fillStyle = g; b.fillRect(-r, -r, 2 * r, 2 * r); b.restore(); };
  for (let S = 0; S <= P; S += 40) { if (citySec(S)[2] !== 3) { pool(5.4, S, 23, .84); pool(12.4, S, 23, .84); } if (citySec(S + 20)[2] !== 3) { pool(-8.6, S + 20, 22, .84); pool(26.4, S + 20, 22, .84); } }
  for (const c of rf) for (let S = c[0] + 8; S < c[1]; S += 16) for (const x of [-4.6, 3.8, 14, 22.4]) pool(x, S, 13, .30);
  for (const o of CTY.over) if (!o.foot) for (const x of [-6, 2, 16, 24]) pool(x, o.S, 12, .42);
  return [ca, cb].map(c => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; });
}

// ---------------------------------------------------------------- shaders
const CWRAP = 'uniform vec3 uCL;float cw(float s){return s+5120.*floor((uCL.z-s)/5120.+.5);}';
const BXF = 'float bx(float x,float w){float a=max(fwidth(x),1e-5);float p=floor(x-a*.5)*w+min(fract(x-a*.5),w),q=floor(x+a*.5)*w+min(fract(x+a*.5),w);return clamp((q-p)/a,0.,1.);}';
const HOUSE_VS = GLSL_COMMON + CWRAP + `attribute vec4 iA,iB;varying vec3 vP,vN,vM,vL;varying vec4 vI;varying vec3 vD;void main(){
 float S=cw(iA.y),k=smoothstep(2540.,2250.,abs(S-uCL.z)),v=position.y+.5;vec3 s=vec3(iA.z,iB.x-iB.w,iA.w);float hy=v*s.y;
 #ifdef SAIL
 hy*=mix(1.,.80+.20*(position.x-position.z+1.)*.5,v);
 #endif
 vP=vec3(position.x*s.x,hy+iB.w,position.z*s.z);vN=normalize(normal);vM=vN;vI=vec4(iB.x,iB.yz,iA.z);vD=vec3(iA.zw,iB.w);vec3 q=vP;
 #ifdef TWIST
 {float a=v*2.4,c=cos(a),t=sin(a),m=1.-.18*v;q.xz=mat2(c,-t,t,c)*q.xz*m;vM.xz=mat2(c,-t,t,c)*vM.xz;}
 #endif
 vL=vec3(q.x+iA.x,q.y*k-(1.-k)*12.,q.z+S);vec4 w=modelMatrix*vec4(vL,1.);vWP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const HOUSE_FS = GLSL_COMMON + BXF + `varying vec3 vP,vN,vM,vL;varying vec4 vI;varying vec3 vD;uniform mat3 uCM;
vec3 pal(float q){return q<.18?vec3(.60,.52,.40):q<.36?vec3(.46,.44,.41):q<.52?vec3(.40,.21,.14):q<.68?vec3(.68,.65,.58):q<.84?vec3(.34,.36,.38):vec3(.55,.43,.30);}
vec3 led(float q){float h=fract(q*37.7);return h<.52?vec3(.42,.72,1.15):h<.74?vec3(.95,.98,1.05):h<.86?vec3(1.15,.32,.72):h<.95?vec3(1.2,.62,.22):vec3(1.2,.16,.12);}
void main(){
 float H=vI.x,q=vI.y,st=vI.z,R=vI.w*.5,ax=step(.5,abs(vN.x)),y=vP.y,yb=y-vD.z;vec3 n=normalize(uCM*normalize(vM)),V=normalize(uCam-vWP);bool cyl=st>3.5&&st<4.5;
 bool rnd=cyl||abs(abs(vN.x)-.5)<.49&&abs(vN.x)<.999&&abs(vN.z)<.999;float u=rnd?atan(vN.x,vN.z)*R:mix(vP.x,vP.z,ax),hw=(ax>.5?vD.y:vD.x)*.5;float uf=u;u+=q*7.;
 float nt=smoothstep(.05,.45,uNight);vec3 alb=pal(fract(q*7.31)),em=vec3(0.);float win=0.,gl=0.;bool plain=st>4.5&&st<5.5;
 if(vN.y>.5||plain){alb=vec3(.10);if(plain)alb=vec3(.42,.41,.39);}
 else{
  bool off=st<.5||st>2.5&&st<4.5||st>5.5&&st<8.5||st>9.5;
  float W=st<.5?1.6:st<1.5?3.2:st<2.5?2.6:st<3.5?3.6:st<4.5?2.2:st>8.5&&st<9.5?2.4:1.5,F=off?3.7:3.1;vec2 g=vec2(u/W,yb/F);vec2 id=floor(g);float lod=smoothstep(.35,1.1,max(fwidth(g.x),fwidth(g.y)));
  if(st<.5||st>5.5&&st<8.5){win=bx(g.x+.03,.94)*(1.-.75*(1.-bx(g.y+.10,.80)));alb=mix(vec3(.13,.16,.19),vec3(.21,.20,.18),step(.6,q));gl=1.;}
  else if(st<1.5){win=bx(g.x-.24,.52)*bx(g.y-.28,.52);float bal=step(.55,hash12(vec2(id.x,floor(q*99.))))*bx(g.y+.02,.30);alb=mix(alb,alb*.72,bal);gl=.75;}
  else if(st<2.5){win=bx(g.x-.30,.42)*bx(g.y-.20,.64);alb*=1.-.35*(1.-bx(g.y+.04,.93));gl=.7;}
  else if(st<3.5){win=bx(g.x+.04,.93)*bx(g.y-.30,.55);gl=.85;}
  else if(st<4.5){win=bx(g.x+.05,.90)*bx(g.y-.34,.46);alb=vec3(.56,.57,.58);gl=.9;}
  else if(st<9.5){win=bx(g.x-.32,.36)*bx(g.y-.22,.56);alb=vec3(.62,.54,.41)*(.86+.14*bx(g.x+.1,.8));gl=.6;}
  else{win=bx(g.x+.03,.94)*(1.-.7*(1.-bx(g.y+.10,.80)));alb=vec3(.34,.17,.075);gl=1.;}
  float top=smoothstep(H-1.3,H-1.1,y);win*=1.-top;alb*=mix(1.,.8,top);
  // offices: whole runs of windows on one floor share a light, brightest under the ceiling; flats: single warm rooms
  float run=off?2.+floor(fract(q*17.)*4.):1.,rx=floor(id.x/run),r=hash12(vec2(rx,id.y)+floor(q*511.)),fl=hash12(vec2(id.y,floor(q*77.)+3.));
  float on=step(off?(fl>.80?.30:fl<.34?.94:.68):.77,r);float b=fract(r*31.);b=.22+.78*b*b;float cy=fract(g.y);float ceil_=off?mix(.30,1.25,smoothstep(.30,.86,cy)):mix(.75,1.,cy);
  on=mix(on*b*ceil_,off?.17:.10,lod);float h2=fract(r*13.7);vec3 lc=off?(h2<.60?vec3(1.,.90,.74):h2<.90?vec3(.76,.89,1.):vec3(1.,.70,.40)):(h2<.62?vec3(1.,.72,.42):h2<.92?vec3(1.,.88,.70):vec3(.48,.62,1.));lc=mix(lc,off?vec3(.93,.90,.84):vec3(1.,.78,.52),lod);
  em=lc*on*win*nt*(off?.85:.62)*(.82+.18*step(.5,fract(g.x*2.)));
  // light lines: edges, crown and crosses
  if(st>5.5&&st<6.5){float a=max(fwidth(uf),fwidth(y)),w=.10+a*.55,e=hw-abs(uf),l=max(smoothstep(w+a,w,e),smoothstep(w+a,w,abs(H-.5-y)));float m=fract(q*91.);if(m>.35){float cu=uf/(2.*hw),cv=yb/(2.*hw)*(m>.7?.8:.5),f=fract(cv)-.5,d=min(abs(cu-f),abs(cu+f))*2.*hw*.72;l=max(l,smoothstep(w+a,w,d)*step(yb,H-vD.z-1.));l=max(l,smoothstep(w+a,w,abs(fract(cv+.5)-.5)*2.*hw/(m>.7?.8:.5)));}
   vec3 k=led(q);em=em*(1.-l*.8)+k*l*nt*1.9;alb=mix(alb,vec3(.5),l*.7);win*=1.-l;}
  else if(off&&H>50.&&fract(q*53.)>.55){float cr=step(H-2.6,y)*step(y,H-.6);em+=led(q)*cr*nt*1.3*(.55+.45*bx(uf/1.2,.8));}
  if(st>8.5&&st<9.5)em+=alb*vec3(1.,.70,.40)*nt*(.42+.40*exp(-yb*.02)+.30*smoothstep(H-26.,H,y))*(1.-win);
  if(st>9.5)em+=alb*vec3(1.,.62,.34)*nt*(.20+.55*smoothstep(H-40.,H,y))*(1.-win*.6);
  if(st>6.5&&st<7.5)em+=led(.018)*nt*.22*bx(g.y+.1,.14);
  // shops along the street below
  if(yb<4.6&&H>0.){float sh=bx(u/6.5,.86),a=hash12(vec2(floor(u/6.5),floor(q*333.)));win=sh*step(.5,yb)*step(yb,3.5);vec3 sc=a<.25?vec3(1.,.25,.12):a<.5?vec3(.15,.55,1.):a<.75?vec3(1.,.80,.35):vec3(.25,.95,.55);float sg=step(3.7,yb)*step(yb,4.35)*sh*step(.35,fract(a*9.));em=(vec3(1.,.78,.50)*win*(.25+.4*a)+sc*sg*1.3)*nt;alb=mix(alb*.8,sc*.45,sg);}
 }
 // street shade: only the upper floors catch the evening sun
 float s=mix(1.,smoothstep(0.,18.,y+6.*sin(vL.z*.05)),uSel.y)*(1.-uSel.w);float nd=max(dot(n,uSunDir),0.),lo=.55+.45*smoothstep(0.,16.,yb);
 vec3 c=alb*(1.-win*gl)*(uSunCol*.318*nd*s+mix(uAmbD,uAmbU,.5)*lo+headlight(vWP,n)+vec3(1.,.84,.64)*uSel.z*.17*exp(-yb*.07));
 if(gl>0.&&win>.01){vec3 j=n;float cellj=hash12(floor(vec2(u/1.6,y/3.6))+q*31.);j=normalize(n+vec3(cellj-.5,(fract(cellj*7.)-.5)*.6,0.)*.03);vec3 r=reflect(-V,j);r.y=max(r.y,.015);float f=.16+.70*pow(1.-max(dot(n,V),0.),3.);vec3 e=skyLod(r,3.4);float opp=smoothstep(.34,.10,r.y);e=mix(e,(uAmbU*.32+uSunCol*.03)*vec3(.6,.58,.55),opp*.8);if(st>9.5)e*=vec3(1.2,.62,.34);c+=win*gl*(e*f+vec3(.010,.012,.014)*uAmbU);}
 c+=em;c+=uSel.z*vec3(1.6,.05,.02)*step(H-.7,y)*step(90.,H)*(plain?1.:0.);gl_FragColor=vec4(fogged(c,vWP),1.);}`;
const CROAD = {
  pars: `uniform sampler2D uAsph;uniform float uSpd;varying vec3 vCL;vec3 rT;float rW;float rP;float rM;\n${BXF}float ln(float x,float c,float w){float a=fwidth(x)*.75+.004;return smoothstep(w+a,w-a,abs(x-c));}
float zone(float S,float a,float b){return step(a,S)*step(S,b);}`,
  color: `float X=vCL.x,S=mod(vCL.z,5120.);vec2 P=vec2(X,S);rT=texture2D(uAsph,P*.20).rgb;float ds=length(vWP-uCam);if(uSpd>.02){vec3 rs=textureLod(uAsph,vec2(X*.27,S*.0125),.5).rgb;rT=mix(rT,vec3(clamp((rs.r-.5)*1.25+.5,0.,1.),.5,.5),uSpd*.80*smoothstep(48.,5.,ds));}vec3 rB=texLo(uAsph,P.yx*.05+.37,length(fwidth(P))*.026).rgb;float big=vnoise(P*vec2(.35,.05)),mid=vnoise(P*vec2(1.4,.35)+9.);
 float op=step(8.9,X),L=mix(X,17.8-X,op),aL=abs(L);float a=mix(mix(rT.r,rB.r,.35),.44,.38);vec3 col=vec3(a*a)*vec3(.54,.56,.59)*(.80+big*.42);
 float lc=abs(fract((L+7.2)/3.6)-.5)*3.6,wt=exp(-pow((lc-.80)*2.8,2.))*step(aL,7.2);col*=1.-.22*wt*(.5+mid*.7);col*=1.-.18*exp(-lc*lc*7.)*step(aL,7.2)*mid;
 float lane=floor((L+7.2)/3.6);float pt=step(.86,hash12(vec2(floor(S/40.),lane+op*9.)));{vec2 q=vec2(lc,abs(fract(S/40.)-.5)*40.);float pl=6.+10.*hash12(vec2(floor(S/40.),2.));float ins=pt*step(q.x,1.7)*smoothstep(pl+.1,pl-.1,q.y)*step(aL,7.2);col*=1.-.28*ins;col=mix(col,vec3(.010),pt*step(q.x,1.7)*smoothstep(.12,.03,abs(q.y-pl))*.7*step(aL,7.2));}
 // joints between the spans
 {float j=abs(fract(S/40.+.5)-.5)*40.,ja=fwidth(S)*.7;col=mix(col,vec3(.16,.165,.17),smoothstep(.15+ja,.15-ja,j)*.5);col=mix(col,vec3(.008),smoothstep(.05+ja,.05-ja,j)*.9);}
 float wear=smoothstep(.06,.50,rT.r*.8+mid*.5+.20);float dl=abs(fract((L+7.2)/3.6+.5)-.5)*3.6;float da=fwidth(X)*.75+.004;float m=smoothstep(.085+da,.085-da,dl)*step(aL,5.4)*bx(S/16.,.375)+ln(L,7.35,.11);
 // right shoulder: bus lane with a broken line, or a hatched wedge
 float hz=0.;{${HATCH.map(([a, b]) => `hz+=zone(S,${a}.,${b}.);`).join('')}}hz*=1.-op;float ed=ln(L,-7.35,.11);m+=ed*mix(mix(1.,bx(S/8.,.5),1.-op),1.,hz);
 if(hz>0.){float w0=0.;${HATCH.map(([a, b]) => `if(S>${a}.&&S<${b}.)w0=min(smoothstep(${a}.,${a + 45}.,S),smoothstep(${b}.,${b - 45}.,S));`).join('')}float e0=-7.35-3.4*w0;float in_=step(L,-7.35)*step(e0,L);m+=in_*bx((S-(L+7.35)*1.5)/4.2,.42)+ln(L,e0,.09);}
 float mk=clamp(m*wear,0.,1.);col=mix(col,vec3(.72,.72,.70)*(.82+.26*mid),mk*.95);
 float sh=smoothstep(8.0,8.4,L)+smoothstep(-10.5,-11.0,L);col=mix(col,col*.80+vec3(.008),min(sh,1.));
 rP=uWet*smoothstep(.40,.72,vnoise(P*vec2(.30,.10)+3.)*.55+vnoise(P*vec2(.9,.6))*.18+wt*.30);rW=uWet;rM=wt*.6+mk*.5;
 col*=1.-rW*.52;diffuseColor.rgb=col;`,
  rough: 'roughnessFactor=mix(.86-rT.r*.24-rM*.12,.40-rT.r*.1,rW);roughnessFactor=mix(roughnessFactor,.045,rP);',
  normal: `{vec3 up=normalize(vNormal);vec2 n=(rT.gb*2.-1.)*(1.-rP)*(1.-rW*.5)*.55*(1./(1.+length(vWP-uCam)*.05));if(rP>0.){float t=uTime;n+=rP*uWet*(vec2(vnoise(vWP.xz*9.+t*3.),vnoise(vWP.xz*9.-t*3.+5.))-.5)*.05;}vec3 tx=normalize((viewMatrix*vec4(uCT.y,0.,-uCT.x,0.)).xyz),ty=cross(up,tx);normal=normalize(up+tx*n.x+ty*n.y);}`,
  // lamps on dry asphalt: long soft streaks that travel towards the car
  emissive: `if(uSel.z>.1&&uWet<.5){totalEmissiveRadiance+=ctySheen(vWP,.24+.14*rT.r)*uSel.z*.9*(1.-.35*rT.r);}`,
};
// the streets below, the river and its banks
const CLOW = {
  pars: `varying vec3 vCL;float rv;\n${BXF}float ln(float x,float c,float w){float a=fwidth(x)*.75+.004;return smoothstep(w+a,w-a,abs(x-c));}`,
  color: `float X=vCL.x,S=mod(vCL.z,5120.);vec2 P=vec2(X,S);rv=step(${CTY.river[0]}.,S)*step(S,${CTY.river[1]}.);float n1=vnoise(P*vec2(.09,.07)),n2=vnoise(P*vec2(.9,.8)+4.);
 vec3 gr=mix(vec3(.030,.052,.016),vec3(.070,.090,.030),n1*.6+n2*.4),st=vec3(.040,.042,.046)*(.8+.5*n2),pv=vec3(.17,.165,.155)*(.8+.4*n2);
 float gx=X>8.9?X-37.:-19.5-X;float ag=abs(gx);vec3 col=mix(st,pv,smoothstep(5.4,5.6,ag));col=mix(col,vec3(.5),ln(gx,0.,.07)*bx(S/9.,.35));col=mix(col,mix(pv*.8,gr,smoothstep(.40,.55,n1)),smoothstep(8.4,8.6,ag));
 float cs=abs(fract(S/160.+.31)-.5)*160.;col=mix(col,st,smoothstep(7.2,7.,cs)*step(8.,ag));float bk=smoothstep(26.,24.,min(abs(S-${CTY.river[0]}.),abs(S-${CTY.river[1]}.)));col=mix(col,vec3(.25,.24,.22)*(.8+.3*n2),bk*(1.-rv)*.8);col=mix(col,vec3(.004,.007,.010),rv);diffuseColor.rgb=col;`,
  emissive: `{float nt=smoothstep(.05,.45,uNight),l0=1.;vec3 lamp=vec3(1.,.70,.38);float a=abs(X)>0.?(X>8.9?X-37.:-19.5-X):0.;
  if(rv<.5){vec2 q=vec2(abs(a)-6.2,(abs(fract(S/32.)-.5))*32.);float g=exp(-dot(q,q)/90.)+.5*exp(-dot(q,q)/14.);vec2 q2=vec2((fract(X/44.)-.5)*44.,(fract(S/52.+.4)-.5)*52.);g+=.5*exp(-dot(q2,q2)/120.);totalEmissiveRadiance+=diffuseColor.rgb*lamp*g*uSel.z*2.6;}
  else{vec3 v=vWP-uCam;float l=length(v);vec3 d=v/l;vec2 wv=(vec2(vnoise(vWP.xz*vec2(.35,.5)+uTime*.35),vnoise(vWP.xz*vec2(.5,.33)-uTime*.3+7.))-.5)+(vec2(vnoise(vWP.xz*1.4+uTime*.9),vnoise(vWP.xz*1.3-uTime*.8+3.))-.5)*.5*smoothstep(160.,30.,l);vec3 r=normalize(vec3(d.x+wv.x*.16,abs(d.y)+.02,d.z+wv.y*.16));float F=.05+.75*pow(1.-abs(d.y),4.);vec3 c=skyLod(r,2.)*mix(vec3(.30,.36,.38),vec3(1.),nt)*F;
   // lights on the far bank: carried back along the line of sight
   vec2 T=uCT.xy;float rs=dot(d.xz,T),Sb=rs>0.?${CTY.river[1] + 6}.:${CTY.river[0] - 6}.,t=(Sb-S)/(abs(rs)<.02?.02*sign(rs+1e-5):rs),Xh=X+(d.x*T.y-d.z*T.x)*t+wv.x*6.;float cx=floor(Xh/9.),h=hash12(vec2(cx,Sb)),fx=abs(fract(Xh/9.)-.5)*2.;vec3 k=h<.55?vec3(1.,.72,.42):h<.8?vec3(.9,.95,1.):h<.9?vec3(.4,.7,1.2):vec3(1.2,.3,.5);c+=k*nt*step(.25,fract(h*7.))*smoothstep(.8,.1,fx)*(.35+.9*vnoise(vec2(S*.9,Xh*.2)+uTime*.5))*exp(-t*.006)*.42*step(0.,t);c+=vec3(1.,.95,.88)*nt*.10*exp(-abs(X-8.9)*.03)*vnoise(P*vec2(.5,.7)+uTime*.4);totalEmissiveRadiance+=c;}}`,
};
// everything built: concrete, steel, panels, lamps. kd says which
const CSTRUCT = {
  vpars: CWRAP + 'attribute float iS,kd;varying vec4 vCB;',
  vert: '{float S=cw(iS),k=smoothstep(2540.,2250.,abs(S-uCL.z));transformed.z+=S;if(transformed.y>6.)transformed.y=6.+(transformed.y-6.)*k;vCB=vec4(transformed,kd);}',
  pars: BXF + 'varying vec4 vCB;uniform vec3 uGlow;float cE;',
  color: `cE=0.;{float S=mod(vCB.z,5120.),k=floor(vCB.w+.5),y=vCB.y;vec3 c=diffuseColor.rgb;
  if(k<.5){float n=vnoise(vec2(S*.8+vCB.x*.7,y*3.))*.5+vnoise(vec2(S*.15,y*9.+3.))*.5,dr=vnoise(vec2(S*2.3+vCB.x*2.1,y*.25+5.));c*=(.62+.5*n)*(.80+.34*dr);c*=1.-.6*bx(S/8.,.006);c*=mix(.55,1.,smoothstep(0.,.35,y+n*.15));}
  else if(k<1.5)c*=.86+.22*vnoise(vec2(S*3.,vCB.x*5.+y*7.));
  else if(k<2.5){vec2 g=vec2(S/2.,(y-.92)/1.84);float sm=max(1.-bx(g.x+.02,.97),1.-bx(g.y+.02,.965)),h=hash12(floor(g)+.5);c*=(.80+.36*h)*(.74+.42*vnoise(vec2(S*.5,y*1.1+3.)));float fw=max(fwidth(S),fwidth(y));vec2 p=fract(vec2(S,y)*14.)-.5;float ho=smoothstep(.34,.26,length(p));c*=1.-mix(.24,ho*.62,smoothstep(.05,.02,fw));c*=1.-.72*sm;c*=mix(.62,1.,smoothstep(.95,2.1,y));}
  else if(k<3.5){cE=1.;}
  else if(k<4.5){cE=2.;c*=.9+.15*vnoise(vec2(S*.6,y*.4));}
  else if(k<5.5){float b=max(smoothstep(.55,.5,abs(y-1.1)),smoothstep(.55,.5,abs(y-5.6)));float ru=smoothstep(.55,.85,vnoise(vec2(vCB.x*2.+S*2.,y*.5)))*.5;c=mix(c,vec3(.34,.035,.02),b);c=mix(c,c*vec3(.55,.40,.30),ru);c*=1.-.5*(1.-bx(y/2.4+.1,.985));}
  diffuseColor.rgb=c;}`,
  emissive: 'if(cE>1.5)totalEmissiveRadiance+=diffuseColor.rgb*smoothstep(.05,.45,uNight)*.85;else if(cE>.5)totalEmissiveRadiance+=diffuseColor.rgb*uGlow;',
};
// collects boxes, beams and tubes into one shape; k is the kind for the shader above
class CBuild {
  constructor() { this.P = []; this.N = []; this.C = []; this.K = []; this.I = []; }
  quad(a, b, c, d, col, k = 0, n) { const o = this.P.length / 3; if (!n) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l); } for (const p of [a, b, c, d]) { this.P.push(...p); this.C.push(...col); this.K.push(k); } for (let i = 0; i < 4; i++) this.N.push(...(Array.isArray(n[0]) ? n[i] : n)); this.I.push(o, o + 1, o + 2, o, o + 2, o + 3); return this; }
  box(x, y, z, sx, sy, sz, col, k = 0, f = 63) { const X0 = x - sx / 2, X1 = x + sx / 2, Y0 = y - sy / 2, Y1 = y + sy / 2, Z0 = z - sz / 2, Z1 = z + sz / 2; // f: which faces to keep: +x -x +y -y +z -z
    if (f & 1) this.quad([X1, Y0, Z1], [X1, Y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], col, k, [1, 0, 0]); if (f & 2) this.quad([X0, Y0, Z0], [X0, Y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], col, k, [-1, 0, 0]); if (f & 4) this.quad([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], col, k, [0, 1, 0]); if (f & 8) this.quad([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [X0, Y0, Z1], col, k, [0, -1, 0]); if (f & 16) this.quad([X0, Y0, Z1], [X1, Y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], col, k, [0, 0, 1]); if (f & 32) this.quad([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], col, k, [0, 0, -1]); return this; }
  beam(a, b, w, h, col, k = 1) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map(x => x / l), up = Math.abs(t[1]) > .95 ? [0, 0, 1] : [0, 1, 0], cr = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], nm = v => { const q = Math.hypot(...v); return v.map(x => x / q); }, r = nm(cr(up, t)), q = cr(t, r), at = (p, i, j) => p.map((x, m) => x + r[m] * i * w / 2 + q[m] * j * h / 2); for (const [i0, j0, i1, j1] of [[1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1]]) this.quad(at(a, i0, j0), at(b, i0, j0), at(b, i1, j1), at(a, i1, j1), col, k); return this; }
  tube(x, y0, y1, z, r, n, col, k = 0, cap = 1) { for (let i = 0; i < n; i++) { const a = i / n * 6.28319, b = (i + 1) / n * 6.28319, s0 = Math.sin(a), c0 = Math.cos(a), s1 = Math.sin(b), c1 = Math.cos(b); this.quad([x + s0 * r, y0, z + c0 * r], [x + s1 * r, y0, z + c1 * r], [x + s1 * r, y1, z + c1 * r], [x + s0 * r, y1, z + c0 * r], col, k, [[s0, 0, c0], [s1, 0, c1], [s1, 0, c1], [s0, 0, c0]]); if (cap) this.quad([x, y1, z], [x + s0 * r, y1, z + c0 * r], [x + s1 * r, y1, z + c1 * r], [x, y1, z], col, 0, [0, 1, 0]); } return this; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('kd', new THREE.Float32BufferAttribute(this.K, 1)); g.setIndex(this.I); return g; }
}

// ---------------------------------------------------------------- meshes
function makeCity(scene, T) {
  const P = CTY.P, n = 3 * P / 4, R = new Float32Array(n * 7); for (let i = 0; i < n; i++) { const [x, z] = cityXZ(0, i * 4); R.set([x, 0, z, CTY.tx, CTY.tz, 0, 0], i * 7); }
  CTY.R = { road: R, n, step: 4, len: n * 4, flag: new Uint8Array(n), hash: new Map(), vc: [], stationAt: new Map(), line: new Float32Array(n), lineK: new Float32Array(n) };
  const g = CTY.grp = new THREE.Group(), M = new THREE.Matrix4().makeBasis(v3(CTY.tz, 0, -CTY.tx), v3(0, 1, 0), v3(CTY.tx, 0, CTY.tz)); { const [x, z] = cityXZ(0, 0); M.setPosition(x, 0, z); } g.matrixAutoUpdate = false; g.matrix.copy(M); g.visible = false; scene.add(g); CTY.CL = { value: v3(0, 0, 0) }; const uCL = CTY.CL, add = m => { m.frustumCulled = false; g.add(m); return m; };
  // deck and the ground below
  CTY.z0 = { value: 0 }; const ZS = []; for (const z of [0, 20, 40, 60, 90, 130, 180, 260, 380, 560, 820, 1200, 1750, 2600]) { ZS.push(z); if (z) ZS.unshift(-z); }
  const sheet = (XS, y) => { const Po = [], No = [], I = [], w = XS.length; ZS.forEach((z, r) => XS.forEach((x, k) => { Po.push(x, y, z); No.push(0, 1, 0); if (r && k) { const a = (r - 1) * w + k - 1; I.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } })); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(Po, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(No, 3)); q.setIndex(I); return q; };
  { const m = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), { uniforms: { uAsph: { value: T.asphalt }, uZ0: CTY.z0 }, key: 'cityroad', flat: 1, vpars: 'varying vec3 vCL;uniform float uZ0;', vert: 'transformed.z+=uZ0;vCL=transformed;', ...CROAD }); m.envMapIntensity = 1; CTY.road = add(new THREE.Mesh(sheet([-11.7, -9, -7.2, -3.6, 0, 3.6, 7.2, 8.9, 10.6, 14, 18, 22, 25, 29.5], 0), m)); CTY.road.receiveShadow = true;
    const l = patch(new THREE.MeshLambertMaterial(), { lambert: 1, uniforms: { uZ0: CTY.z0 }, key: 'citylow', vpars: 'varying vec3 vCL;uniform float uZ0;', vert: 'transformed.z+=uZ0;vCL=transformed;', ...CLOW }); add(new THREE.Mesh(sheet([-1200, -500, -220, -110, -60, -30, -11.5, 29.3, 50, 90, 160, 320, 600, 1200], CTY.LOW), l)); }
  // houses
  const B = cityPlan(); { const box = new THREE.BoxGeometry(1, 1, 1), tw = new THREE.BoxGeometry(1, 1, 1, 1, 36, 1), cy = new THREE.CylinderGeometry(.5, .5, 1, 24, 1); const sa = (() => { const sh = new THREE.Shape(); sh.moveTo(-.5, .5); sh.lineTo(-.5, -.5); for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI / 2; sh.lineTo(-.5 + Math.sin(a), .5 - Math.cos(a)); } const e = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }); e.rotateX(Math.PI / 2); e.translate(0, .5, 0); return e; })();
    [box, cy, tw, sa].forEach((s, k) => { const L = B.filter(q => q.g === k); if (!L.length) return; const mat = new THREE.ShaderMaterial({ defines: k === 2 ? { TWIST: 1 } : k === 3 ? { SAIL: 1 } : {}, uniforms: { ...U, uCL, uCM: { value: new THREE.Matrix3().setFromMatrix4(M) } }, side: k > 1 ? THREE.DoubleSide : THREE.FrontSide, vertexShader: HOUSE_VS, fragmentShader: HOUSE_FS }), q = new THREE.InstancedBufferGeometry(); q.index = s.index; q.setAttribute('position', s.attributes.position); q.setAttribute('normal', s.attributes.normal); q.setAttribute('iA', new THREE.InstancedBufferAttribute(Float32Array.from(L.flatMap(b => [b.x, b.S, b.w, b.d])), 4)); q.setAttribute('iB', new THREE.InstancedBufferAttribute(Float32Array.from(L.flatMap(b => [b.h, b.q, b.st, b.y0])), 4)); q.instanceCount = L.length; add(new THREE.Mesh(q, mat)); }); }
  // repeated structures: one shape, many places
  const inst = (geo, list, at = 1) => { const q = new THREE.InstancedBufferGeometry(); q.index = geo.index; for (const k in geo.attributes) q.setAttribute(k, geo.attributes[k]); q.setAttribute('iS', new THREE.InstancedBufferAttribute(Float32Array.from(list.flat()), at)); q.instanceCount = list.length; return q; };
  CTY.glow = { value: new THREE.Color(1, 1, 1) }; const stm = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { lambert: 1, key: 'citystruct', uniforms: { uCL, uGlow: CTY.glow }, ...CSTRUCT, lamp: '.42' }), put = (b, S) => { if (!S.length) return; const m = add(new THREE.Mesh(inst(b.geo(), S.map(x => [x])), stm)); m.receiveShadow = true; return m; };
  const every = (d, o = 0) => Array.from({ length: Math.round(P / d) }, (_, i) => i * d + o), cc = [.36, .355, .345], sl = [.40, .42, .44], dk = [.11, .115, .125], pn = [.235, .245, .255], wh = [1, 1, 1], SG = every(16, 8);
  // edges of the road, 16 m at a time. in: towards the road
  const edge = (x, inn, t, b = new CBuild()) => { const f = inn > 0 ? 1 | 4 : 2 | 4, B0 = f | 48;
    b.box(x, .43, 0, .44, .86, 16, cc, 0, f | (inn > 0 ? 2 : 1)); b.box(x + inn * .235, .10, 0, .05, .20, 16, [.30, .295, .285], 0, f);
    if (t === 0) { for (const y of [1.02, 1.28]) b.box(x, y, 0, .11, .11, 16, sl, 1, 15); for (let z = -6; z <= 6; z += 4) b.box(x, 1.08, z, .10, .48, .14, dk, 1, 63 ^ 8); }
    if (t === 1) { b.box(x - inn * .06, 2.76, 0, .12, 3.80, 16, pn, 2, 3 | 4); b.box(x - inn * .02, 4.72, 0, .26, .14, 16, dk, 1, 15); for (let z = -6; z <= 6; z += 4) b.box(x, 2.7, z, .24, 3.9, .20, [.15, .155, .165], 1, B0 | (inn > 0 ? 1 : 2)); b.box(x + inn * .02, 2.78, 0, .06, .09, 16, dk, 1, f | 8); }
    if (t === 2) { for (let z = -6; z <= 6; z += 4) { b.box(x, 2.1, z, .16, 2.5, .16, [.30, .33, .36], 1, B0 | 3); b.beam([x, 3.3, z], [x + inn * .55, 4.35, z], .14, .14, [.30, .33, .36]); } b.box(x, 3.32, 0, .10, .08, 16, sl, 1, 15); b.box(x + inn * .56, 4.38, 0, .10, .10, 16, sl, 1, 15); b.box(x, 1.0, 0, .12, .10, 16, sl, 1, 15); b.box(x + inn * .12, 1.10, 0, .05, .06, 16, [.35, .75, 1.1], 3, f); }
    if (t === 3) b.box(x, 1.02, 0, .11, .11, 16, sl, 1, 15); return b; };
  const secs = k => SG.filter(S => k(citySec(S)));
  for (const t of [0, 1, 2, 3]) { put(edge(-11.42, 1, t), secs(c => c[2] === t)); }
  { const mid = t => { const b = new CBuild(); if (t === 1) { edge(8.72, -1, 1, b); return b; } edge(8.72, -1, t === 2 ? 2 : 3, b); b.box(9.08, .43, 0, .28, .86, 16, cc, 0, 1 | 4); if (t === 0) for (let z = -6; z <= 6; z += 2) b.box(8.9, 1.16, z, .05, .44, .22, [.05, .16, .10], 1, 63 ^ 8); return b; }; for (const t of [0, 1, 2, 3]) put(mid(t), secs(c => c[3] === t)); put(edge(29.22, -1, 0), SG); }
  // glass panels
  { const b = new CBuild(), q = (x, inn) => { for (const z of [-6, -2, 2, 6]) { b.quad([x, 1.06, z - 1.9], [x, 1.06, z + 1.9], [x, 3.28, z + 1.9], [x, 3.28, z - 1.9], wh); b.quad([x, 3.36, z - 1.9], [x, 3.36, z + 1.9], [x + inn * .55, 4.34, z + 1.9], [x + inn * .55, 4.34, z - 1.9], wh); } }; q(-11.42, 1); q(8.72, -1);
    const m = add(new THREE.Mesh(inst(b.geo(), secs(c => c[2] === 2).map(x => [x])), new THREE.ShaderMaterial({ uniforms: { ...U, uCL }, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: GLSL_COMMON + CWRAP + 'attribute float iS;varying vec3 vN;void main(){vec3 p=position;p.z+=cw(iS);vec4 w=modelMatrix*vec4(p,1.);vWP=w.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: GLSL_COMMON + 'varying vec3 vN;void main(){vec3 V=normalize(vWP-uCam),n=normalize(vN);if(dot(n,V)>0.)n=-n;float F=.05+.8*pow(1.-abs(dot(n,V)),4.);vec3 r=reflect(V,n);vec3 s=skyLod(vec3(r.x,max(r.y,.02),r.z),2.);vec3 c=s*F+ctyLamps(vWP,r,.02)*.10*F+vec3(.06,.12,.12)*uAmbU*.10+vec3(.5,.8,1.)*uSel.z*.012;float a=.10+F*.5;float l;vec4 h=haze(vWP,l);gl_FragColor=vec4(mix(c/a,h.rgb,h.a),a);}' }))); m.renderOrder = 2; }
  // lamps: slim posts with a bar of white light
  { const p = (b, x, y0, H, arms, z) => { b.box(x, (y0 + H) / 2, z, .17, H - y0, .17, sl, 1, 63 ^ 12); for (const [s, l] of arms) { b.box(x + s * l / 2, H - .06, z, l, .09, .10, sl, 1, 63); b.box(x + s * (l - .1), H + .02, z, 2.1, .07, .34, dk, 1, 63 ^ 8); b.box(x + s * (l - .1), H - .035, z, 1.95, .035, .24, wh, 3, 63 ^ 4); } return b; };
    const lo = every(40).filter(S => citySec(S)[2] !== 3 && !CTY.over.some(o => Math.abs(S - o.S) < 9)), hi = every(40, 20).filter(S => citySec(S)[2] !== 3 && !CTY.over.some(o => Math.abs(S - o.S) < 9)); put(p(new CBuild(), 8.9, .8, 11.2, [[1, 3.2], [-1, 3.2]], 0), lo); { const b = p(new CBuild(), -11.9, -1, 10.4, [[1, 3.2]], 0); p(b, 29.7, -1, 10.4, [[-1, 3.2]], 0); put(b, hi); }
    const st = new CBuild(); for (const x of [-26.2, -12.9, 30.8, 43.6]) { st.box(x, -5.6, 0, .11, 6.8, .11, dk, 1, 51); st.box(x + (x === -26.2 || x === 30.8 ? .5 : -.5), -2.2, 0, 1.1, .08, .10, dk, 1); st.box(x + (x === -26.2 || x === 30.8 ? .8 : -.8), -2.27, 0, .55, .05, .24, [1.2, .74, .36], 3); } put(st, every(32, 16).filter(S => !inRiver(S, 4))); }
  // crossing roads and footbridges
  { const b = new CBuild(), c2 = [.30, .30, .30]; b.box(9, 7.5, 0, 170, 1.0, 13.8, c2); for (const z of [-5.6, -2, 2, 5.6]) b.box(9, 6.72, z, 170, .7, .5, [.15, .16, .17], 1, 63); for (const s of [1, -1]) { b.box(9, 8.5, s * 6.8, 170, 1.0, .2, c2); b.box(9, 9.25, s * 6.8, 170, .09, .09, sl, 1); } for (const x of [8.9, -13.2, 31.2, -46, 64]) { const w = x === 8.9 ? .5 : 1.3; for (const z of [-4, 4]) b.box(x, -1.2, z, w, 15.2, 1.4, cc); } for (const x of [-34, -20, -6, 8, 22, 36, 50]) for (const s of [1, -1]) { b.box(x, 12.6, s * 6.5, .12, 7.6, .12, sl, 1); b.box(x, 16.4, s * 5.6, .22, .07, 1.7, dk, 1); b.box(x, 16.35, s * 5.6, .16, .04, 1.5, wh, 3); } for (const x of [-7, -1, 4, 13, 18, 24]) b.box(x, 6.33, 0, .18, .05, 5.5, wh, 3, 63); put(b, CTY.over.filter(o => !o.foot).map(o => o.S));
    const f = new CBuild(), F1 = [.26, .28, .31]; f.box(8.9, 6.9, 0, 46, .42, 3.6, F1, 1); f.box(8.9, 9.7, 0, 46, .20, 4.0, [.17, .18, .2], 1); for (let x = -14; x <= 32; x += 3.8) for (const z of [-1.75, 1.75]) { f.box(x, 8.3, z, .12, 2.7, .12, [.45, .47, .5], 1, 51); if (x < 30) f.beam([x, 7.1, z], [x + 3.8, 9.6, z], .07, .07, [.45, .47, .5]); } for (const x of [-15.4, 33.2]) f.box(x, .4, 0, 3.0, 19, 4.4, [.33, .34, .36]); f.box(8.9, 9.56, 0, 45, .06, .5, [.85, .95, 1.1], 3); f.box(8.9, 7.0, 1.83, 45, .10, .04, [.35, .75, 1.2], 3); f.box(8.9, 7.0, -1.83, 45, .10, .04, [.35, .75, 1.2], 3); put(f, CTY.over.filter(o => o.foot).map(o => o.S)); }
  // the upper deck
  { const b = new CBuild(), c2 = [.27, .27, .275]; b.box(8.9, 8.0, 0, 43.6, .9, 16, c2, 0, 63 ^ 48); for (const z of [-4, 4]) b.box(8.9, 7.25, z, 42, .75, .7, [.21, .21, .215]); for (const x of [-12.3, 8.9, 30.1]) { const w = x === 8.9 ? .42 : 1.1; b.box(x, -.8, 0, w, 16.4, 1.5, [.33, .33, .325], 0, 51); if (x !== 8.9) b.box(x, 7.1, 0, 2.2, .9, 2.4, c2); } for (const x of [-12.7, 30.5]) { b.box(x, 8.9, 0, .3, 1.1, 16, cc, 0, 7); } for (const x of [-4.6, 3.8, 14, 22.4]) for (const z of [-4, 4]) { b.box(x, 6.80, z, .34, .10, 5.4, dk, 1, 51); b.box(x, 6.74, z, .22, .04, 5.2, wh, 3, 63 ^ 4); } put(b, secs(c => c[2] === 3)); }
  // red arch over the river, its cables carry the deck
  { const b = new CBuild(), rd = [.60, .045, .03], X0 = 8.9, Rx = 34, H = 74, at = t => [X0 + Math.cos(t) * Rx, CTY.LOW + Math.sin(t) * (H - CTY.LOW), 0], N = 30; for (const z of [-3.4, 3.4]) for (let i = 0; i < N; i++) { const a = at(i / N * Math.PI), c = at((i + 1) / N * Math.PI); b.beam([a[0], a[1], z], [c[0], c[1], z], 1.9, 1.9, rd, 4); } for (let i = 1; i < N; i++) { const a = at(i / N * Math.PI); b.beam([a[0], a[1], -3.4], [a[0], a[1], 3.4], .7, .7, rd, 4); }
    for (const [sx, x1] of [[-1, -11.9], [1, 29.7]]) for (let i = 0; i < 13; i++) for (const s of [1, -1]) { const t = Math.PI / 2 + -sx * (.12 + i * .072), a = at(t); b.beam([a[0], a[1], s * 3.4], [x1, .9, s * (26 + i * 17.5)], .13, .13, [.62, .64, .68], 4); } for (const x of [X0 - Rx, X0 + Rx]) b.box(x, CTY.LOW + 1, 0, 9, 4, 14, cc); put(b, [CTY.arch]); const pr = new CBuild(); for (const x of [-9, 8.9, 27]) pr.box(x, -5.6, 0, 3.2, 9, 5, cc, 0, 51); put(pr, [2180, 2260, 2340, 2460, 2540, 2620]); }
  // storage tanks right beside the road
  { const b = new CBuild(), w = [.46, .455, .44]; for (const z of [-42, 0, 42]) { b.tube(-27.5, CTY.LOW, 7.4, z, 10.5, 30, w, 5); b.tube(-27.5, 7.4, 7.7, z, 10.7, 30, [.2, .2, .2], 1); for (let i = 0; i < 30; i++) { const a = i / 30 * 6.28319, c = (i + 1) / 30 * 6.28319, p = (q, y) => [-27.5 + Math.sin(q) * 10.6, y, z + Math.cos(q) * 10.6]; b.beam(p(a, 8.6), p(c, 8.6), .07, .07, [.42, .06, .04]); if (i % 2 === 0) b.box(...p(a, 8.1), .07, 1.0, .07, [.42, .06, .04], 1, 51); } b.box(-16.8, 6.9, z + 3, .16, .10, 1.2, wh, 3); for (let k = 0; k < 2; k++) b.beam([-16.9, -8 + k * 7, z - 6 + k], [-16.9, -1 + k * 7, z + 5 + k], .7, .10, [.30, .05, .035]); } for (const y of [-3.2, -2.2]) b.beam([-15.4, y, -62], [-15.4, y, 62], .5, .5, [.36, .37, .38]); put(b, [900]); }
  // trees behind the walls: flat pictures that turn towards the camera
  { let s = 551; const r = () => (s = s * 16807 % 2147483647) / 2147483647, L = []; const row = (x, c, lo, hi, d) => { for (let S = c[0] + 4; S < c[1]; S += d) { if (CTY.over.some(o => Math.abs(S - o.S) < 10) || inRiver(S, 8) || r() < .10) continue; const h = lo + r() * (hi - lo), k = r() < .86 ? 2 : 3; L.push([x + (r() - .5) * 2.4, S + (r() - .5) * 4, h, k + (r() < .5 ? 0 : .5)]); } };
    for (const c of CSEC) { if (c[2] === 1) { row(-18.4, c, 15, 19, 7); row(-26, c, 14, 19, 11); } if (c[3] === 1) { row(38, c, 21, 26, 8); row(45, c, 20, 27, 12); } if (c[2] === 0) row(-15.6, c, 8, 11, 21); if (c[3] !== 1) row(34, c, 9, 13, 20); }
    const q = inst(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), L, 4); const m = patch(new THREE.MeshLambertMaterial({ map: T.treesBB, alphaTest: .34, side: THREE.DoubleSide }), { lambert: 1, fol: 1, key: 'citytree', uniforms: { uCL }, vpars: CWRAP + 'attribute vec4 iS;varying float vTY;', vnormal: 'objectNormal=normalize(vec3(position.x*1.3,.55+(position.y-.4)*.5,-.3));', vert: 'float S=cw(iS.y);vec2 e=uCL.xz-vec2(iS.x,S);e/=max(length(e),.01);vTY=position.y;transformed=vec3(iS.x+e.y*position.x*iS.z*.62,-9.+position.y*iS.z,S-e.x*position.x*iS.z*.62);float k=floor(iS.w);vMapUv=vec2((k+(fract(iS.w)>.2?1.-uv.x:uv.x))*.25,uv.y);', pars: 'varying float vTY;', color: 'diffuseColor.rgb*=(.55+.60*vTY)*mix(1.,.62,smoothstep(.3,.8,uNight));' }); add(new THREE.Mesh(q, m)); }
  citySigns(inst, add, put, every, uCL); cityPaint(inst, add, uCL); [CTY.la, CTY.lb] = cityLight(B); const k = CTY.tz / 256, j = CTY.tx / 256; CTY.lm = [new THREE.Vector3(k, -j, .5), new THREE.Vector3(CTY.tx / P, CTY.tz / P, (CTY.S0 % P) / P)];
}
// words and arrows on the lanes, stretched the way a driver reads them
function cityPaint(inst, add, uCL) {
  const F = '"Sofia Sans Extra Condensed",sans-serif', TX = ['ЦЕНТР', 'СИТИ', 'ПОРТ', 'МОСТ']; const tex = canvasTex(1024, 1024, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const at = (i, f) => { g.save(); g.beginPath(); g.rect(i % 4 * 256, Math.floor(i / 4) * 512, 256, 512); g.clip(); g.translate(i % 4 * 256 + 128, Math.floor(i / 4) * 512 + 256); f(); g.restore(); };
    const word = (t, w) => { g.font = '800 200px ' + F; const m = g.measureText(t).width; g.scale(w / m, 2.45); g.fillText(t, 0, 14); }; TX.forEach((t, i) => at(i, () => word(t, 232)));
    at(4, () => { g.fillRect(-15, -110, 30, 350); g.beginPath(); g.moveTo(0, -245); g.lineTo(58, -70); g.lineTo(-58, -70); g.fill(); }); at(5, () => { g.lineWidth = 30; g.beginPath(); g.moveTo(-34, 240); g.lineTo(-34, 0); g.quadraticCurveTo(-34, -90, 40, -120); g.stroke(); g.beginPath(); g.moveTo(110, -150); g.lineTo(20, -215); g.lineTo(34, -40); g.fill(); }); at(6, () => { g.font = '800 200px ' + F; const m = g.measureText('А').width; g.scale(178 / m, 3.1); g.fillText('А', 0, 12); }); at(7, () => word('90', 180)); });
  const L = [], q = (X, S, i) => L.push([X, S, i, 0]); for (let k = 0; k < 16; k++) { const S = k * 320 + 130; CTY.LANES.forEach((x, i) => q(x, S, i === 0 && k % 4 === 1 ? 5 : 4)); [[1, 0, 0, 0], [2, 1, 1, 0], [7, 7, 7, 7], [3, 3, 0, 0]][k % 4].forEach((w, i) => q(CTY.LANES[i], S + 17, w)); CTY.LANES.forEach((x, i) => i % 3 === 0 && q(x, S + 160, 4)); } for (let S = 40; S < CTY.P; S += 64) if (!HATCH.some(h => S > h[0] - 12 && S < h[1] + 12)) q(-9.25, S, 6);
  const b = new THREE.PlaneGeometry(1, 1), m = patch(new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), { lambert: 1, key: 'citypaint', uniforms: { uCL }, vpars: CWRAP + 'attribute vec4 iS;varying vec3 vCL;', vnormal: 'objectNormal=vec3(0.,1.,0.);', vert: 'transformed=vec3(iS.x-position.x*2.7,.012,cw(iS.y)+position.y*7.6);vCL=transformed;vMapUv=vec2((mod(iS.z,4.)+uv.x)*.25,(1.-floor(iS.z*.25)+uv.y)*.5);', pars: 'varying vec3 vCL;', color: '{float a=diffuseColor.r,w=vnoise(vCL.xz*vec2(3.1,1.7))*.6+vnoise(vCL.xz*vec2(9.,7.))*.4;diffuseColor.rgb=vec3(.70,.70,.68)*(.85+.2*w);diffuseColor.a=smoothstep(.35,.65,a)*smoothstep(.10,.34,w)*.95;}' }); m.side = THREE.DoubleSide; const o = add(new THREE.Mesh(inst(b, L, 4), m)); o.renderOrder = 0; o.receiveShadow = true;
}
function citySigns(inst, add, put, every, uCL) {
  const F = '"Sofia Sans Extra Condensed",sans-serif', SG = [['СИТИ', 'City', 'ЦЕНТР', 'Centre'], ['АЭРОПОРТ', 'Airport', 'ВОКЗАЛ', 'Station'], ['ПЕРЕВАЛ', 'Pereval', 'МАЯК', 'Lighthouse'], ['НАБЕРЕЖНАЯ', 'Embankment', 'СТАДИОН', 'Stadium']], NM = ['М-1', 'М-4', 'А-9', 'М-7'];
  const tex = canvasTex(1536, 1024, g => { g.textBaseline = 'middle'; g.textAlign = 'center'; SG.forEach(([a, a2, b, b2], i) => { const y = i * 256, pn = (x, w) => { g.fillStyle = '#0a6b3c'; g.fillRect(x, y, w, 256); g.strokeStyle = '#eef6f0'; g.lineWidth = 6; g.beginPath(); g.roundRect(x + 9, y + 9, w - 18, 238, 16); g.stroke(); g.fillStyle = '#f4faf6'; }, ar = x => { g.beginPath(); g.moveTo(x, y + 240); g.lineTo(x + 30, y + 204); g.lineTo(x + 10, y + 204); g.lineTo(x + 10, y + 170); g.lineTo(x - 10, y + 170); g.lineTo(x - 10, y + 204); g.lineTo(x - 30, y + 204); g.fill(); }, no = (x, t) => { g.lineWidth = 5; g.beginPath(); g.roundRect(x - 58, y + 26, 116, 62, 12); g.stroke(); g.font = '800 52px ' + F; g.fillText(t, x, y + 59); };
    pn(0, 740); no(100, NM[i]); g.font = '800 96px ' + F; g.fillText(a, 440, y + 66, 500); g.font = '600 48px ' + F; g.fillText(a2, 440, y + 132); ar(190); ar(550); pn(796, 740); no(896, NM[(i + 1) % 4]); g.font = '800 96px ' + F; g.fillText(b, 1236, y + 66, 460); g.font = '600 48px ' + F; g.fillText(b2, 1236, y + 132); ar(986); ar(1346); }); });
  const mat = (map, key, em) => patch(new THREE.MeshLambertMaterial({ map }), { lambert: 1, key, uniforms: { uCL }, vpars: CWRAP + 'attribute vec2 iS;', vert: 'transformed.z+=cw(iS.x);' + (key === 'citysg' ? 'vMapUv=vec2(uv.x,(uv.y+3.-iS.y)*.25);' : 'vMapUv=(uv+vec2(mod(iS.y,2.),2.-floor(iS.y*.5)))*vec2(.5,.33333);'), emissive: `totalEmissiveRadiance+=diffuseColor.rgb*(.04+uNight*${em});` });
  const S8 = every(640, 230).map((s, i) => [s + (inRiver(s) ? 40 : 0), i % 4]); add(new THREE.Mesh(inst(new THREE.PlaneGeometry(14.4, 2.4).rotateY(Math.PI).translate(0, 7.35, -.32), S8, 2), mat(tex, 'citysg', '.62')));
  const b = new CBuild(), st = [.30, .315, .33], dk = [.10, .105, .115]; for (const x of [-11.9, 8.9]) b.box(x, 4.2, 0, .32, 9.6, .32, st, 1, 51); for (const [y, z] of [[8.95, 0], [8.95, .8], [5.95, 0], [5.95, .8]]) b.box(-1.5, y, z, 20.8, .14, .14, st, 1); for (let x = -11; x < 8.4; x += 2.4) { b.beam([x, 5.95, .8], [x + 1.2, 8.95, .8], .07, .07, st); b.beam([x + 1.2, 8.95, .8], [x + 2.4, 5.95, .8], .07, .07, st); } for (const x of [-3.72, 3.72]) b.box(x, 7.35, -.18, 6.94, 2.46, .10, dk, 1); for (const x of [-5, -2, 2, 5]) { b.box(x, 5.75, -1.0, .5, .10, .18, dk, 1); b.beam([x, 5.8, -.1], [x, 5.8, -1], .06, .06, st); } put(b, S8.map(q => q[0]));
  // our own posters
  const AD = [['ПЕРЕВАЛ', 'Горы ближе, чем кажется', '#0f3d3a', '#ffd9a0'], ['КОФЕ В ДОРОГУ', 'Бодрит лучше гудка', '#5b2a16', '#ffe9cf'], ['ШИНЫ', 'Новые держат, стёртые скользят', '#d9a400', '#17130c'], ['ДЕРЖИ ДИСТАНЦИЮ', 'Или хотя бы серию', '#8d1220', '#fff'], ['МОЙКА 24', 'После дождя скидка', '#0b5fae', '#fff'], ['ТЮНИНГ', 'Stage 3 за один вечер', '#19171c', '#ff9433']];
  const ad = canvasTex(1536, 768, g => { g.textBaseline = 'middle'; AD.forEach(([a, b, c, f], i) => { const x = i % 2 * 768, y = Math.floor(i / 2) * 256; g.fillStyle = c; g.fillRect(x, y, 768, 256); g.fillStyle = f; g.globalAlpha = .13; g.beginPath(); g.moveTo(x + 470, y + 256); g.lineTo(x + 620, y); g.lineTo(x + 768, y); g.lineTo(x + 768, y + 256); g.fill(); g.globalAlpha = 1; g.textAlign = 'left'; g.font = 'italic 800 118px ' + F; g.fillText(a, x + 34, y + 104, 700); g.font = '600 52px ' + F; g.fillText(b, x + 38, y + 196, 690); }); });
  const Sa = every(320, 100).filter(s => { const c = citySec(s); return c[2] === 0 && !inRiver(s, 20) && Math.abs(s - 900) > 70 && !CTY.over.some(o => Math.abs(o.S - s) < 30); }).map((s, i) => [s, (i * 5 + 1) % 6]); add(new THREE.Mesh(inst(new THREE.PlaneGeometry(12, 4).rotateY(Math.PI + .22).translate(-20, 7.4, 0), Sa, 2), mat(ad, 'cityad', '1.05'))); const e = new CBuild(), a = .22, c = Math.cos(a), s = Math.sin(a), pt = (u, y, d) => [-20 + c * u + s * d, y, -s * u + c * d]; e.quad(pt(-6.2, 5.2, .1), pt(6.2, 5.2, .1), pt(6.2, 9.6, .1), pt(-6.2, 9.6, .1), dk, 1); e.box(-20.1, -1.9, .5, .55, 14.4, .55, st, 1); put(e, Sa.map(q => q[0]));
}

// ---------------------------------------------------------------- switching, moving on
function citySet(on) {
  on = on ? 1 : 0; if (CTY.on === on) return; if (on && TUN.on) tubeSet(0); CTY.on = on; Object.assign(W, on ? CTY.R : TUN.lap); CTY.grp.visible = !!on; W.sky.layers[on ? 'enable' : 'disable'](0); on ? cam.layers.disable(1) : cam.layers.enable(1); if (on) { CTY.keep = [U.uLA.value, U.uLB.value]; U.uLA.value = CTY.la; U.uLB.value = CTY.lb; U.uLMa.value.copy(CTY.lm[0]); U.uLMb.value.copy(CTY.lm[1]); U.uLC.value.set(1, .95, .86); } else { U.uLC.value.set(1, .72, .42); [U.uLA.value, U.uLB.value] = CTY.keep; U.uLMa.value.set(1 / 4096, 0, .5); U.uLMb.value.set(0, -1 / 4096, .5); U.uFog.value.set(...W.mood.fog); TUN.deep = 0; } U.uCT.value.set(CTY.tx, CTY.tz, on, 0); resize(); // the city is lighter to draw than the mountains: a sharper picture
}
const CFOG = { day: 1.35, set: 1.9, night: 1.35, rain: .8 };
function cityView(cam) {
  const c = cam.position, S = c.x * CTY.tx + c.z * CTY.tz + CTY.S0; CTY.CL.value.set(c.x * CTY.tz - c.z * CTY.tx, c.y, S); CTY.z0.value = Math.round(S / 40) * 40; TUN.grp.visible = false; U.uTL.value.z = U.uTL.value.w = 0; const M = W.mood; U.uFog.value.x = M.fog[0] * CFOG[W.moodId]; CTY.glow.value.setRGB(1, .97, .92).multiplyScalar(.45 + (M.sel[2] || M.lights * .35) * 6.5); { const q = citySec(S + 6), h = k => k === 1 ? 4.75 : k === 2 ? 3.3 : .9, w = U.uCW.value; w.x += (h(q[3]) - w.x) * .2; w.y += (h(q[2]) - w.y) * .2; } return W.moodId === 'night' ? .80 : 1;
}
function cityTick() {
  if (!CTY.on || !P.loc) return; const s = P.loc.s, k = s > 2 * CTY.P ? -1 : s < CTY.P ? 1 : 0; if (!k) return; const dx = CTY.tx * CTY.P * k, dz = CTY.tz * CTY.P * k; for (const r of G.racers) { r.v.x += dx; r.v.z += dz; r.loc = locate(r.v.x, r.v.z, -1); r.lastS = r.loc.s; } for (const c of traffic.c) { c.s += CTY.P * k; c.x += dx; c.z += dz; } for (const p of smoke.p) { p.x += dx; p.z += dz; } skids.last = [null, null, null, null];
}

// ---------------------------------------------------------------- traffic: five lanes each way, blinkers, lane changes
function cityCar(T, s, dir, ln) { const id = T.ids[T.q = ((T.q || 0) + 1) % T.ids.length], sp = CARS.find(c => c.id === id), info = T.infos[id], v0 = CTY.V[ln] + Math.random() * 3.5 - 1; return { id, info, dir, ln, lx: dir > 0 ? CTY.LANES[ln] : CTY.OPP[3 - ln], to: ln, col: new THREE.Color(sp.colors[Math.floor(Math.random() * sp.colors.length)][1]), s, v: v0, v0, lt: 2 + Math.random() * 10, sig: 0, sT: 0, lv: 0, num: Math.floor(Math.random() * 16), spin: 0, brake: 0, off: 0, ov: 0, yawk: 0, stun: 0, bw: info.box[1][0] - info.box[0][0], bl: info.box[1][2] - info.box[0][2], m: sp.mass, y: 0, x: 0, z: 0, k: 0, loc: { s: 0, off: 0, i: 0 } }; }
function citySetup(T, min) {
  T.c = []; const n = (G.tier === 'low' ? [0, 9, 16, 24] : [0, 12, 23, 35])[S.set.traf], s0 = P.loc.s, m = n ? G.tier === 'low' ? 5 : 9 : 0; for (let i = 0; i < n; i++) { const ln = (i * 2 + (i >> 1)) % 4; T.c.push(cityCar(T, s0 + min + (i + .3 * Math.random()) / n * (690 - min), 1, ln)); } for (let i = 0; i < m; i++) T.c.push(cityCar(T, s0 - 150 + (i + Math.random() * .5) / m * 840, -1, (i * 3) % 4)); cityTraffic(T, 0, P);
}
function cityTraffic(T, dt, pl) {
  const C = T.c, ps = pl.loc.s, po = pl.loc.off, al = Math.cos(pl.v.yaw - Math.atan2(CTY.tx, CTY.tz)), pv = pl.v.vx * al, sg = al < -.2 ? -1 : 1;
  for (const c of C) {
    let d = c.s - ps; const f = d * sg;
    if (f < -170 || f > 720) { const slow = c.dir * sg > 0 && pv * sg < 27 && f > 720, a = (slow ? -160 : 560 + Math.random() * 140) * sg, n = cityCar(T, ps + a, c.dir, Math.floor(Math.random() * 4)); if (!C.some(o => o !== c && o.dir === n.dir && Math.abs(o.lx - n.lx) < 2 && Math.abs(o.s - n.s) < 34)) { const keep = c.sus; Object.assign(c, n); c.sus = keep; c.pd = undefined; d = a; } }
    let gap = 1e9, vl = 0; for (const o of C) if (o !== c && o.dir === c.dir && Math.abs(o.lx - c.lx) < 2.3) { const g = (o.s - c.s) * c.dir; if (g > 0 && g < gap) { gap = g; vl = o.v; } } if (c.dir > 0 && Math.abs(po - c.lx) < 2) { const g = -d; if (g > 0 && g < gap) { gap = g; vl = Math.max(0, pv); } } gap -= 5;
    const ss = 3 + c.v * 1.0 + c.v * (c.v - vl) / 5.2; let a = 1.8 * (1 - Math.pow(c.v / c.v0, 4) - (gap < 200 ? Math.pow(Math.max(0, ss) / Math.max(gap, .6), 2) : 0)); if (c.stun > 0) { c.stun -= dt; a = -5; } a = clamp(a, -7.5, 1.8); c.brake += ((a < -1.2 || c.stun > 0 ? 1 : 0) - c.brake) * Math.min(1, dt * 12); c.v = Math.max(0, c.v + a * dt); c.s += c.v * c.dir * dt; c.spin += c.v * dt / .33;
    c.off += c.ov * dt; c.ov *= Math.exp(-dt * 4); if (c.stun <= 0) { c.off *= Math.exp(-dt * .6); c.yawk *= Math.exp(-dt * 1.5); }
    // a driver stuck behind a slower car looks for a free lane, signals, then moves over
    const X = l => c.dir > 0 ? CTY.LANES[l] : CTY.OPP[3 - l]; c.lt -= dt; if (c.to === c.ln && c.lt < 0 && c.stun <= 0) { const bl = gap < 30 + c.v && vl < c.v0 - 1.5; c.lt = 1.5; if (bl || Math.random() < .22) { const t = c.ln + (c.ln === 3 ? -1 : c.ln === 0 ? 1 : bl ? (Math.random() < .75 ? 1 : -1) : Math.random() < .5 ? 1 : -1), tx = X(t); let ok = 1; for (const o of C) if (o !== c && o.dir === c.dir && Math.min(Math.abs(o.lx - tx), Math.abs(X(o.to) - tx)) < 2.3) { const g = (o.s - c.s) * c.dir; if (g > -13 - Math.max(0, o.v - c.v) * 2.6 && g < 13 + Math.max(0, c.v - o.v) * 2.6) ok = 0; } if (c.dir > 0 && Math.abs(po - tx) < 2.6 && -d > -15 - Math.max(0, pv - c.v) * 2.7 && -d < 14) ok = 0; if (ok) { c.to = t; c.sT = .95; c.sig = Math.sign(tx - c.lx) * c.dir; c.lt = 5 + Math.random() * 12; } } else c.lt = 2 + Math.random() * 5; }
    let lv = 0; if (c.to !== c.ln) { if (c.sT > 0) c.sT -= dt; else { const e = X(c.to) - c.lx; lv = clamp(e * 1.5, -1.7, 1.7); if (Math.abs(e) < .06) { c.ln = c.to; c.sig = 0; c.v0 = CTY.V[c.ln] + Math.random() * 3.5 - 1; } } } c.lv = damp(c.lv, lv, 3.5, dt); c.lx += c.lv * dt;
    const o = c.lx + clamp(c.off, -1.7, 1.7), [x, z] = cityXZ(o, c.s); c.x = x; c.z = z; c.yaw = Math.atan2(CTY.tx * c.dir, CTY.tz * c.dir) + c.yawk + Math.atan2(c.lv * c.dir, Math.max(c.v, 5)); c.loc.s = c.s; c.loc.off = o; c.loc.i = clamp(Math.floor(c.s / 4), 0, W.n - 1);
  }
}

// ---------------------------------------------------------------- weaving: pay for close passes, more for speed, for a long run and for changing sides
function weavePass(gap, side, both) {
  const w = G.wv || (G.wv = { n: 0, sum: 0, t: 0, side: 0, txt: '' }); if (w.t <= 0 || G.nmHit) { w.n = 0; w.sum = 0; w.side = 0; } G.nmHit = 0; w.n++; w.t = 6.5; const m = w.m = Math.min(10, 1 + Math.floor(w.n / 2)), sp = Math.pow(clamp(P.kmh / 100, .8, 3.6), 1.5), cl = gap < .45 ? 2.2 : gap < .95 ? 1.6 : 1, zig = w.side && side && side !== w.side; w.side = side || w.side; const k = both ? 2 : zig ? 1.5 : 1, sum = Math.round(45 * sp * cl * k * m / 5) * 5; w.sum += sum; w.txt = (both ? 'Между машинами' : zig ? 'Шашка' : gap < .45 ? 'В волоске' : gap < .95 ? 'Впритирку' : 'Обгон') + ` +${fmt(sum)}`; S.cash += sum; G.near++; G.nmt = m; task('near', 1); task('weave', w.n, 1); snd.beep(620 + Math.min(12, w.n) * 45, .05, .03); if (w.n === 10 || w.n === 25 || w.n === 50) { const b = w.n * 100; S.cash += b; w.sum += b; say(w.n + ' подряд', '+' + fmt(b) + ' ₽', 1300, 1); }
}
function weaveEnd(crash) { const w = G.wv; if (!w || !w.n) return; const R = S.wv || (S.wv = { n: 0, sum: 0 }), rec = w.n > R.n; if (rec) R.n = w.n; R.sum = Math.max(R.sum, w.sum); if (w.n > 2) say(crash ? 'Серия сорвана' : 'Серия ' + w.n, `+${fmt(w.sum)} ₽` + (rec && w.n > 4 ? ', новый рекорд' : ''), 1900, 1); w.n = 0; w.sum = 0; w.t = 0; save(); }
function weaveTick(dt) {
  const w = G.wv; if (w && w.n) { if (G.nmHit) weaveEnd(1); else { w.t -= dt; if (w.t <= 0) weaveEnd(0); } } const pl = P.loc; if (!pl) return;
  if (!CTY.on) { if (P.kmh > 80) for (const c of traffic.c) { const d = Math.hypot(c.x - P.v.x, c.z - P.v.z); if (d < 3.4 && !c.nm) { c.nm = 1; weavePass(d - 1.95, Math.sign(c.loc.off - pl.off), 0); } if (d > 60) c.nm = 0; } return; }
  let L = 0, R = 0, g0 = 9; for (const c of traffic.c) { if (c.dir < 0) continue; const d = c.s - pl.s, p = c.pd; c.pd = d; if (p === undefined || !(p > 0 && d <= 0) || P.v.vx - c.v < 4 || P.kmh < 90) continue; const e = c.loc.off - pl.off, gap = Math.abs(e) - (c.bw + P.bw) / 2; if (gap > 2.05 || gap < -.2) continue; g0 = Math.min(g0, gap); e > 0 ? L++ : R++; } if (!L && !R) return; const other = traffic.c.some(c => c.dir > 0 && Math.abs(c.s - pl.s) < 6 && (c.loc.off - pl.off) * (L ? -1 : 1) > 0 && Math.abs(c.loc.off - pl.off) < 4.6); weavePass(g0, L ? 1 : -1, L && R || other);
}
function weaveHud() { const w = G.wv, e = $('score'), h = w && w.n > 1 && w.t > 0 ? `×${w.m} <em>${fmt(w.sum)} ₽</em><small>${w.n} подряд. ${w.txt}</small><i style="transform:scaleX(${(w.t / 6.5).toFixed(2)})"></i>` : ''; if (G.wh !== h) { G.wh = h; e.innerHTML = h; } }
// instead of the map: the lanes ahead with every car in them
function cityRadar() {
  const g = $('map').getContext('2d'), ps = P.loc.s, po = P.loc.off, kv = .92 - .40 * clamp((P.kmh - 90) / 170, 0, 1), Y = d => 176 - d * kv, XX = o => 106 - o * 9; g.clearRect(0, 0, 232, 232); g.fillStyle = '#23262a'; g.fillRect(0, 0, 232, 232); g.fillStyle = '#34383d'; g.fillRect(XX(8.5), 0, 177, 232); g.fillStyle = '#e9e4d8'; g.fillRect(XX(7.35) - 1, 0, 3, 232); g.fillRect(XX(-7.35), 0, 3, 232); g.fillStyle = '#8b9299'; g.fillRect(XX(8.5) - 4, 0, 4, 232); g.fillRect(XX(-11.2), 0, 4, 232); g.fillStyle = 'rgba(233,228,216,.55)'; for (const l of [-3.6, 0, 3.6]) for (let k = -5; k < 24; k++) { const y = Y(k * 16 - ps % 16); g.fillRect(XX(l) - 1, y - 6 * kv, 2, 6 * kv); }
  for (const c of traffic.c) { if (c.dir < 0) continue; const d = c.s - ps; if (d < -62 || d > 200 / kv) continue; const x = XX(c.loc.off), y = Y(d); g.fillStyle = c.brake > .4 ? '#ff5a45' : '#8fbcff'; g.fillRect(x - 8, y - 9, 16, 18); if (c.sig && Math.floor(G.t * 5) % 2) { g.fillStyle = '#ffc53d'; g.fillRect(c.sig > 0 ? x - 13 : x + 8, y - 5, 5, 10); } }
  g.fillStyle = '#ff9433'; g.strokeStyle = '#1b1814'; g.lineWidth = 3; g.beginPath(); const x = XX(po), y = Y(0); g.moveTo(x, y - 17); g.lineTo(x + 11, y + 12); g.lineTo(x, y + 6); g.lineTo(x - 11, y + 12); g.closePath(); g.fill(); g.stroke();
}
