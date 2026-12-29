// Loads made visible: the body leans and rocks on its springs, the camera and the driver's head are pushed about,
// the exhaust burns and shimmers, wind and tarmac buffet the car at speed, tyres heat up in long bends
const DEG = Math.PI / 180;
// exhaust tips in the car's own coordinates: x (left +), height, rim z, radius
const PIPES = {
  g90: [[.60, .33, -2.52, .045], [.48, .33, -2.54, .045], [-.48, .33, -2.54, .045], [-.60, .33, -2.52, .045]],
  i8: [[.30, .62, -2.30, .03], [-.30, .62, -2.30, .03]],
  g70: [[.66, .32, -2.74, .042], [.55, .32, -2.76, .042], [-.55, .32, -2.76, .042], [-.66, .32, -2.74, .042]],
  x5: [[.60, .33, -2.50, .045], [.48, .33, -2.52, .045], [-.48, .33, -2.52, .045], [-.60, .33, -2.50, .045]],
  e30: [[.461, .188, -2.255, .028], [.398, .188, -2.255, .028]],
  e39: [[.464, .243, -2.432, .034], [.379, .243, -2.444, .034], [-.374, .243, -2.442, .034], [-.458, .243, -2.431, .034]],
  e46: [[.330, .275, -2.306, .034], [.254, .275, -2.306, .034], [-.251, .275, -2.306, .034], [-.327, .275, -2.306, .034]],
  e60: [[.540, .286, -2.501, .037], [.453, .286, -2.502, .037], [-.453, .286, -2.502, .037], [-.540, .286, -2.501, .037]],
  e92: [[.330, .265, -2.386, .032], [.245, .265, -2.399, .032], [-.237, .265, -2.399, .032], [-.322, .265, -2.394, .032]],
  f82: [[.360, .311, -2.411, .034], [.262, .311, -2.424, .034], [-.259, .311, -2.424, .034], [-.357, .311, -2.411, .034]],
  f87: [[.415, .245, -2.217, .032], [.322, .245, -2.230, .032], [-.319, .245, -2.230, .032], [-.412, .245, -2.217, .032]],
  f90: [[.586, .333, -2.521, .040], [.485, .333, -2.543, .040], [-.480, .333, -2.545, .040], [-.581, .333, -2.522, .040]],
  f92: [[.589, .327, -2.446, .046], [.458, .327, -2.469, .046], [-.453, .327, -2.471, .046], [-.586, .327, -2.446, .046]],
  g82: [[.385, .300, -2.463, .043], [.270, .300, -2.472, .043], [-.267, .300, -2.473, .043], [-.382, .300, -2.464, .043]],
  x7: [[.695, .461, -2.618, .052], [-.695, .461, -2.618, .052]],
  xm: [[.665, .521, -2.581, .045], [.687, .390, -2.562, .045], [-.665, .521, -2.581, .045], [-.687, .390, -2.555, .045]],
};
// lean on top of the physics springs, degrees per g: squat, dive, roll; then the body's own frequency in Hz.
// Tall and soft cars wallow, the CSL hardly moves
const LEAN = {
  g90: [2.0, 1.4, 1.5, 1.5], i8: [1.7, 1.0, 1.1, 1.75], g70: [2.6, 1.7, 2.1, 1.2], x5: [2.2, 1.5, 1.9, 1.35],
  e30: [2.5, 1.4, 1.9, 1.55], e39: [2.5, 1.5, 1.9, 1.45], e46: [2.1, 1.2, 1.5, 1.7], e60: [2.1, 1.3, 1.6, 1.6], e92: [1.9, 1.2, 1.4, 1.75], f82: [1.9, 1.1, 1.3, 1.8],
  f87: [1.9, 1.1, 1.3, 1.85], f90: [2.0, 1.3, 1.5, 1.6], f92: [1.7, 1.1, 1.3, 1.75], g82: [1.0, .7, .5, 2.1], x7: [2.6, 1.7, 2.5, 1.2], xm: [2.2, 1.5, 1.9, 1.3],
};
const wob = (t, s) => (Math.sin(t + s) + .6 * Math.sin(t * 2.17 + s * 1.7) + .35 * Math.sin(t * 4.73 + s * 2.9)) / 1.5;
// a damped spring that overshoots and settles: w natural frequency (rad/s), z damping
class Spring {
  constructor() { this.x = this.v = 0; }
  to(x, w, z, dt) { for (let n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; n > 0; n--) { this.v += ((x - this.x) * w * w - 2 * z * w * this.v) * h; this.x += this.v * h; } return this.x; }
}
class Sus { // p: nose down, r: left side up, h: body height, all on top of the physics
  constructor(id, spec) { const L = LEAN[id] || LEAN.e46, k = Math.pow((spec && spec.stiff) || 1, -.8); this.sq = L[0] * k * DEG; this.dv = L[1] * k * DEG; this.ro = L[2] * k * DEG; this.w = L[3] * 6.283 * Math.pow((spec && spec.stiff) || 1, .3); this.P = new Spring(); this.R = new Spring(); this.H = new Spring(); this.p = this.r = this.h = 0; }
  tick(dt, ax, ay, tw = 0) { const g = clamp(ax, -13, 11) / G9, l = clamp(ay, -15, 15) / G9; this.P.to(-g * (g > 0 ? this.sq : this.dv), this.w, .36, dt); this.R.to(l * this.ro + tw, this.w * 1.1, .40, dt); this.H.to(0, this.w * 1.25, .30, dt); this.p = clamp(this.P.x, -.075, .075); this.r = clamp(this.R.x, -.10, .10); this.h = clamp(this.H.x, -.05, .05); }
}

// ---------------------------------------------------------------- camera: what the driver's neck and the chase camera feel
const SHAKE = [[0, 'Слабая'], [1, 'Средняя'], [2, 'Сильная']];
const CF = { K: 1, g: 0, f: new Spring(), s: new Spring(), d: new Spring(), hx: new Spring(), hy: new Spring(), hz: new Spring() };
function camForce(dt, v) {
  const K = CF.K = [.35, 1, 1.7][S.set.shk === undefined ? 1 : S.set.shk] || 1, ax = clamp(v.ax, -12, 10), ay = clamp(v.ay, -15, 15);
  if (G.snap) for (const k of ['f', 's', 'd', 'hx', 'hy', 'hz']) CF[k].x = CF[k].v = 0;
  if (v.gear !== CF.g) { const up = v.gear > CF.g, k = (.3 + .7 * Math.min(1, P.spec.shift / .2)) * K; if (CF.g && !G.snap && !v.neutral && v.vx > 4) { if (up && v.thr > .5) { CF.s.v -= .9 * k; CF.hz.v += .42 * k; CF.hy.v -= .10 * k; if (P.sus) P.sus.P.v += .16 * k / Math.max(.5, K); } else if (!up) CF.hz.v += .16 * k; } CF.g = v.gear; }
  CF.s.to(ax * (ax > 0 ? .088 : .056) * K, 5.0, .52, dt); CF.d.to(-ay * .027 * K, 4.4, .75, dt); CF.f.to(clamp(ax * .42, -3.6, 3.6) * K, 5, .6, dt);
  CF.hz.to(-ax * .0064 * K, 10, .48, dt); CF.hx.to(-ay * .0050 * K, 9, .55, dt); CF.hy.to(0, 14, .32, dt);
  CF.hz.x = clamp(CF.hz.x, -.085, .12); CF.hx.x = clamp(CF.hx.x, -.10, .10); CF.hy.x = clamp(CF.hy.x, -.05, .05);
}
// a hit from below or from the side: the body, the head and the camera all jump
function jolt(k, side = 0) { if (!P) return; CF.hy.v -= .55 * k * CF.K; if (side) CF.hx.v += side * .8 * k * CF.K; if (P.sus) { P.sus.H.v += .30 * k; P.sus.R.v += side * .5 * k; } }

// ---------------------------------------------------------------- exhaust
const FLT = { value: 0 };
class Flames {
  constructor(vw) {
    const L = PIPES[vw.id] || [], Q = [], A = [], I = []; L.forEach((p, i) => { for (const t of [0, 1, 2]) { const b = Q.length / 3; for (const [u, w] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { Q.push(u, w, t); A.push(p[0], p[1], p[2], i + p[3]); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('pp', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); this.n = L.length;
    this.I = { value: new THREE.Vector4() }; this.Hu = { value: new THREE.Vector4() }; const mat = new THREE.ShaderMaterial({ uniforms: { ...U, uT: FLT, uI: this.I, uH: this.Hu }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 pp;uniform vec4 uI,uH;varying vec3 q,vWP;varying float k,id;void main(){vWP=pp.xyz;id=floor(pp.w);float r=pp.w-id;k=id<.5?uI.x:id<1.5?uI.y:id<2.5?uI.z:uI.w;q=position;float t=position.z;vec3 a=normalize((modelViewMatrix*vec4(0.,.05,-1.,0.)).xyz);vec4 p;if(t<.5){float l=position.y*(.16+.62*k)*(1.+uH.y*.7);p=modelViewMatrix*vec4(pp.xyz,1.);p.xyz+=a*(l-.03);vec3 s=normalize(cross(a,p.xyz));p.xyz+=s*position.x*r*(1.15+position.y*2.1*min(1.3,k));}else if(t<1.5){p=modelViewMatrix*vec4(pp.xyz+vec3(0.,0.,-.05-.10*k),1.);p.xy+=vec2(position.x,position.y*2.-1.)*r*(2.2+3.6*k);}else{k=uH.x;p=modelViewMatrix*vec4(pp.xy+vec2(position.x,position.y*2.-1.)*r*1.02,pp.z+.05,1.);}if(k<.012)p=vec4(0.,0.,9.,1.);gl_Position=projectionMatrix*p;}',
      fragmentShader: GLSL_COMMON + `varying vec3 q;varying float k,id;uniform float uT;uniform vec4 uH;
void main(){float i=min(k,1.4);vec3 c;if(q.z<.5){float w=q.y,n=vnoise(vec2(q.x*1.5+id*7.3,w*2.6-uT*17.)),m=vnoise(vec2(q.x*3.1-id*3.,w*6.-uT*29.));float e=abs(q.x)*(.75+w*.55)+w*w*.62+(n-.5)*1.1*w+(m-.5)*.45*w;float s=smoothstep(1.,.18,e)*smoothstep(1.,.72,w);
 c=mix(vec3(.55,.72,1.5),vec3(2.3,.95,.22),smoothstep(.02,.30,w+n*.16-.08));c=mix(c,vec3(1.35,.22,.03),smoothstep(.45,.95,w+(n-.5)*.3));c=mix(c,vec3(.24,.46,1.9)*(1.1-w*.6),uH.y);c*=s*s*4.2;}
 else if(q.z<1.5){vec2 p=vec2(q.x,q.y*2.-1.);float an=atan(p.y,p.x),n=vnoise(vec2(an*1.6+id*5.,uT*19.)),m=vnoise(p*4.5+vec2(id*3.,-uT*27.)),r=length(p)*(.72+n*.85);float s=exp(-r*r*7.5)*(.25+1.5*m*m)*smoothstep(1.,.5,length(p));c=mix(mix(vec3(1.9,.78,.18),vec3(1.5,.30,.04),smoothstep(.15,.6,r)),vec3(.30,.55,1.8),uH.y)*s*1.7+mix(vec3(1.5,1.05,.6),vec3(.7,.95,1.7),uH.y)*exp(-r*r*46.)*.7;}
 else{vec2 p=vec2(q.x,q.y*2.-1.);float r=length(p);c=vec3(1.5,.13,.012)*smoothstep(1.,.78,r)*(.10+.9*smoothstep(.35,.95,r));i=k*k*.55;}
 gl_FragColor=vec4(c*i,1.);}` });
    this.m = new THREE.Mesh(g, mat); this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; vw.body.add(this.m);
  }
  show(x) { const I = x ? x.I : null; if (!I || I[0] + I[1] + I[2] + I[3] < .015 && x.hot < .3) { this.m.visible = false; return; } this.m.visible = true; this.I.value.set(I[0], I[1], I[2], I[3]); this.Hu.value.set(Math.max(0, x.hot - .25) * 1.3, x.nos, 0, 0); }
}
// one racer's exhaust: shots on a full-throttle upshift, burble after lifting off, bangs on the limiter
function exhaustOf(r) { return r.ex || (r.ex = { I: [0, 0, 0, 0], g: r.v.gear, th: 0, win: 0, hot: 0, nos: 0, e: ENG[ENG_OF[r.id]] || ENG.S54, next: 0 }); }
function shot(r, x, k, d) {
  const n = (PIPES[r.id] || []).length; if (!n) return; const side = Math.random() < .5 ? -1 : Math.random() < .5 ? 0 : 1; for (let i = 0; i < n; i++) if (side < 0 || n === 2 || (i < n / 2 ? 0 : 1) === side) x.I[i] = Math.max(x.I[i], k * (.75 + Math.random() * .5));
  if (r === P) snd.pop(Math.min(1.1, .25 + k * .62) * (G.cam === 3 ? .55 : 1)); else if (d < 45) snd.pop(k * .5 / (1 + d * .12));
  if (k > .35 && U.uWet.value < .5) { const v = r.v, s = Math.sin(v.yaw), c = Math.cos(v.yaw), w = worldV(v), p = PIPES[r.id][side > 0 ? n - 1 : 0], z = p[2] - .3; smoke.add(v.x - s * v.cgz + s * z + c * p[0], v.y + p[1], v.z - c * v.cgz + c * z - s * p[0], w.vx * .7 - s * 2, .3, w.vz * .7 - c * 2, .12, 1.4, .55, .10, 0); }
}
function exhaustTick(r, dt, d) {
  const x = exhaustOf(r), v = r.v, e = x.e, red = r.spec.red, rel = v.rpm / red, sport = r === P ? tune(S.car).parts.exh : r.look && r.look.parts && r.look.parts.exh, q = (e.pops || .32) * (sport ? 1.6 : 1), run = !v.off && G.state !== 'result', cold = r === P && r.vit && r.vit.T < 60; let rate = 0;
  if (run && !cold) {
    if (v.gear !== x.g) { if (v.gear > x.g && v.thr > .6 && rel > .5 && Math.abs(v.vx) > 5) { if (e.pops || sport || rel > .82) shot(r, x, Math.min(1.25, .22 + .42 * q) * (.55 + .45 * rel), d); else if (r === P) snd.burst(320, .22, .07); } else if (v.gear < x.g && v.brk > .3 && rel > .45 && Math.random() < q * .55) shot(r, x, .25 + .2 * q, d); }
    if (v.thr < .1 && x.th > .45 && rel > .40) { x.win = .6 + Math.random() * .7; x.th = 0; } x.win = v.thr < .1 ? Math.max(0, x.win - dt) : 0;
    if (v.thr < .1 && Math.abs(v.vx) > 4 && rel > .36) rate = x.win > 0 ? Math.min(9, 4.5 * q) : rel > .5 ? .9 * q : 0;
    if (v.limiter > 0 && v.thr > .5) rate = Math.max(rate, 9 * Math.min(1.4, q));
    if (Math.random() < rate * dt) shot(r, x, (.16 + Math.random() * .5) * Math.min(1.35, .5 + q * .5), d);
  }
  x.g = v.gear; x.th = Math.max(v.thr, x.th - dt * 2.5); const L = clamp(v.load, 0, 1.3) * clamp(rel, 0, 1); x.hot += (Math.min(1, L * L * 1.35) - x.hot) * dt * (L * L > x.hot ? .11 : .07); x.nos = damp(x.nos, v.nosOn ? 1 : 0, 10, dt); const nz = v.nosOn ? .62 + .22 * wob(U.uTime.value * 31, 1) : 0;
  for (let i = 0; i < 4; i++) x.I[i] = Math.max(x.I[i] * Math.exp(-dt * 13), nz);
}
function exhaustDraw(live) {
  FLT.value = (FLT.value + .016) % 100; let near = 0;
  const vws = [[view, P]]; if (D.view && D.view !== view && G.mode === 'drag' && G.racers[1]) vws.push([D.view, G.racers[1]]);
  for (const [w, r] of vws) { if (!w || !PIPES[w.id]) continue; w.flm = w.flm || new Flames(w); w.flm.show(live && r.ex && r.id === w.id && !(r === P && G.cam > 1 && G.cam < 4) ? r.ex : null); }
  if (!live) return 0; for (const r of G.racers) if (r.ex) { const t = r.ex.I[0] + r.ex.I[1] + r.ex.I[2] + r.ex.I[3]; if (r === P) near = t; else if (t > .1 && !(D.view && G.mode === 'drag')) { const L = PIPES[r.id], m = r.mx; if (L && m) for (const i of [0, L.length - 1]) if (r.ex.I[i] > .05) { lp.set(L[i][0], L[i][1], L[i][2] - .12).applyMatrix4(m); const k = r.ex.I[i] * 3; dots.add(lp.x, lp.y, lp.z, k * 1.6, k * .62, k * .16, .5); } } }
  return Math.min(1.6, near);
}
// shimmer of hot gas behind the car, handed to the final picture as centre, size and strength
const HZ = { v: new THREE.Vector4(), t: 0 };
function hazeTick(live, px, pz, s, c) {
  const L = PIPES[P.id], x = P.ex, o = HZ.v; o.w = 0; if (!live || !L || !x || G.tier === 'low' || G.cam > 1 || U.uWet.value > .5) return o; const g = P.v.cgz, sp = Math.abs(P.v.vx), bk = -L[0][2] + .55 + Math.min(.7, sp * .02); lp.set(px - s * (g + bk), P.v.y + .28 + .30 / (1 + sp * .1), pz - c * (g + bk)); const dx = lp.x - cam.position.x, dz = lp.z - cam.position.z, dist = Math.hypot(dx, dz, lp.y - cam.position.y); if (dist < 1.2) return o; lp.project(cam); if (lp.z > 1) return o;
  const f = 1 / Math.tan(cam.fov * Math.PI / 360) * .5; o.set(lp.x * .5 + .5, lp.y * .5 + .5, 1.0 * f / dist, .0042 * clamp(.22 + x.hot * 1.1 + clamp(P.v.load, 0, 1) * .35, 0, 1)); return o;
}

// ---------------------------------------------------------------- every simulated frame
const FC = { sing: 0, abs: 0, absT: 0, thT: 0, jn: 0, jr: -1, rp: 0, buf: 0 };
function forces(dt) {
  if (dt <= 0) return; const v = P.v, T = U.uTime.value, sp = Math.hypot(v.vx, v.vy), kmh = sp * 3.6, fl = P.loc ? W.flag[P.loc.i] : 0, W4 = v.W;
  for (const r of G.racers) { const q = r.v; if (!r.sus) r.sus = new Sus(r.id, r.spec); let tw = 0; if (r === P) { const d = clamp((v.rpm - FC.rp) / dt / 14000, -1, 1); FC.rp = v.rpm; if (v.neutral || sp < 2) tw = -d * .5 * DEG; } const U1 = r.sus; U1.tick(dt, q.ax, q.ay, tw); const k = clamp((Math.hypot(q.vx, q.vy) * 3.6 - 170) / 130, 0, 1), o = r === P ? 0 : 3, gr = q.W[0].grip < .95 || q.W[1].grip < .95 ? Math.min(1, sp / 12) : 0; U1.p += (wob(T * 8.3, o) * .0022 + wob(T * 41, o) * .0007) * k; U1.r += (wob(T * 6.1, o + 2) * .0052 + wob(T * 37, o) * .0010) * k + wob(T * 23, o) * .006 * gr; U1.h += (wob(T * 11, o + 1) * .0045 + wob(T * 53, o) * .0014) * k + wob(T * 31, o + 4) * .009 * gr; const d = r === P ? 0 : Math.hypot(q.x - v.x, q.z - v.z); if (d < 90) exhaustTick(r, dt, d); }
  for (const t of traffic.c) { if (Math.abs(t.x - v.x) + Math.abs(t.z - v.z) > 140) { t.pv = t.v; t.side = 0; continue; } const s = t.sus || (t.sus = new Sus(t.id)); s.tick(dt, clamp((t.v - (t.pv === undefined ? t.v : t.pv)) / dt, -8, 4), clamp(t.v * t.v * (t.k || 0), -7, 7)); t.pv = t.v;
    // air slapped aside by a car we rush past
    const dx = t.x - v.x, dz = t.z - v.z, a = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw), sd = Math.sign(a); if (t.side && sd !== t.side) { const rel = Math.abs(sp - t.v * Math.cos(t.yaw - v.yaw)), l = Math.abs(dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw)); if (rel > 9 && l < 7) { const k = clamp((rel - 6) / 50, 0, 1) * clamp(1.5 - l / 7, .3, 1); snd.whoosh(k); if (k > .3) jolt(k * .16, Math.sign(dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw)) * .8); } } t.side = sd; }
  // tyres: how hard the outer ones work. They sing well before they let go, and overheat when kept at the limit
  let sing = 0, mx = 0; for (const w of W4) { const F0 = v.m * G9 / 4, sh = clamp(w.fz / F0, 0, 1.9); if (w.grip > .9) sing = Math.max(sing, smoothstep(.44, 1.0, Math.min(1.1, w.rho)) * Math.min(1, sh * .75) * clamp((sp - 6) / 12, 0, 1)); if (P.vit && G.mode !== 'drag') { const q = Math.max(0, w.rho - .70) * sh * Math.min(1.5, sp / 26); w.ht = clamp((w.ht || 0) + (Math.min(.42, q * .42) - (w.ht || 0) * .24) * dt, 0, 1); } const dc = (w.c - (w.lc === undefined ? w.c : w.lc)) / dt; w.lc = w.c; mx = Math.max(mx, Math.abs(dc) * (w.c > .115 ? 1.6 : 1)); if (w.c > .125 && sp > 18 && Math.random() < dt * 40) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); spark({ x: v.x + s * w.z * 1.2 + c * w.x * .6, y: w.h + .08, z: v.z + c * w.z * 1.2 - s * w.x * .6 }, 4); } }
  FC.sing = damp(FC.sing, sing, sing > FC.sing ? 12 : 6, dt); FC.thT -= dt; if (mx > .55 && FC.thT <= 0 && sp > 3) { const k = clamp((mx - .45) / 1.5, 0, 1); FC.thT = .11; snd.thud(.25 + .75 * k); jolt(.25 + .6 * k); }
  // expansion joints on the viaducts and in the long tunnel: front axle, then rear
  if (P.loc && (fl & 1 || TUN.on) && sp > 6) { const j = Math.floor((P.loc.s + v.a) / 14); if (j !== FC.jn) { FC.jn = j; const k = .10 + Math.min(.22, sp * .003); snd.thud(k); jolt(k * .5); FC.jr = v.wb / sp; } } if (FC.jr > 0) { FC.jr -= dt; if (FC.jr <= 0) { snd.thud(.12); jolt(.07); } }
  // ABS chatter
  let ab = 0; for (const w of W4) if (w.abs < .92) ab = 1; if (ab && v.brk > .5 && sp > 4 && W4[0].grip > .4) { FC.absT -= dt; if (FC.absT <= 0) { FC.absT = .075; FC.abs = 1; snd.burst(190, .11, .035); CF.hy.v -= .045 * CF.K; CF.s.v += .05 * CF.K * (Math.random() - .5); } } else FC.absT = 0;
  // side wind above 200 km/h, stronger on the viaducts, none in tunnels
  const wd = TUN.on || fl & 8 || G.mode === 'drag' ? 0 : clamp((kmh - 185) / 110, 0, 1) * (fl & 1 ? 1.7 : 1); v.gust = wob(T * 1.9, 4) * .5 * wd; FC.buf = clamp((kmh - 170) / 130, 0, 1) * (.5 + .5 * wob(T * 7.7, 2));
}
