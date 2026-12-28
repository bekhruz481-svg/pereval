// Straight road tunnel. Two portals stand on the lap where the road bends away from a hillside; 7.2 km of
// straight tube lie between them. The map is only 4 km wide, so the tube exists in two placements (one per
// portal) and everything is moved from one to the other half way, where neither portal can be seen.
const TUN = { L: 7200, HW: 8.2, WALL: 8.5, S0: 100, PAD: 25, on: 0, fr: 0, deep: 0, vm: 0, h: 0 };
const PORTALS = [{ i: 765, dir: 1, M: 122 }, { i: 1846, dir: -1, M: 94 }];
const sm01 = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const portalLocal = (q, x, z) => { const dx = x - q.x0, dz = z - q.z0; return { d: dx * q.tx + dz * q.tz, l: dx * q.tz - dz * q.tx }; };
const connHW = (q, d) => 5.75 + 2.85 * sm01((d - q.d13) / (q.M - 14 - q.d13));
const loopEdge = l => { const p = roadAt(l.i, l.f); return p.y - p.bank * clamp(l.off, -RW, RW); };
const connH = (q, d, l) => { const w = sm01((d - q.d20) / (q.M - 4 - q.d20)); return w >= 1 || !l ? q.y0 : loopEdge(l) * (1 - w) + q.y0 * w; };
function initPortals() {
  W.jz = new Map();
  for (const q of PORTALS) {
    const a = roadAt(q.i, 0); q.tx = a.tx * q.dir; q.tz = a.tz * q.dir; { const l = Math.hypot(q.tx, q.tz); q.tx /= l; q.tz /= l; } q.x0 = a.x; q.z0 = a.z; q.d13 = q.d20 = 0;
    for (let d = 20; d < q.M; d++) { const l = locate(a.x + q.tx * d, a.z + q.tz * d, q.i); if (!q.d13 && Math.abs(l.off) > 12) { q.d13 = d; q.sd = Math.sign(l.off); } if (Math.abs(l.off) > 20) { q.d20 = d; break; } }
    const dm = q.d20 + (q.M - q.d20) * .5, l = locate(a.x + q.tx * dm, a.z + q.tz * dm, q.i); q.y0 = loopEdge(l); q.mx = a.x + q.tx * q.M; q.mz = a.z + q.tz * q.M;
    for (let k = -2; k < 70; k++) { const i = wrapI(q.i + k * q.dir), c = portalLocal(q, W.road[i * 7], W.road[i * 7 + 2]); if (Math.abs(c.l) < 29 && c.d < q.M + 12) W.jz.set(i, q.sd); }
    for (const [i, sd] of W.jz) W.flag[i] &= sd > 0 ? ~2 : ~4;
  }
  U.uTP.value = PORTALS.map(q => new THREE.Vector4(q.mx, q.mz, q.tx, q.tz)); U.uTQ.value.set(PORTALS[0].y0, PORTALS[1].y0);
}
// cut the approach into the hillside and make sure the hill covers the first metres of the tube
function portalPads() {
  const { G, CS, HALF, H } = W;
  for (const q of PORTALS) {
    const c0 = Math.round((q.mx + HALF) / CS), c1 = Math.round((q.mz + HALF) / CS), R = Math.ceil(170 / CS);
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
      const gi = c0 + a, gj = c1 + b; if (gi < 0 || gj < 0 || gi >= G || gj >= G) continue; const x = gi * CS - HALF, z = gj * CS - HALF, c = portalLocal(q, x, z), al = Math.abs(c.l), k = gj * G + gi; if (c.d < -6 || c.d > q.M + 110) continue;
      if (c.d < q.M + 12.5) { const l = locate(x, z, q.i); if (!l || l.off * q.sd < 4.6 || al > 60) continue; const nr = sm01((c.d - q.M + 30) / 22), la = Math.max(0, al - connHW(q, c.d) - lerp1(4.5, 3.4, nr)), w = sm01(1 - la / lerp1(17, 9, nr)) * sm01((c.d + 6) / 10); H[k] += (connH(q, c.d, l) - .17 - H[k]) * w; }
      else { const t = q.y0 + 9.6, w = sm01(1 - Math.max(0, al - 15) / 18) * sm01(1 - (c.d - q.M - 60) / 48); if (H[k] < t) H[k] += (t - H[k]) * w; }
    }
  }
}
const lerp1 = (a, b, t) => a + (b - a) * t;
const inPortal = (x, z, m = 4) => { if (W.jz) for (const q of PORTALS) { const c = portalLocal(q, x, z); if (c.d > 0 && c.d < q.M + 15 && Math.abs(c.l) < connHW(q, c.d) + m) return true; } return false; };
// height under a wheel on the approach road, or null
function connAt(x, z, loc) { for (const q of PORTALS) { const dx = x - q.x0, dz = z - q.z0; if (dx * dx + dz * dz > 26000) continue; const d = dx * q.tx + dz * q.tz, l = Math.abs(dx * q.tz - dz * q.tx); if (d < 0 || d > q.M + 30) continue; const hw = connHW(q, d); if (l > hw + 1.3) continue; GR.h = connH(q, d, loc) - (l > hw ? (l - hw) * .1 : 0); GR.grip = l > hw ? .78 : 1; GR.kind = l > hw ? 1 : 0; return GR; } return null; }

// ---------------------------------------------------------------- the tube as a road
function buildTube() {
  const n = TUN.L / 4 + TUN.PAD * 2; TUN.S0 = TUN.PAD * 4;
  TUN.R = PORTALS.map((q, fr) => { const R = new Float32Array(n * 7), sg = fr ? -1 : 1; for (let i = 0; i < n; i++) { const s = i * 4 - TUN.S0, d = fr ? TUN.L - s : s; R.set([q.mx + q.tx * d, q.y0, q.mz + q.tz * d, q.tx * sg, q.tz * sg, 0, 0], i * 7); } return { road: R, n, step: 4, len: n * 4, flag: new Uint8Array(n), hash: new Map(), vc: [], stationAt: new Map(), line: new Float32Array(n), lineK: new Float32Array(n) }; });
  TUN.lap = {}; for (const k in TUN.R[0]) TUN.lap[k] = W[k]; TUN.lap.vc = W.vc || (W.vc = new Array(W.n * 2));
}
function tubeSet(on, fr = 0) { TUN.on = on; TUN.fr = fr; Object.assign(W, on ? TUN.R[fr] : TUN.lap); }
function tubeLocate(x, z) { const q = PORTALS[TUN.fr], dx = x - q.mx, dz = z - q.mz, d = dx * q.tx + dz * q.tz, l = dx * q.tz - dz * q.tx, s = (TUN.fr ? TUN.L - d : d) + TUN.S0, u = clamp(s / 4, 0, W.n - 1.001), i = Math.floor(u); return { i, f: u - i, off: TUN.fr ? -l : l, s: clamp(s, 0, W.len - .01) }; }
function tubeGround(x, z) { const q = PORTALS[TUN.fr], l = Math.abs((x - q.mx) * q.tz - (z - q.mz) * q.tx); GR.h = q.y0 + (l > TUN.HW ? .10 : 0); GR.grip = l > TUN.HW ? .8 : 1; GR.kind = l > TUN.HW ? 1 : 0; return GR; }
function tubeWalls(r, hitAt) {
  const p = roadAt(r.loc.i, 0), v = r.v; r.corners(_c);
  for (let k = 0; k < 8; k += 2) { const off = (_c[k] - p.x) * p.tz - (_c[k + 1] - p.z) * p.tx, sd = off > 0 ? 1 : -1, d = Math.abs(off) - TUN.WALL; if (d <= 0) continue; const nx = -sd * p.tz, nz = sd * p.tx, q = hitAt(_c[k], _c[k + 1], nx, nz, d, .2, .14); r.corners(_c); if (q > 0) { r.scrape = Math.max(r.scrape || 0, Math.min(1, Math.abs(v.vx) / 20)); const al = Math.atan2(Math.sin(Math.atan2(p.tx, p.tz) - v.yaw), Math.cos(Math.atan2(p.tx, p.tz) - v.yaw)); if (Math.abs(al) < .5) v.r += al * .22; } }
}

// ---------------------------------------------------------------- meshes
const TUBE_FS = /* glsl */`
uniform sampler2D uAsph;varying vec3 vL;varying vec3 vN;varying float vK;
float bx(float x,float w){float a=max(fwidth(x),1e-5);float p=floor(x-a*.5)*w+min(fract(x-a*.5),w),q=floor(x+a*.5)*w+min(fract(x+a*.5),w);return clamp((q-p)/a,0.,1.);}
float ln(float x,float c,float w){float a=fwidth(x)*.75+.004;return smoothstep(w+a,w-a,abs(x-c));}
void main(){float X=vL.x,Y=vL.y,S=vL.z,aX=abs(X);vec3 n=normalize(vN),tv=uCam-vWP;float dC=length(tv);vec3 V=tv/dC;vec3 l=tnL(vWP);float md=.84+.16*cos(S*.7853982)*smoothstep(4.,1.,fwidth(S));vec3 alb,em=vec3(0.),sp=vec3(0.);float k;
 if(vK<.5){
  vec2 P=vec2(X,S);vec3 t=texture2D(uAsph,P*.19).rgb;float t2=texture2D(uAsph,P.yx*.043+.37).r,a=mix(t.r,t2,.25),mid=vnoise(P*vec2(1.4,.12)+9.);alb=vec3(a*a)*vec3(.52,.51,.50)*(.86+.3*mid);
  float wt=exp(-pow((abs(abs(aX-4.05)-2.)-.78)*2.4,2.));alb*=1.-.24*wt;alb=mix(alb,vec3(.010),.6*bx(S/40.,.0012));
  float m=ln(X,.14,.065)+ln(X,-.14,.065)+ln(aX,7.72,.10)+ln(aX,4.05,.075)*bx(S/18.,.3333);alb=mix(alb,vec3(.66,.65,.60),clamp(m*(.75+.25*mid),0.,1.));
  k=.66*md;vec3 r=reflect(-V,normalize(n+vec3(t.g-.5,0.,t.b-.5)*.10));float F=.035+.55*pow(1.-max(dot(n,V),0.),4.);sp=tnEnv(l,r,.38)*F*(.7+.5*wt);
 }else if(vK<1.5){
  float up=smoothstep(3.05,3.2,Y);float gn=vnoise(vec2(S*.5,Y*1.7))*.5+vnoise(vec2(S*2.3,Y*.6+4.))*.5;
  float jt=bx(S/3.+.004,.008)+ln(Y,1.55,.012);vec3 pan=vec3(.66,.63,.56)*(.88+.18*vnoise(vec2(floor(S/3.)*7.1,floor(Y/1.55)*3.7)));pan*=1.-.55*clamp(jt,0.,1.);pan=mix(pan,vec3(.80,.30,.05),smoothstep(.02,.0,abs(Y-2.62)-.13));pan=mix(pan,vec3(.86,.85,.80),smoothstep(.02,.0,abs(Y-2.36)-.045));pan*=mix(.42,1.,smoothstep(.0,1.1,Y+gn*.35-.1));
  float rf=ln(Y,.82,.055)*bx(S/12.+.006,.012);em+=rf*(vec3(1.,.55,.12)*.5+headlight(vWP,normalize(uHP-vWP)));
  vec3 co=vec3(.27,.26,.245)*(.72+.5*gn);co*=1.-.5*bx(S/24.+.004,.008);co=mix(co,vec3(.05),ln(Y,4.05,.10)*.8);
  alb=mix(pan,co,up);
  {float q=mod(S,300.)-150.,dx=abs(q);float dr=step(0.,X)*smoothstep(.03,-.03,max(dx-.62,abs(Y-1.1)-1.08));float fr=step(0.,X)*smoothstep(.03,-.03,max(dx-.80,abs(Y-1.15)-1.25))-dr;alb=mix(alb,vec3(.05,.26,.13),dr);em+=uTC*fr*vec3(.15,1.25,.45)*step(dC,260.);}
  float lz=bx(S/8.+.1625,.325),lx=ln(aX,3.4,.17);em+=uTC*lx*lz*vec3(1.05,1.,.94)*13.*step(6.,Y);
  float cg=exp(-pow((aX-3.4)*1.1,2.))*step(5.,Y);k=mix(.40+.20*exp(-pow((Y-3.4)*.45,2.)),.17+.55*cg*(.6+.4*lz),up)*mix(md,1.,.4);
  if(Y<3.1){vec3 r=reflect(-V,n);float F=.035+.26*pow(1.-max(dot(n,V),0.),5.);sp=tnEnv(l,r,.30)*F*(1.-up);}
 }else{alb=vec3(.42,.41,.38)*(.8+.3*vnoise(vec2(S*.8,Y*9.+X)));float st=bx(S/4.,.5);alb=mix(alb,mix(vec3(.55,.50,.42),vec3(.05),st),step(Y,.165)*0.);k=.55*md;}
 vec3 c=alb*(uTC*k+uAmbU*.55*exp(-max(l.z,0.)*.09)+headlight(vWP,n)+brakeGlow(vWP))+em+sp;
 gl_FragColor=vec4(mix(c,uTZ,1.-exp(-dC/uTH)),1.);}`;
function makeTunnel(scene, T) {
  buildTube(); const grp = TUN.grp = new THREE.Group(); grp.matrixAutoUpdate = false; scene.add(grp);
  // cross-section, swept over a window that follows the camera
  const arch = [[8.6, .0, 1], [8.6, 1.1, 1], [8.6, 3.12, 1], [8.42, 4.1, 1], [7.7, 5.1, 1], [6.5, 5.95, 1], [4.9, 6.5, 1], [2.6, 6.82, 1], [0, 6.92, 1]], prof = [[-8.6, .16, -8.2, .16, 0, 1, 2], [-8.2, .16, -8.2, 0, 1, 0, 2], [-8.2, 0, 8.2, 0, 0, 1, 0], [8.2, 0, 8.2, .16, -1, 0, 2], [8.2, .16, 8.6, .16, 0, 1, 2]];
  const nr = j => { const a = arch[Math.max(j - 1, 0)], b = arch[Math.min(j + 1, 8)]; if (j < 2) return [-1, 0]; const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return j === 8 ? [0, -1] : [-y / l, x / l]; };
  const Z = []; for (let z = -240; z < -40; z += 40) Z.push(z); for (let z = -40; z < 240; z += 20) Z.push(z); for (let z = 240; z < 800; z += 80) Z.push(z); for (let z = 800; z <= 2400; z += 200) Z.push(z); TUN.Z1 = 2400;
  const Po = [], No = [], Ka = [], Ix = []; const strip = (x0, y0, n0, x1, y1, n1, k) => { const o = Po.length / 3; for (const z of Z) { Po.push(x0, y0, z, x1, y1, z); No.push(n0[0], n0[1], 0, n1[0], n1[1], 0); Ka.push(k, k); } for (let i = 0; i < Z.length - 1; i++) { const a = o + i * 2; Ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } };
  for (const [a, b, c, d, nx, ny, k] of prof) strip(a, b, [nx, ny], c, d, [nx, ny], k); for (const s of [1, -1]) for (let j = 0; j < 8; j++) { const a = arch[j], b = arch[j + 1], n0 = nr(j), n1 = nr(j + 1); strip(a[0] * s, a[1], [n0[0] * s, n0[1]], b[0] * s, b[1], [n1[0] * s, n1[1]], 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Po, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(No, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(Ka, 1)); g.setIndex(Ix);
  TUN.s0 = { value: 0 }; const tube = TUN.tube = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, uAsph: { value: T.asphalt }, uS0: TUN.s0 }, side: THREE.DoubleSide,
    vertexShader: 'attribute float part;uniform float uS0;uniform vec4 uTL;varying vec3 vWP,vL,vN;varying float vK;void main(){float z=clamp(position.z,-uS0,uTL.y-uS0);vL=vec3(position.xy,z+uS0);vK=part;vN=mat3(modelMatrix)*normal;vec4 p=vec4(position.xy,z,1.);vWP=(modelMatrix*p).xyz;gl_Position=projectionMatrix*modelViewMatrix*p;}', fragmentShader: GLSL_COMMON + TUBE_FS })); tube.frustumCulled = false; grp.add(tube);
  const cap = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(17.4, 7.1).translate(0, 3.5, 0), new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Vector3() } }, side: THREE.DoubleSide, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}' })); m.frustumCulled = false; grp.add(m); return m; }; TUN.caps = [cap(), cap()];
  // jet fans under the ceiling
  { const f = new THREE.CylinderGeometry(.52, .52, 3.4, 14, 1, true).rotateX(Math.PI / 2), e = new THREE.CylinderGeometry(.44, .44, 3.2, 14).rotateX(Math.PI / 2), P = [], N = [], C = [], I = []; for (const [q, c] of [[f, .55], [e, .03]]) for (const x of [-.75, .75]) { const o = P.length / 3, p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < p.count; i++) { P.push(p.getX(i) + x, p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c, c, c); } for (let i = 0; i < q.index.count; i++) I.push(q.index.getX(i) + o); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.setIndex(I);
    const m = TUN.fans = new THREE.InstancedMesh(G, patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { lambert: 1, key: 'fan' }), 12); m.frustumCulled = false; grp.add(m); TUN.fanAt = -1; }
  makeTubeSigns(grp); makePortals(scene, T);
}
function quadList() { const q = { P: [], N: [], U: [], I: [] }; q.add = (x, y, z, a, w, h, u0, v0, u1, v1) => { const o = q.P.length / 3, c = Math.cos(a), s = Math.sin(a); for (const [p, r] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.P.push(x + p * w / 2 * c, y + r * h / 2, z - p * w / 2 * s); q.N.push(s, 0, c); q.U.push(p < 0 ? u0 : u1, r < 0 ? v0 : v1); } q.I.push(o, o + 1, o + 2, o, o + 2, o + 3); }; q.geo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.U, 2)); g.setIndex(q.I); return g; }; return q; }
const signMat = map => patch(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), { lambert: 1, key: 'tsign', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(uTC*gTn*.75+vec3(.05+.35*uNight)*(1.-gTn));' });
function makeTubeSigns(grp) {
  const F = '"Sofia Sans Extra Condensed",sans-serif', tex = canvasTex(1024, 1024, g => { g.textAlign = 'center'; g.textBaseline = 'middle';
    // rows 0-5: escape distances for every 600 m mark; rows 6-7: overhead boards
    for (let k = 1; k <= 11; k++) { const x = (k - 1) % 2 * 512, y = Math.floor((k - 1) / 2) * 128; g.fillStyle = '#0b7a3c'; g.fillRect(x, y, 512, 128); g.strokeStyle = '#eafff2'; g.lineWidth = 6; g.strokeRect(x + 8, y + 8, 496, 112); g.fillStyle = '#eafff2'; g.font = '700 78px ' + F; g.fillText(k * 600 + ' м', x + 150, y + 68); g.fillText((7200 - k * 600) + ' м', x + 362, y + 68); g.beginPath(); g.moveTo(x + 22, y + 64); g.lineTo(x + 50, y + 42); g.lineTo(x + 50, y + 86); g.fill(); g.beginPath(); g.moveTo(x + 490, y + 64); g.lineTo(x + 462, y + 42); g.lineTo(x + 462, y + 86); g.fill(); }
    [['ВЫЕЗД 1000 м', 768, '120'], ['ВЫЕЗД 500 м', 896, '80']].forEach(([t, y, v]) => { g.fillStyle = '#123a7c'; g.fillRect(0, y, 1024, 128); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(8, y + 8, 1008, 112); g.fillStyle = '#fff'; g.font = 'italic 800 100px ' + F; g.fillText(t, 420, y + 70); g.fillStyle = '#d11f2e'; g.beginPath(); g.arc(900, y + 64, 54, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(900, y + 64, 41, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = '800 58px ' + F; g.fillText(v, 900, y + 69); }); });
  const q = quadList(), L = TUN.L; for (let k = 1; k <= 11; k++) { const u = (k - 1) % 2 * .5, v = 1 - Math.floor((k - 1) / 2) / 8, m = 12 - k, um = (m - 1) % 2 * .5, vm = 1 - Math.floor((m - 1) / 2) / 8; q.add(8.52, 1.95, k * 600 + 4, -Math.PI / 2, 2.6, .65, u, v - .125, u + .5, v); q.add(-8.52, 1.95, k * 600 + 4, Math.PI / 2, 2.6, .65, um, vm - .125, um + .5, vm); }
  [[1000, .125], [500, 0]].forEach(([d, v]) => { q.add(-4.1, 5.35, L - d, Math.PI, 6.4, .8, 0, v, 1, v + .125); q.add(4.1, 5.35, d, 0, 6.4, .8, 0, v, 1, v + .125); });
  const m = new THREE.Mesh(q.geo(), signMat(tex)); m.frustumCulled = false; grp.add(m);
}
function makePortals(scene, T) {
  const face = canvasTex(1024, 512, g => { const F = '"Sofia Sans Extra Condensed",sans-serif'; g.fillStyle = '#123a7c'; g.fillRect(0, 0, 1024, 256); g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(12, 12, 1000, 232); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 800 170px ' + F; g.fillText('ТОННЕЛЬ 7,2 км', 512, 136);
    g.fillStyle = '#123a7c'; g.fillRect(0, 256, 512, 256); g.strokeRect(12, 268, 488, 232); g.fillStyle = '#fff'; g.font = '800 104px ' + F; g.fillText('ТОННЕЛЬ', 300, 348); g.font = '700 84px ' + F; g.fillText('прямо 7,2 км', 296, 440); g.beginPath(); g.moveTo(80, 300); g.lineTo(122, 366); g.lineTo(94, 366); g.lineTo(94, 470); g.lineTo(66, 470); g.lineTo(66, 366); g.lineTo(38, 366); g.fill();
    for (let i = -8; i < 20; i++) { g.fillStyle = i % 2 ? '#f2f2ee' : '#d2232a'; g.beginPath(); g.moveTo(512 + i * 64, 512); g.lineTo(576 + i * 64, 512); g.lineTo(704 + i * 64, 384); g.lineTo(640 + i * 64, 384); g.fill(); } g.fillStyle = '#d2232a'; g.fillRect(512, 256, 512, 128); g.fillStyle = '#fff'; g.font = '800 96px ' + F; g.fillText('ЗАКРЫТО', 768, 324); });
  const q = quadList(), gate = quadList(), conn = [], walls = [], post = []; TUN.gates = [];
  for (const p of PORTALS) {
    const yaw = Math.atan2(p.tx, p.tz), at = (d, l) => [p.x0 + p.tx * d + p.tz * l, p.z0 + p.tz * d - p.tx * l];
    // approach road: shares the asphalt material of the lap
    { const P = [], Rd = [], Rt = [], I = [], D = []; for (let d = 10; d < p.M; d += 4) D.push(d); D.push(p.M + .5); D.forEach((d, r) => { const hw = connHW(p, d), XS = [-hw - 1.1, -hw, -hw / 2, 0, hw / 2, hw, hw + 1.1]; XS.forEach((l, k) => { const [x, z] = at(d, l), lo = locate(x, z, p.i), on = Math.abs(lo.off) < RW + .25, ed = k === 0 || k === 6; P.push(x, connH(p, d, lo) + (on ? -.05 : ed ? -.16 : .012), z); Rd.push(ed ? Math.sign(l) * 6.6 : l * 5.6 / hw, d + 3, 0, 0); Rt.push(p.tz, 0, -p.tx); if (r && k) { const a = (r - 1) * 7 + k - 1; I.push(a, a + 7, a + 1, a + 1, a + 7, a + 8); } }); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('rd', new THREE.Float32BufferAttribute(Rd, 4)); g.setAttribute('rt', new THREE.Float32BufferAttribute(Rt, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, W.roadMat); m.receiveShadow = true; scene.add(m); }
    // headwall with the tube opening and a projecting collar
    const open = o => { const h = new THREE.Path(), A = [[8.6, -.6], [8.6, 3.12], [8.42, 4.1], [7.7, 5.1], [6.5, 5.95], [4.9, 6.5], [2.6, 6.82], [0, 6.92]].map(([x, y]) => [x + (x > .1 ? o : 0), y > 0 ? y + o * (y > 3 ? 1 : 0) : y]); A.forEach(([x, y], i) => i ? h.lineTo(x, y) : h.moveTo(x, y)); A.slice(0, -1).reverse().forEach(([x, y]) => h.lineTo(-x, y)); h.closePath(); return h; };
    const M = new THREE.Matrix4().makeBasis(v3(p.tz, 0, -p.tx), v3(0, 1, 0), v3(p.tx, 0, p.tz)).setPosition(p.mx, p.y0, p.mz); const wall = new THREE.Shape(); [[-22, -3], [22, -3], [22, 8.6], [13, 10.9], [-13, 10.9], [-22, 8.6]].forEach(([x, y], i) => i ? wall.lineTo(x, y) : wall.moveTo(x, y)); wall.holes.push(open(0)); const w = new THREE.ExtrudeGeometry(wall, { depth: 1.3, bevelEnabled: false }).translate(0, 0, -.6).applyMatrix4(M); const col = new THREE.Shape(open(.55).getPoints()); col.holes.push(open(0)); const c = new THREE.ExtrudeGeometry(col, { depth: 1.5, bevelEnabled: false }).translate(0, 0, -2.0).applyMatrix4(M); for (const g of [w, c]) { const m = new THREE.Mesh(g, W.concMat); m.castShadow = m.receiveShadow = true; scene.add(m); }
    q.add(p.mx - p.tx * .72, p.y0 + 8.75, p.mz - p.tz * .72, yaw + Math.PI, 7.6, 1.9, 0, .5, 1, 1);
    // board on the lap before the turn-off
    { const i = p.i - p.dir * 24, o = roadAt(i, 0), sd = p.sd, off = sd * 8.3, x = o.x + o.tz * off, z = o.z - o.tx * off, y = verge(wrapI(i), sd)[0], a = Math.atan2(-p.dir * o.tx, -p.dir * o.tz); q.add(x, y + 2.5, z, a, 2.9, 1.45, 0, 0, .5, .5); post.push([x, y + 1.1, z, .09, 2.8, .09, a, .5, .5, .5]); W.treeCol.set(cellKey([x, z]), (W.treeCol.get(cellKey([x, z])) || []).concat([x, z, .15])); }
    // barrier for the modes in which the tunnel is closed
    { const g = quadList(), y = p.y0; g.add(p.mx - p.tx * 1.2, y + .95, p.mz - p.tz * 1.2, yaw + Math.PI, 16.8, .42, .5, 0, 1.0, .25); g.add(p.mx - p.tx * 1.25, y + 1.9, p.mz - p.tz * 1.25, yaw + Math.PI, 3.4, .85, .5, .25, 1, .5); TUN.gates.push(g); }
    const h = (l, hx) => { const [x, z] = at(p.M, l); return [x, z, yaw, -1, 0, p.y0, hx, .8]; }; W.houses.push(h(15.4, 6.7), h(-15.4, 6.7)); p.gate = h(0, 9);
  }
  const mt = signMat(face), m = new THREE.Mesh(q.geo(), mt); scene.add(m); const pm = new THREE.Mesh(boxes(post), patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { lambert: 1, key: 'vc' })); pm.castShadow = true; scene.add(pm);
  TUN.gateM = TUN.gates.map(g => { const e = new THREE.Mesh(g.geo(), mt); e.visible = false; scene.add(e); return e; });
}
function tubeGate(closed) { for (const p of PORTALS) { const k = W.houses.indexOf(p.gate); if (closed && k < 0) W.houses.push(p.gate); if (!closed && k >= 0) W.houses.splice(k, 1); } TUN.gateM.forEach(m => m.visible = closed); }

// ---------------------------------------------------------------- driving through
function tubeEnter(fr) { tubeSet(1, fr); P.loc = locate(P.v.x, P.v.z, -1); P.lastS = P.loc.s; P.v.wet = 0; TUN.vm = 0; TUN.b0 = S.tun[S.car] || 0; trafSetup(); }
function tubeLeave() { tubeSet(0); P.loc = locate(P.v.x, P.v.z, -1); P.lastS = P.loc.s; P.v.wet = MOODS[S.mood].wet; trafSetup(260); tubeRecord(1); }
function tubeRecord(show) { const v = Math.floor(TUN.vm); if (v < 60) return; const b = S.tun[S.car] || 0; if (v > b) { S.tun[S.car] = v; save(); } if (show) say(v + ' км/ч', v > TUN.b0 ? 'Новый рекорд тоннеля' : 'Максимум в тоннеле, рекорд ' + b, 3200); }
// rigid move of the car from one placement of the tube to the other
function tubeFlip() {
  const v = P.v, a = PORTALS[TUN.fr], l = P.loc, y0 = Math.atan2(a.tx, a.tz) + (TUN.fr ? Math.PI : 0), s = l.s - TUN.S0, off = l.off, fr = 1 - TUN.fr; tubeSet(1, fr); const b = PORTALS[fr], y1 = Math.atan2(b.tx, b.tz) + (fr ? Math.PI : 0), d = fr ? TUN.L - s : s, lo = fr ? -off : off, dy = b.y0 - a.y0, da = Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0));
  v.x = b.mx + b.tx * d + b.tz * lo; v.z = b.mz + b.tz * d - b.tx * lo; v.y += dy; v.yaw += da; for (const w of v.W) w.h += dy; P.loc = locate(v.x, v.z, -1); P.lastS = P.loc.s; cYaw += da; CM.y += dy; for (const p of smoke.p) p.l = 0; skids.last = [null, null, null, null]; traffic.update(0, P);
}
function tubeTick(dt) {
  if (G.mode !== 'free') return; const v = P.v;
  if (!TUN.on) { PORTALS.forEach((q, k) => { if (TUN.on) return; const c = portalLocal(q, v.x, v.z); if (c.d > q.M + 2 && c.d < q.M + 60 && Math.abs(c.l) < 10 && v.y < q.y0 + 4) tubeEnter(k); }); return; }
  const s = P.loc.s - TUN.S0, h = TUN.fr ? TUN.L - s : s; if (h < -3 || h > TUN.L + 3) return tubeLeave(); if (h > TUN.L / 2 + 8) tubeFlip();
  if (P.kmh > TUN.vm) TUN.vm = P.kmh; TUN.recT = (TUN.recT || 0) - dt; if (TUN.recT <= 0) { TUN.recT = 5; tubeRecord(0); }
}
// metres to the exit ahead of the car
const tubeAhead = () => { const s = P.loc.s - TUN.S0, p = roadAt(P.loc.i, 0); return Math.cos(P.v.yaw - Math.atan2(p.tx, p.tz)) >= 0 ? TUN.L - s : s; };
// position for the maps: inside the tube the marker runs along the dashed line between the portals
function mapXZ() { if (!TUN.on) return [P.v.x, P.v.z]; const k = clamp((P.loc.s - TUN.S0) / TUN.L, 0, 1), [a, b] = PORTALS; return [lerp1(a.mx, b.mx, k), lerp1(a.mz, b.mz, k)]; }
const TUBE_EXP = { day: 1.75, set: 1.6, night: 1.0, rain: 1.35 };
// light, haze and visibility for the current camera position; returns the exposure factor
function tubeView(cam) {
  const M = W.mood, c = cam.position, dist = q => { const l = portalLocal(q, c.x, c.z); return l.d - q.M; }; let fr = TUN.fr; if (!TUN.on) { const e = PORTALS.map(q => (q.mx - c.x) ** 2 + (q.mz - c.z) ** 2); fr = e[0] < e[1] ? 0 : 1; }
  const q = PORTALS[fr], h = dist(q), near = Math.hypot(q.mx - c.x, q.mz - c.z), inside = TUN.on && h > .3; TUN.grp.visible = TUN.on || near < 900; const deep = TUN.on && h > 620 && h < TUN.L - 620;
  if (deep !== TUN.deep) { TUN.deep = deep; deep ? cam.layers.disable(1) : cam.layers.enable(1); }
  const mul = TUBE_EXP[S.mood], k = 1.02 / (M.exp * mul); U.uTC.value.set(1, .86, .66).multiplyScalar(k); U.uTZ.value.set(1, .82, .60).multiplyScalar(k * .15); U.uTF.value.set(q.mx, q.mz, q.tx, q.tz); U.uTL.value.set(q.y0, TUN.L, TUN.grp.visible ? 1 : 0, inside ? 1 : 0);
  if (TUN.grp.visible) {
    const sg = fr ? -1 : 1, G4 = TUN.grp.matrix; G4.makeBasis(v3(q.tz * sg, 0, -q.tx * sg), v3(0, 1, 0), v3(q.tx * sg, 0, q.tz * sg)); const o = fr ? TUN.L : 0; G4.setPosition(q.mx + q.tx * o, q.y0, q.mz + q.tz * o); TUN.grp.matrixWorldNeedsUpdate = true;
    const s = fr ? TUN.L - h : h, fw = camDir.x * q.tx * sg + camDir.z * q.tz * sg >= 0, s0 = Math.floor(clamp(s, 0, TUN.L) / 40) * 40; TUN.s0.value = s0; TUN.tube.position.z = s0; TUN.tube.scale.z = 1; TUN.flipZ(fw);
    const lo = Math.max(0, s0 - (fw ? 240 : TUN.Z1)), hi = Math.min(TUN.L, s0 + (fw ? TUN.Z1 : 240)), am = U.uAmbU.value; [[lo, 0, 0], [hi, TUN.L, 1]].forEach(([z, e, i]) => { const cp = TUN.caps[i], at = z === e, d = Math.abs(z - s), f = Math.exp(-d / U.uTH.value), real = at && (fr === i) && !deep; cp.visible = !real; cp.position.z = z; const u = cp.material.uniforms.c.value.copy(U.uTZ.value); if (at) u.lerp(v3(am.r, am.g, am.b).multiplyScalar(1.6), f); });
    const fa = Math.floor(s / 160); if (fa !== TUN.fanAt || fw !== TUN.fanF) { TUN.fanAt = fa; TUN.fanF = fw; const m = new THREE.Matrix4(); for (let i = 0; i < 12; i++) { const z = (fa + (fw ? i - 2 : 2 - i)) * 160 + 80; m.makeTranslation(0, 5.95, z); if (z < 40 || z > TUN.L - 40) m.makeScale(0, 0, 0); TUN.fans.setMatrixAt(i, m); } TUN.fans.instanceMatrix.needsUpdate = true; }
  }
  return inside ? lerp1(1, mul, sm01(h / 26)) : 1;
}
// the long side of the swept window always lies ahead of the camera
TUN.flipZ = fw => { if (TUN.fw === fw) return; TUN.fw = fw; const p = TUN.tube.geometry.attributes.position, z = TUN.z0 || (TUN.z0 = Float32Array.from({ length: p.count }, (_, i) => p.getZ(i))); for (let i = 0; i < p.count; i++) p.setZ(i, fw ? z[i] : -z[i]); p.needsUpdate = true; };
