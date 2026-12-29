// Terrain, road, water, forest, village and sky. Geometry comes from world.bin (baked track + heights).
const RW = 5.6, SHOULDER = 7.2;   // asphalt half width, shoulder edge
const W = {};
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

async function fetchBuf(url, on) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  if (!r.body || !on) return r.arrayBuffer();
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; on(value.length); }
  const o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o.buffer;
}
const b64 = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < a.length; i++) a[i] = t.charCodeAt(i); return a; };
async function fetchData(url, on) { return JSON.parse(new TextDecoder().decode(await fetchBuf(url, on))); }
function loadTex(url, { srgb = false, repeat = false, aniso = 1, mip = true } = {}) {
  return new Promise((ok, no) => new THREE.TextureLoader().load(url, t => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; ok(t);
  }, undefined, () => no(new Error('texture ' + url))));
}

function parseWorld(meta, buf) {
  Object.assign(W, meta); let o = 0; const cut = (T, i) => { const a = new T(buf, o, meta.sizes[i] / T.BYTES_PER_ELEMENT); o += Math.ceil(meta.sizes[i] / 4) * 4; return a; };
  W.road = cut(Float32Array, 0); const hb = cut(Uint16Array, 1); W.ring = cut(Int16Array, 2); W.tb = cut(Uint16Array, 3); W.flag = cut(Uint8Array, 4);
  W.H = new Float32Array(hb.length); for (let i = 0; i < hb.length; i++) W.H[i] = hb[i] / 60 - 40;
  makePads();
  // spatial hash for road lookup
  W.hash = new Map(); for (let i = 0; i < W.n; i++) { const k = (Math.floor(W.road[i * 7] / 32) + 200) * 1000 + Math.floor(W.road[i * 7 + 2] / 32) + 200; let a = W.hash.get(k); if (!a) W.hash.set(k, a = []); a.push(i); }
  initPortals(); portalPads();
}
// three stations round the lap: first road sample, side (+1 left of travel), length in samples
const STATIONS = [{ i: 324, sd: 1 }, { i: 1056, sd: -1 }, { i: 1800, sd: 1 }], PADN = 12, PADW = 23.4;
function makePads() {
  const { G, CS, HALF, H } = W; W.stationAt = new Map();
  for (const S of STATIONS) {
    const m = roadAt(S.i + PADN / 2, 0); Object.assign(S, { x: m.x, z: m.z, tx: m.tx, tz: m.tz, yaw: Math.atan2(m.tx, m.tz), s: (S.i + PADN / 2) * W.step, L: PADN * W.step / 2 });
    for (let k = -3; k <= PADN + 3; k++) { W.flag[wrapI(S.i + k)] &= S.sd > 0 ? ~2 : ~4; if (k >= 0 && k < PADN) W.stationAt.set(wrapI(S.i + k), S); }
    const c0 = Math.round((m.x + HALF) / CS), c1 = Math.round((m.z + HALF) / CS), R = Math.ceil(66 / CS);
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
      const gi = c0 + a, gj = c1 + b; if (gi < 0 || gj < 0 || gi >= G || gj >= G) continue; const x = gi * CS - HALF, z = gj * CS - HALF; let bi = 0, bd = 1e9;
      for (let k = -9; k <= PADN + 9; k++) { const o = wrapI(S.i + k) * 7, d = (W.road[o] - x) ** 2 + (W.road[o + 2] - z) ** 2; if (d < bd) { bd = d; bi = k; } }
      const o = wrapI(S.i + bi) * 7, q = W.road, d = ((x - q[o]) * q[o + 4] - (z - q[o + 2]) * q[o + 3]) * S.sd; if (d < 4.6) continue; const out = Math.max(0, -bi, bi - PADN) * W.step, la = Math.max(0, d - PADW - 4); const w = Math.max(0, 1 - Math.max(0, out - 5) / 18) * Math.max(0, 1 - la / 18), ww = w * w * (3 - 2 * w);
      const e = q[o + 1] - q[o + 6] * S.sd * RW - .16, k = gj * G + gi; H[k] += (e - H[k]) * ww;
    }
  }
}
// metres along the forecourt and away from the road centre line, or null when far away
function stationLocal(x, z) { for (const S of STATIONS) { const dx = x - S.x, dz = z - S.z; if (dx * dx + dz * dz > 3600) continue; return { S, a: dx * S.tx + dz * S.tz, d: (dx * S.tz - dz * S.tx) * S.sd }; } return null; }
const inStation = (x, z, m = 3) => { const q = stationLocal(x, z); return !!q && Math.abs(q.a) < q.S.L + m && q.d > 4 && q.d < PADW + m || inPortal(x, z, m); };
const wrapI = i => ((i % W.n) + W.n) % W.n;
function hAt(x, z) {
  const { G, CS, HALF, H } = W; let u = clamp((x + HALF) / CS, 0, G - 1.001), v = clamp((z + HALF) / CS, 0, G - 1.001);
  const i = Math.floor(u), j = Math.floor(v); u -= i; v -= j; const k = j * G + i;
  return u + v <= 1 ? H[k] + (H[k + 1] - H[k]) * u + (H[k + G] - H[k]) * v : H[k + G + 1] + (H[k + G] - H[k + G + 1]) * (1 - u) + (H[k + 1] - H[k + G + 1]) * (1 - v);
}
// nearest road sample: returns {i, f, off} with off > 0 on the left of travel
function locate(x, z, hint) {
  if (TUN.on) return tubeLocate(x, z); if (CTY.on) return cityLoc(x, z);
  const R = W.road; let bi = -1, bd = 1e18;
  if (hint >= 0) { for (let k = -14; k <= 14; k++) { const i = wrapI(hint + k), d = (R[i * 7] - x) ** 2 + (R[i * 7 + 2] - z) ** 2; if (d < bd) { bd = d; bi = i; } } if (bd > 3600) bi = -1; }
  if (bi < 0) { bd = 1e18; const cx = Math.floor(x / 32), cz = Math.floor(z / 32); for (let r = 0; r <= 14; r++) { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const h = W.hash.get((cx + a + 200) * 1000 + cz + b + 200); if (h) for (const i of h) { const d = (R[i * 7] - x) ** 2 + (R[i * 7 + 2] - z) ** 2; if (d < bd) { bd = d; bi = i; } } } if (bi >= 0 && bd < (r * 32) ** 2) break; } }
  if (bi < 0) return null;
  const o = bi * 7, dx = x - R[o], dz = z - R[o + 2], f = (dx * R[o + 3] + dz * R[o + 4]) / W.step;
  return { i: f < 0 ? wrapI(bi - 1) : bi, f: f < 0 ? f + 1 : f, off: dx * R[o + 4] - dz * R[o + 3], s: (bi + f) * W.step };
}
function roadAt(i, f) { const R = W.road, a = wrapI(i) * 7, b = wrapI(i + 1) * 7, m = k => R[a + k] + (R[b + k] - R[a + k]) * f; return { x: m(0), y: m(1), z: m(2), tx: m(3), tz: m(4), k: m(5), bank: m(6) }; }
function roadS(s) { const q = ((s % W.len) + W.len) % W.len / W.step, i = Math.floor(q); return roadAt(i, q - i); }
// cross-section shared by mesh and physics. Returns heights at offsets SHOULDER, 12.5 and 19 on one side
function verge(i, sd) { const o = wrapI(i) * 7, R = W.road, e = R[o + 1] - R[o + 6] * sd * RW - .10, g = d => hAt(R[o] + R[o + 4] * sd * d, R[o + 2] - R[o + 3] * sd * d); if (W.flag[wrapI(i)] & 1) return [e, e, e]; const st = W.stationAt.get(wrapI(i)); if (st && st.sd === sd || W.jz && W.jz.get(wrapI(i)) === sd) return [e - .05, e - .05, e - .05]; const m = Math.max(g(12.5) + .07, e - .6); return [e, Math.min(m, e + 5), g(19) - .35]; }
const _vg = [0, 0, 0]; const vergeC = (i, sd) => { const c = W.vc || (W.vc = new Array(W.n * 2)), k = i * 2 + (sd > 0 ? 1 : 0); return c[k] || (c[k] = verge(i, sd)); };
const GR = { h: 0, grip: 1, kind: 0 };
function ground(x, z, loc) {
  if (TUN.on) return tubeGround(x, z); if (CTY.on) return cityGround();
  const t = hAt(x, z); if (!loc) { GR.h = t; GR.grip = .55; GR.kind = 2; return GR; }
  const p = roadAt(loc.i, loc.f), a = Math.abs(loc.off), sd = loc.off > 0 ? 1 : -1; const plane = p.y - p.bank * loc.off;
  if (a <= RW) { GR.h = plane; GR.grip = 1; GR.kind = 0; return GR; }
  if (a < 48 && W.jz) { const c = connAt(x, z, loc); if (c) return c; }
  if (a < PADW) { const S = W.stationAt.get(loc.i); if (S && S.sd === sd) { GR.h = p.y - p.bank * sd * RW; GR.grip = 1; GR.kind = 0; return GR; } }
  const va = vergeC(loc.i, sd), vb = vergeC(wrapI(loc.i + 1), sd), f = loc.f, v = _vg; v[0] = va[0] + (vb[0] - va[0]) * f; v[1] = va[1] + (vb[1] - va[1]) * f; v[2] = va[2] + (vb[2] - va[2]) * f;
  if (a < SHOULDER) { GR.h = plane + (v[0] - (p.y - p.bank * sd * RW)) * (a - RW) / (SHOULDER - RW) + p.bank * (loc.off - sd * RW); GR.grip = .86; GR.kind = 1; return GR; }
  let h = a < 12.5 ? v[0] + (v[1] - v[0]) * (a - SHOULDER) / (12.5 - SHOULDER) : a < 19 ? Math.max(t, v[1] + (v[2] - v[1]) * (a - 12.5) / 6.5) : t;
  GR.h = h; GR.grip = .60; GR.kind = 2; return GR;
}

// ---------------------------------------------------------------- terrain
const TERRAIN_COLOR = /* glsl */`
 vec3 nt=texture2D(uNrm,lmUV(vWP)).xyz,gn;{vec2 e=nt.xy*2.-1.;gn=normalize(vec3(e.x,sqrt(max(0.,1.-dot(e,e))),e.y));}
 #ifdef VERGE
  gn=normalize(mix(vec3(0,1,0),gn,clamp(vV.y,0.,1.)));
 #endif
 float dC=length(vWP-uCam);vec2 P=vWP.xz;float fw=length(fwidth(P))*.6;
 float n1=vnoise(P*.021),n2=vnoise(P*.13+7.),n3=vnoise(P*.6);
 vec3 gA=texture2D(uGrass,P*.23).rgb,gB=texLo(uGrass,P.yx*.047+.3,fw*.047).rgb,gC=texLo(uGrass,P*.0113,fw*.0113).rgb;
 vec3 g=mix(gA,gB,clamp(.35+dC*.004,0.,.8));g*=.62+gC.g*1.25;
 vec3 tint=mix(vec3(1.02,1.0,.92),vec3(1.32,1.12,.62),smoothstep(.45,.85,n1));tint=mix(tint,vec3(.72,.86,.74),smoothstep(.35,.1,n1)*.8);g*=tint;g*=vec3(.70,.93,.62);
 float dens=nt.z;vec3 fl=mix(vec3(.052,.043,.026),vec3(.030,.040,.016),n2)*(.6+n3*.8);g=mix(g*.92,fl,smoothstep(.16,.5,dens+(n2-.5)*.25));
 float slope=1.-gn.y;float rk=smoothstep(.15,.30,slope+(n2-.5)*.07+(n1-.5)*.05);
 vec3 col=g;
 #ifndef VERGE
 if(rk>.001){vec3 w=pow(abs(gn),vec3(4.));w/=w.x+w.y+w.z;float s=.055;vec3 r1=texture2D(uRock,vWP.zy*s).rgb*w.x+texture2D(uRock,vWP.xy*s).rgb*w.z+texture2D(uRock,P*s).rgb*w.y;vec3 r2=texLo(uRock,(abs(gn.x)>abs(gn.z)?vWP.zy:vWP.xy)*.0085,fw*.0085).rgb;vec3 r=r1*(.45+r2*1.9)*.92;r=mix(r,r*vec3(.74,.80,.62),smoothstep(.5,.9,n1)*.6);col=mix(col,r,rk);}
 float sn=smoothstep(300.,390.,vWP.y+(n1-.5)*130.+(n2-.5)*30.)*smoothstep(.52,.30,slope+(n2-.5)*.1);col=mix(col,vec3(.80,.84,.90),sn);
 #endif
 float sh=smoothstep(2.6,.7,vWP.y+(n2-.5)*1.4);if(sh>.001)col=mix(col,texture2D(uGravel,P*.17).rgb*vec3(.86,.78,.64),sh);col=mix(col,col*.42,smoothstep(.45,-.2,vWP.y));
 #ifdef VERGE
 {float d=vV.x;float gr=smoothstep(9.2+(n2-.5)*3.+(n3-.5)*1.4,7.0,d);if(gr>.001)col=mix(col,texture2D(uGravel,P*.21).rgb*vec3(.74,.70,.62),gr);}
 #endif
 col*=1.-uWet*.38;diffuseColor.rgb=col;`;
function makeTerrain(scene, T) {
  const { G, CS, HALF, H } = W;
  // normal + forest density texture
  const N = new Uint8Array(G * G * 4), den = new Float32Array(G * G);
  for (let i = 0; i < W.trees; i++) { { const x = W.tb[i * 4] / 15.9 - 2048, z = W.tb[i * 4 + 1] / 15.9 - 2048; if (inStation(x, z) || noTree(x, z)) continue; } const a = Math.round((W.tb[i * 4] / 15.9) / CS), b = Math.round((W.tb[i * 4 + 1] / 15.9) / CS); if (a < G && b < G) den[b * G + a] += 1; }
  const at = (i, j) => H[clamp(j, 0, G - 1) * G + clamp(i, 0, G - 1)];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const dx = (at(i - 1, j) - at(i + 1, j)) / (2 * CS), dz = (at(i, j - 1) - at(i, j + 1)) / (2 * CS), l = Math.hypot(dx, dz, 1); const o = ((G - 1 - j) * G + i) * 4; let d = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) d += den[clamp(j + b, 0, G - 1) * G + clamp(i + a, 0, G - 1)]; N[o] = 127.5 + dx / l * 127; N[o + 1] = 127.5 + dz / l * 127; N[o + 2] = clamp(d * 34, 0, 255); N[o + 3] = 255; }
  const nt = new THREE.DataTexture(N, G, G); nt.magFilter = nt.minFilter = THREE.LinearFilter; nt.needsUpdate = true;
  const hf = new Uint16Array(G * G); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) hf[(G - 1 - j) * G + i] = THREE.DataUtils.toHalfFloat(H[j * G + i]);
  const ht = new THREE.DataTexture(hf, G, G, THREE.RedFormat, THREE.HalfFloatType); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true; U.uHgt.value = ht;
  const uni = { uNrm: { value: nt }, uGrass: { value: T.grass }, uRock: { value: T.rock }, uGravel: { value: T.gravel } };
  const pars = 'uniform sampler2D uNrm,uGrass,uRock,uGravel;'; const nrm = 'normal=normalize((viewMatrix*vec4(gn,0.)).xyz);';
  // map lookups are sRGB textures, so sampling already returns linear colour
  const CUT = 'for(int i=0;i<2;i++){vec2 q=vWP.xz-uTP[i].xy;float d=dot(q,uTP[i].zw),y=vWP.y-uTQ[i];if(d>-.1&&d<90.&&abs(q.x*uTP[i].w-q.y*uTP[i].z)<9.3&&y>-1.&&y<8.4)discard;}';
  const mk = (verge, cut) => patch(new THREE.MeshLambertMaterial({ color: 0xffffff }), { uniforms: uni, lambert: 1, pars: (verge ? '#define VERGE\nvarying vec2 vV;\n' : '') + (cut ? 'uniform vec4 uTP[2];uniform vec2 uTQ;' : '') + pars, vpars: verge ? 'attribute vec2 vv;varying vec2 vV;' : '', vert: verge ? 'vV=vv;' : '', pre: cut ? CUT : '', color: TERRAIN_COLOR, normal: nrm, key: 'terrain' + verge + !!cut });
  const mat = mk(false), matC = mk(false, 1); W.vergeMat = mk(true); W.vergeCut = mk(true, 1); W.vergeMat.side = W.vergeCut.side = THREE.DoubleSide;
  const NC = 8, C = 64, grp = new THREE.Group(); W.chunks = [];
  const near = new Uint8Array(G * G); for (let i = 0; i < W.n; i++) { const a = Math.round((W.road[i * 7] + HALF) / CS), b = Math.round((W.road[i * 7 + 2] + HALF) / CS); for (let q = -4; q <= 4; q++) for (let p = -4; p <= 4; p++) { const k = (b + q) * G + a + p; if (k >= 0 && k < near.length) near[k] = 1; } }
  const idx = {}; const makeIdx = n => { const I = [], m = n + 1, S = m * m; const q = (a, b, c) => I.push(a, b, c); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * m + i; q(k, k + m, k + 1); q(k + 1, k + m, k + m + 1); } // skirts
    const ed = []; for (let i = 0; i <= n; i++) ed.push([i, S + i], [n * m + i, S + m + i], [i * m, S + 2 * m + i], [i * m + n, S + 3 * m + i]); for (let e = 0; e < 4; e++) for (let i = 0; i < n; i++) { const a = ed[i * 4 + e], b = ed[(i + 1) * 4 + e]; if (e === 0 || e === 3) { q(a[0], b[0], a[1]); q(b[0], b[1], a[1]); } else { q(a[0], a[1], b[0]); q(b[0], a[1], b[1]); } } return new THREE.BufferAttribute(new Uint16Array(I), 1); };
  for (let cj = 0; cj < NC; cj++) for (let ci = 0; ci < NC; ci++) {
    const geos = []; let mn = 1e9, mx = -1e9;
    for (let l = 0; l < 4; l++) {
      const st = 1 << l, n = C >> l, m = n + 1, P = new Float32Array((m * m + 4 * m) * 3); const put = (k, i, j, dy) => { const gi = ci * C + i * st, gj = cj * C + j * st; let h = at(gi, gj); if (l && near[gj * G + gi]) for (let b = -st + 1; b < st; b++) for (let a = -st + 1; a < st; a++) h = Math.min(h, at(gi + a, gj + b)); if (l === 0) { mn = Math.min(mn, h); mx = Math.max(mx, h); } P[k * 3] = gi * CS - HALF; P[k * 3 + 1] = h - dy; P[k * 3 + 2] = gj * CS - HALF; };
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) put(j * m + i, i, j, 0); const s = 6 * st; for (let i = 0; i < m; i++) { put(m * m + i, i, 0, s); put(m * m + m + i, i, n, s); put(m * m + 2 * m + i, 0, i, s); put(m * m + 3 * m + i, n, i, s); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); const up = new Float32Array(P.length); for (let i = 1; i < up.length; i += 3) up[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); g.setIndex(idx[n] || (idx[n] = makeIdx(n))); geos.push(g);
    }
    const x = (ci + .5) * C * CS - HALF, z = (cj + .5) * C * CS - HALF; const sp = new THREE.Sphere(v3(x, (mn + mx) / 2, z), Math.hypot(C * CS * .71, (mx - mn) / 2 + 10)); geos.forEach(g => g.boundingSphere = sp);
    const me = new THREE.Mesh(geos[0], PORTALS.some(q => [0, 90].some(d => Math.max(Math.abs(q.mx + q.tx * d - x), Math.abs(q.mz + q.tz * d - z)) < C * CS / 2 + 12)) ? matC : mat); me.receiveShadow = true; me.matrixAutoUpdate = false; me.userData = { geos, x, z, r: C * CS / 2 }; grp.add(me); W.chunks.push(me);
  }
  // distant alpine ring
  { const { RA, RR, ring } = W, P = [], I = []; for (let r = 0; r < RR; r++) for (let a = 0; a < RA; a++) { const R = 1950 + Math.pow(r / (RR - 1), 1.5) * 6200, t = a / RA * Math.PI * 2; P.push(Math.cos(t) * R, ring[r * RA + a] / 8, Math.sin(t) * R); if (r < RR - 1) { const k = r * RA + a, k2 = r * RA + (a + 1) % RA; I.push(k, k2, k + RA, k2, k2 + RA, k + RA); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = patch(new THREE.MeshLambertMaterial(), { uniforms: uni, lambert: 1, pars, pre: 'gBL=vec4(1.-uSel.z*0.,1.,0.,1.);', key: 'ring', color: `vec3 gn=normalize(vN2);float n1=vnoise(vWP.xz*.004),n2=vnoise(vWP.xz*.016);float sl=1.-gn.y;vec3 col=mix(vec3(.052,.085,.034),vec3(.10,.115,.05),n1);vec3 r=texture2D(uRock,(abs(gn.x)>abs(gn.z)?vWP.zy:vWP.xy)*.0011).rgb*texture2D(uRock,vWP.xz*.005).rgb*2.1;col=mix(col,r,smoothstep(.10,.30,sl+(n2-.5)*.16)*smoothstep(150.,420.,vWP.y));col=mix(col,vec3(.80,.84,.90),smoothstep(360.,560.,vWP.y+(n2-.5)*220.)*smoothstep(.62,.30,sl));diffuseColor.rgb=col;`, vpars: 'varying vec3 vN2;', vert: 'vN2=normal;', normal: '' });
    m.onBeforeCompile = (o => sh => { o(sh); sh.fragmentShader = sh.fragmentShader.replace('varying vec3 vWP;', 'varying vec3 vWP;varying vec3 vN2;'); })(m.onBeforeCompile);
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; grp.add(me); }
  scene.add(grp);
}
function updateTerrain(cx, cz, q) { for (const c of W.chunks) { const u = c.userData, d = Math.max(0, Math.hypot(Math.max(0, Math.abs(cx - u.x) - u.r), Math.max(0, Math.abs(cz - u.z) - u.r))); const l = d < 170 * q ? 0 : d < 620 * q ? 1 : d < 1300 * q ? 2 : 3; if (c.geometry !== u.geos[l]) c.geometry = u.geos[l]; } }

// ---------------------------------------------------------------- road
function makeRoad(scene, T) {
  const uni = { uAsph: { value: T.asphalt } };
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), {
    uniforms: uni, key: 'road', flat: 1, pars: 'uniform sampler2D uAsph;uniform float uSpd;varying vec4 vR;vec3 rT;float rW;float rP;\nfloat ln(float x,float c,float w){float a=fwidth(x)*.75+.004;return smoothstep(w+a,w-a,abs(x-c));}',
    vpars: 'attribute vec4 rd;varying vec4 vR;', vert: 'vR=rd;',
    // vR: lateral metres, distance metres, curvature, flags(bridge/gallery)
    color: `float X=vR.x,S=vR.y;vec2 P=vec2(X,S);rT=texture2D(uAsph,P*vec2(.19,.19)).rgb;if(uSpd>.02){float ds=length(vWP-uCam);vec3 rs=textureLod(uAsph,vec2(X*.27,S*.0085),.5).rgb;rT=mix(rT,vec3(clamp((rs.r-.5)*1.25+.5,0.,1.),.5,.5),uSpd*.85*smoothstep(75.,6.,ds));}vec3 rB=texLo(uAsph,P.yx*.043+.37,length(fwidth(P))*.026).rgb;float big=vnoise(P*vec2(.35,.05)),mid=vnoise(P*vec2(1.4,.35)+9.);
 float a=mix(rT.r,rB.r,.25);vec3 col=vec3(a*a)*vec3(.50,.51,.53)*(.80+big*.42);
 float wt=exp(-pow((abs(abs(X)-2.55)-.78)*2.6,2.));col*=1.-.17*wt*(.6+mid*.6);
 float seam=step(.965,hash12(vec2(floor(S/37.),3.)))*ln(fract(S/37.)*37.,8.,.03);float patchy=step(.80,hash12(vec2(floor(S/26.),floor(X/5.6)+4.)));{vec2 q=vec2(fract(X/5.6)*5.6-2.8,fract(S/26.)*26.-13.);float pw=1.1+hash12(vec2(floor(S/26.),8.))*1.3,ph=2.+hash12(vec2(floor(S/26.),5.))*7.;float ins=patchy*smoothstep(.05,-.05,max(abs(q.x)-pw,abs(q.y)-ph));float ed=patchy*smoothstep(.09,.02,abs(max(abs(q.x)-pw,abs(q.y)-ph)));col=mix(col,col*.70,ins);col=mix(col,vec3(.008),ed*.8);}
 col=mix(col,vec3(.010),seam*.7);
 float wear=smoothstep(.12,.62,rT.r*.8+mid*.5+.12);float dash=smoothstep(.06,-.06,abs(mod(S,12.)-3.)-3.);float solid=step(.0042,abs(vR.z));
 float m=ln(X,0.,.065)*mix(dash,0.,solid)+solid*(ln(X,.13,.055)+ln(X,-.13,.055));m+=ln(abs(X),5.02,.085);m*=wear;
 col=mix(col,vec3(.62,.62,.59)*(.8+.3*mid),clamp(m,0.,1.)*.92);
 float edge=smoothstep(5.35+(mid-.5)*.4,5.62,abs(X));col=mix(col,col*.75+vec3(.022,.018,.011),edge);
 rP=uWet*smoothstep(.44,.74,vnoise(P*vec2(.30,.10)+3.)*.55+vnoise(P*vec2(.9,.6))*.18+wt*.30);rW=uWet;
 if(vR.w>.5){rP*=.15;rW*=.35;}
 col*=1.-rW*.52;diffuseColor.rgb=col;`,
    rough: 'roughnessFactor=mix(.90-rT.r*.22,.42-rT.r*.1,rW);roughnessFactor=mix(roughnessFactor,.045,rP);',
    normal: `{vec3 up=normalize(vNormal);vec2 n=(rT.gb*2.-1.)*(1.-rP)*(1.-rW*.5)*.55*(1./(1.+length(vWP-uCam)*.05));if(rP>.0){float t=uTime*1.;n+=rP*uWet*(vec2(vnoise(vWP.xz*9.+t*3.),vnoise(vWP.xz*9.-t*3.+5.))-.5)*.05;}
 vec3 tx=normalize((viewMatrix*vec4(vRt,0.)).xyz);vec3 ty=cross(up,tx);normal=normalize(up+tx*n.x+ty*n.y);}`,
    ao: '(vR.w>1.5?.28:1.)', post: '',
  });
  mat.onBeforeCompile = (o => sh => { o(sh); sh.vertexShader = sh.vertexShader.replace('varying vec4 vR;', 'varying vec4 vR;attribute vec3 rt;varying vec3 vRt;').replace('vR=rd;', 'vR=rd;vRt=rt;'); sh.fragmentShader = sh.fragmentShader.replace('varying vec4 vR;', 'varying vec4 vR;varying vec3 vRt;'); })(mat.onBeforeCompile);
  mat.envMapIntensity = 1; W.roadMat = mat;
  const rail = patch(new THREE.MeshStandardMaterial({ color: 0x9da3a6, roughness: .42, metalness: .75, side: THREE.DoubleSide }), { key: 'std', car: 0 });
  const conc = W.concMat = patch(new THREE.MeshLambertMaterial({ color: 0x8e8b84, side: THREE.DoubleSide }), { lambert: 1, key: 'conc', color: 'float cn=vnoise(vWP.xz*.8+vWP.y*1.3)*.35+vnoise(vWP.xy*vec2(3.,.35)+vWP.z*2.)*.35+.62;diffuseColor.rgb*=cn;' });
  const grp = new THREE.Group(), CH = 40, R = W.road; const XS = [-RW, -2.8, 0, 2.8, RW];
  const posts = [], poles = [];
  for (let c = 0; c < W.n; c += CH) {
    const e = Math.min(CH, W.n - c); const P = [], Rd = [], Rt = [], N = [], I = [], VP = [], VV = [], VI = [], RP = [], RN = [], RI = [], BP = [], BI = [];
    for (let q = 0; q <= e; q++) { const i = wrapI(c + q), o = i * 7, rx = R[o + 4], rz = -R[o + 3], f = W.flag[i], bk = R[o + 6]; const nx = bk * rx, nz = bk * rz, nl = Math.hypot(nx, 1, nz);
      XS.forEach((x, k) => { P.push(R[o] + rx * x, R[o + 1] - bk * x + .02 - Math.abs(x) * .004, R[o + 2] + rz * x); Rd.push(x, (c + q) * W.step, R[o + 5], f & 8 ? 2 : f & 1 ? 1 : 0); Rt.push(rx, -bk, rz); N.push(nx / nl, 1 / nl, nz / nl); if (q < e && k < 4) { const a = q * 5 + k; I.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } });
      for (const sd of [1, -1]) { const v = verge(i, sd), base = VP.length / 3; const br = f & 1; const ds = br ? [RW - .05, SHOULDER, SHOULDER, SHOULDER] : [RW - .08, SHOULDER, 12.5, 19]; const ys = [R[o + 1] - bk * sd * RW - .012, v[0], v[1], v[2]]; if (br) { ys[1] = ys[0]; ys[2] = ys[0]; ys[3] = ys[0]; }
        ds.forEach((d, k) => { VP.push(R[o] + rx * sd * d, ys[k], R[o + 2] + rz * sd * d); VV.push(d, k === 3 ? 1 : k === 2 ? .6 : 0); if (q < e && k < 3) { const a = base + k, b = a + 8; sd > 0 ? VI.push(a, b, a + 1, a + 1, b, b + 1) : VI.push(a, a + 1, b, a + 1, b + 1, b); } });
        // guard rail (W-beam)
        if (f & (sd > 0 ? 2 : 4)) { const nxt = W.flag[wrapI(i + 1)] & (sd > 0 ? 2 : 4) && q < e; const yb = ys[1]; const b0 = RP.length / 3; [[.42, 0], [.50, -.05], [.58, 0], [.66, -.05], [.74, 0]].forEach(([h, d]) => { const r = 6.62 + d; RP.push(R[o] + rx * sd * r, yb + h, R[o + 2] + rz * sd * r); }); W._rn = 0; if (nxt) W._rl = (W._rl || []).concat([]); if (nxt) for (let k = 0; k < 4; k++) RI.push([b0 + k, sd, q]); if (q < e) posts.push([R[o] + rx * sd * 6.75, yb, R[o + 2] + rz * sd * 6.75, Math.atan2(rx, rz)]); RN.push([b0, sd, q]); }
        else if (q < e && i % 12 === 0 && !(f & 9) && !(W.stationAt.has(i) && W.stationAt.get(i).sd === sd) && W.jz.get(i) !== sd) poles.push([R[o] + rx * sd * 6.75, ys[1], R[o + 2] + rz * sd * 6.75, Math.atan2(R[o + 3], R[o + 4]), sd]);
      }
      if (f & 1) { const y = R[o + 1]; const b = BP.length / 3; [[7.2, .02], [7.2, .32], [7.55, .32], [7.55, -1.5], [4.4, -2.3], [-4.4, -2.3], [-7.55, -1.5], [-7.55, .32], [-7.2, .32], [-7.2, .02]].forEach(([x, h]) => BP.push(R[o] + rx * x, y - bk * x + h, R[o + 2] + rz * x)); if (q < e && W.flag[wrapI(i + 1)] & 1) for (let k = 0; k < 9; k++) BI.push(b + k, b + k + 1, b + k + 10, b + k + 1, b + k + 11, b + k + 10); }
    }
    const geo = (p, i, ex = {}) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); for (const k in ex) g.setAttribute(k, new THREE.Float32BufferAttribute(ex[k][0], ex[k][1])); g.setIndex(i); if (!ex.normal) g.computeVertexNormals(); g.computeBoundingSphere(); return g; };
    const add = (g, m, cast) => { const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.castShadow = !!cast; me.matrixAutoUpdate = false; grp.add(me); return me; };
    add(geo(P, I, { rd: [Rd, 4], rt: [Rt, 3], normal: [N, 3] }), mat); { let jz = 0; for (let q = 0; q <= e; q++) if (W.jz.has(wrapI(c + q))) jz = 1; add(geo(VP, VI, { vv: [VV, 2] }), jz ? W.vergeCut : W.vergeMat); }
    // rails: connect consecutive rings on the same side
    if (RN.length) { const II = [], by = {}; for (const [b, s, q] of RN) by[s + '_' + q] = b; for (const [b, s, q] of RN) { const n = by[s + '_' + (q + 1)]; if (n !== undefined) for (let k = 0; k < 4; k++) II.push(b + k, b + k + 1, n + k, b + k + 1, n + k + 1, n + k); } if (II.length) add(geo(RP, II), rail, 1); }
    if (BI.length) add(geo(BP, BI), conc, 1);
  }
  scene.add(grp);
  const inst = (g, m, list, fn, cast = true) => { const me = new THREE.InstancedMesh(g, m, list.length), M = new THREE.Matrix4(); list.forEach((l, i) => { fn(M, l); me.setMatrixAt(i, M); }); me.castShadow = cast; me.receiveShadow = true; me.computeBoundingSphere(); scene.add(me); return me; };
  const Q = new THREE.Quaternion(), Y = v3(0, 1, 0), O1 = v3(1, 1, 1); const place = (M, l) => M.compose(v3(l[0], l[1], l[2]), Q.setFromAxisAngle(Y, l[3]), O1);
  // split long instance lists so culling still works
  const split = (list, g, m, fn) => { for (let k = 0; k < list.length; k += 90) inst(g, m, list.slice(k, k + 90), fn); };
  split(posts, new THREE.BoxGeometry(.06, .8, .12).translate(0, .3, 0), rail, place);
  // German-style delineator posts with reflectors
  { const g = new THREE.BoxGeometry(.12, 1.05, .08).translate(0, .5, 0); const m = patch(new THREE.MeshLambertMaterial({ color: 0xffffff }), { lambert: 1, key: 'pole', vpars: 'varying vec3 vL;', vert: 'vL=position;', pars: 'varying vec3 vL;', color: 'float bl=step(.70,vL.y+vL.x*.6)*step(vL.y+vL.x*.6,.92);float rf=step(.74,vL.y)*step(vL.y,.88)*step(abs(vL.x),.026);diffuseColor.rgb=mix(vec3(.72),vec3(.02),bl);', emissive: 'totalEmissiveRadiance+=rf*(vec3(.9,.86,.8)*(.02+.14*uNight)+headlight(vWP,normalize(uHP-vWP))*2.2);' }); split(poles, g, m, place); }
  makeBridgeGallery(scene, conc); makeSigns(scene, rail);
}
function boxes(list) { // merged boxes: [cx,cy,cz, sx,sy,sz, yaw, r,g,b]
  const P = [], N = [], C = [], I = []; const b = new THREE.BoxGeometry(1, 1, 1), bp = b.attributes.position, bn = b.attributes.normal, bi = b.index; for (const [x, y, z, sx, sy, sz, a = 0, r = 1, g = 1, bl = 1] of list) { const o = P.length / 3, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < bp.count; i++) { const px = bp.getX(i) * sx, pz = bp.getZ(i) * sz, nx = bn.getX(i), nz = bn.getZ(i); P.push(x + px * c + pz * s, y + bp.getY(i) * sy, z - px * s + pz * c); N.push(nx * c + nz * s, bn.getY(i), -nx * s + nz * c); C.push(r, g, bl); } for (let i = 0; i < bi.count; i++) I.push(bi.getX(i) + o); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.setIndex(I); return G;
}
function makeBridgeGallery(scene, conc) {
  const L = [], K = []; let run = 0; const br = []; for (let i = 0; i < W.n; i++) if (W.flag[i] & 1) br.push(i);
  if (br.length) for (const t of [.2, .4, .6, .8]) { const p = roadAt(br[Math.floor(br.length * t)], 0), a = Math.atan2(p.tx, p.tz), g = Math.min(hAt(p.x, p.z), 0) - 4; for (const s of [-3.4, 3.4]) L.push([p.x + p.tz * s, (p.y - 2.2 + g) / 2, p.z - p.tx * s, 1.7, p.y - 2.2 - g, 2.4, a]); L.push([p.x, p.y - 2.5, p.z, 10.5, 1.0, 2.8, a]); }
  const [gi, gl, side] = W.gallery; W.galleryLamps = [];
  for (let q = 0; q < gl; q++) { const p = roadAt(gi + q, .5), a = Math.atan2(p.tx, p.tz), y = p.y; const at = o => [p.x + p.tz * o, p.z - p.tx * o]; const st = W.step + .15; let c = at(0); L.push([c[0], y + 6.1, c[1], 18.2, .7, st, a]); c = at(side * 8.6); L.push([c[0], y + 2.6, c[1], .8, 7.4, st, a]); c = at(-side * 7.6); L.push([c[0], y + .15, c[1], .9, 1.1, st, a]); if (q % 2 === 0) { c = at(-side * 7.7); L.push([c[0], y + 3, c[1], .8, 6, .9, a]); } L.push([at(-side * 7.7)[0], y + 5.45, at(-side * 7.7)[1], .9, .8, st, a]); if (q % 5 === 2) { K.push([p.x, y + 5.68, p.z, .5, .12, 2.2, a]); W.galleryLamps.push([p.x, y + 5.6, p.z]); } }
  const g = boxes(L); g.computeBoundingSphere(); const m = new THREE.Mesh(g, conc); m.castShadow = m.receiveShadow = true; scene.add(m);
  W.lampMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 }); scene.add(new THREE.Mesh(boxes(K), W.lampMat));
}
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function makeSigns(scene, metal) {
  // atlas: chevron L, chevron R, 100 limit, end/pass sign, curve warn
  const tex = canvasTex(1024, 256, g => { const chev = (x, d) => { g.fillStyle = '#f3f3f1'; g.fillRect(x, 0, 256, 256); g.fillStyle = '#c8102e'; g.beginPath(); const a = d > 0 ? [[60, 0], [150, 0], [230, 128], [150, 256], [60, 256], [140, 128]] : [[196, 0], [106, 0], [26, 128], [106, 256], [196, 256], [116, 128]]; a.forEach(([p, q], i) => i ? g.lineTo(x + p, q) : g.moveTo(x + p, q)); g.fill(); }; chev(0, 1); chev(256, -1);
    g.clearRect(512, 0, 512, 256); g.fillStyle = '#c8102e'; g.beginPath(); g.arc(640, 128, 124, 0, 7); g.fill(); g.fillStyle = '#f5f5f3'; g.beginPath(); g.arc(640, 128, 96, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = '800 104px "Sofia Sans Extra Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('100', 640, 136);
    g.fillStyle = '#c8102e'; g.beginPath(); g.moveTo(896, 14); g.lineTo(1018, 236); g.lineTo(774, 236); g.fill(); g.fillStyle = '#f5f5f3'; g.beginPath(); g.moveTo(896, 58); g.lineTo(980, 214); g.lineTo(812, 214); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 17; g.beginPath(); g.moveTo(880, 206); g.bezierCurveTo(880, 170, 926, 170, 912, 118); g.stroke(); });
  const P = [], UVs = [], N = [], I = [], poles = []; const quad = (x, y, z, a, w, h, u) => { const o = P.length / 3, c = Math.cos(a), s = Math.sin(a); for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x + p * w / 2 * c, y + q * h / 2, z - p * w / 2 * s); N.push(s, 0, c); UVs.push((u + (p + 1) / 2) / 4, (q + 1) / 2); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const sign = (i, off, u, w, h, y, twin) => { const st = W.stationAt.get(wrapI(i)); if (st && st.sd === Math.sign(off) || W.jz.get(wrapI(i)) === Math.sign(off)) return; const p = roadAt(i, 0), x = p.x + p.tz * off, z = p.z - p.tx * off, a = Math.atan2(-p.tx, -p.tz), g = verge(i, Math.sign(off))[0]; quad(x, g + y, z, a, w, h, u); poles.push([x, g + (y - .1) / 2 + .1, z - 0, .07, y + h * .3, .07, a]); if (twin >= 0) quad(x - p.tx * -.06, g + y, z - p.tz * -.06, a + Math.PI, w, h, twin); };
  let i = 0, last = -99; W.corners = [];
  while (i < W.n) { const k = W.road[i * 7 + 5]; if (Math.abs(k) > .0052) { let j = i; while (j < W.n && Math.abs(W.road[j * 7 + 5]) > .0045 && Math.sign(W.road[j * 7 + 5]) === Math.sign(k)) j++; const left = k > 0; W.corners.push([i, j, k]); if (i - last > 20) sign(i - 32, -7.5, 3, .95, .95, 2.1, -1); for (let q = i + 2; q < j; q += 7) if (!(W.flag[q] & 8)) sign(q, left ? -7.4 : 7.4, left ? 1 : 0, .75, .75, 1.35, left ? 0 : 1); last = j; i = j + 1; } else i++; }
  for (const q of [300, 820, 1350, 1780]) sign(q, -7.5, 2, .85, .85, 2.2, -1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UVs, 2)); g.setIndex(I);
  const m = patch(new THREE.MeshLambertMaterial({ map: tex, alphaTest: .5, side: THREE.DoubleSide }), { lambert: 1, key: 'sign', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*headlight(vWP,normalize(uHP-vWP))*1.6;' }); const me = new THREE.Mesh(g, m); me.castShadow = true; scene.add(me); const pm = new THREE.Mesh(boxes(poles), metal); pm.castShadow = true; scene.add(pm);
  // start / finish gantry
  const p = roadAt(W.start, 0), a = Math.atan2(p.tx, p.tz), bx = o => [p.x + p.tz * o, p.z - p.tx * o], c1 = bx(8.4), c2 = bx(-8.4); const fr = new THREE.Mesh(boxes([[c1[0], p.y + 3.2, c1[1], .5, 6.8, .5, a, .05, .05, .06], [c2[0], p.y + 3.2, c2[1], .5, 6.8, .5, a, .05, .05, .06], [p.x, p.y + 6.6, p.z, 17.4, .22, .6, a, .05, .05, .06]]), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .4 }), { key: 'gantry' })); fr.castShadow = true; scene.add(fr);
  const bt = canvasTex(2048, 256, (g, w, h) => { g.fillStyle = '#0c0d0f'; g.fillRect(0, 0, w, h); [['#ff9433', 0], ['#f6f1e7', 1], ['#ff4b36', 2]].forEach(([c, k]) => { g.fillStyle = c; for (const x of [60, w - 330]) { g.beginPath(); g.moveTo(x + k * 74 + 50, 0); g.lineTo(x + k * 74 + 124, 0); g.lineTo(x + k * 74 + 74, h); g.lineTo(x + k * 74, h); g.fill(); } }); g.fillStyle = '#fff'; g.font = 'italic 800 190px "Sofia Sans Extra Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('СТАРТ  /  ФИНИШ', w / 2, h / 2 + 8); });
  const bn = new THREE.Mesh(new THREE.PlaneGeometry(16.2, 1.35), patch(new THREE.MeshLambertMaterial({ map: bt, side: THREE.DoubleSide }), { lambert: 1, key: 'ban', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(.05+.5*uNight);' })); bn.position.set(p.x - p.tx * .4, p.y + 5.75, p.z - p.tz * .4); bn.rotation.y = a + Math.PI; bn.castShadow = true; scene.add(bn); const b2 = bn.clone(); b2.rotation.y = a; b2.position.set(p.x + p.tx * .4, p.y + 5.75, p.z + p.tz * .4); scene.add(b2);
  const ck = canvasTex(512, 64, (g) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 16; x++) { g.fillStyle = (x + y) % 2 ? '#e8e8e6' : '#141414'; g.fillRect(x * 32, y * 32, 32, 32); } }); const cl = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 1.4), patch(new THREE.MeshLambertMaterial({ map: ck, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), { lambert: 1, key: 'chk' })); cl.rotation.set(-Math.PI / 2, 0, a, 'YXZ'); cl.rotation.order = 'YXZ'; cl.rotation.y = a; cl.rotation.x = -Math.PI / 2; cl.rotation.z = 0; cl.position.set(p.x, p.y + .035, p.z); cl.receiveShadow = true; scene.add(cl);
}

// ---------------------------------------------------------------- village
function makeVillage(scene) {
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; const P = [], N = [], C = [], UV = [], I = [];
  const quad = (a, b, c, d, col, uv) => { const o = P.length / 3; const e1 = v3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), e2 = v3(d[0] - a[0], d[1] - a[1], d[2] - a[2]), n = e1.cross(e2).normalize(); for (const p of [a, b, c, d]) { P.push(...p); N.push(n.x, n.y, n.z); C.push(...col); } UV.push(...(uv || [0, 0, 0, 0, 0, 0, 0, 0])); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const house = ([x, z, yaw, type, rad, y]) => {
    const c = Math.cos(yaw), sn = Math.sin(yaw), T = (px, py, pz) => [x + px * c + pz * sn, y + py, z - px * sn + pz * c]; const church = rad === 17;
    const w = church ? 8 : 8.5 + r() * 3, d = church ? 17 : 9 + r() * 4, h1 = church ? 7 : 2.9, h2 = church ? 0 : 2.5 + r() * .6, rh = church ? 5 : 2.4 + r() * 1.3, ov = church ? .5 : 1.25; const pl = [[.82, .79, .72], [.80, .74, .62], [.84, .83, .80], [.74, .68, .60]][Math.floor(r() * 4)], wd = [[.20, .105, .05], [.13, .07, .035], [.27, .16, .085]][Math.floor(r() * 3)], rf = [[.24, .075, .045], [.10, .085, .08], [.17, .06, .04], [.075, .08, .09]][Math.floor(r() * 4)];
    const wall = (a, b, y0, y1, col, win) => { const L = Math.hypot(a[0] - b[0], a[1] - b[1]); quad(T(a[0], y0, a[1]), T(b[0], y0, b[1]), T(b[0], y1, b[1]), T(a[0], y1, a[1]), col, win ? [0, 0, L / 2.7, 0, L / 2.7, (y1 - y0) / 2.75, 0, (y1 - y0) / 2.75] : null); };
    const cr = [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]]; for (let i = 0; i < 4; i++) { const a = cr[i], b = cr[(i + 1) % 4]; wall(a, b, -3, 0, pl.map(v => v * .5), 0); wall(a, b, 0, h1, pl, 1); if (h2) wall(a, b, h1, h1 + h2, wd, 1); }
    const H = h1 + h2; for (const sg of [1, -1]) { const o = P.length / 3; const a = T(-w / 2 * sg, H, d / 2 * sg), b = T(w / 2 * sg, H, d / 2 * sg), t = T(0, H + rh, d / 2 * sg); P.push(...a, ...b, ...t); for (let k = 0; k < 3; k++) { N.push(sn * sg, 0, c * sg); C.push(...(h2 ? wd : pl)); UV.push(0, 0); } I.push(o, o + 1, o + 2); }
    const sl = rh / (w / 2), ex = w / 2 + ov, yo = H - ov * sl; for (const sg of [1, -1]) { const e = d / 2 + ov; quad(T(ex * sg, yo + .12, e * sg), T(ex * sg, yo + .12, -e * sg), T(0, H + rh + .12, -e * sg), T(0, H + rh + .12, e * sg), rf); quad(T(ex * sg, yo - .1, -e * sg), T(ex * sg, yo - .1, e * sg), T(0, H + rh - .1, e * sg), T(0, H + rh - .1, -e * sg), wd.map(v => v * .7)); quad(T(ex * sg, yo - .1, e * sg), T(ex * sg, yo - .1, -e * sg), T(ex * sg, yo + .12, -e * sg), T(ex * sg, yo + .12, e * sg), rf); }
    const bx = (px, py, pz, sx, sy, sz, col) => { const X = [px - sx / 2, px + sx / 2], Y = [py, py + sy], Z = [pz - sz / 2, pz + sz / 2]; const q = (a, b, e, f) => quad(T(...a), T(...b), T(...e), T(...f), col); q([X[0], Y[0], Z[1]], [X[1], Y[0], Z[1]], [X[1], Y[1], Z[1]], [X[0], Y[1], Z[1]]); q([X[1], Y[0], Z[0]], [X[0], Y[0], Z[0]], [X[0], Y[1], Z[0]], [X[1], Y[1], Z[0]]); q([X[1], Y[0], Z[1]], [X[1], Y[0], Z[0]], [X[1], Y[1], Z[0]], [X[1], Y[1], Z[1]]); q([X[0], Y[0], Z[0]], [X[0], Y[0], Z[1]], [X[0], Y[1], Z[1]], [X[0], Y[1], Z[0]]); q([X[0], Y[1], Z[1]], [X[1], Y[1], Z[1]], [X[1], Y[1], Z[0]], [X[0], Y[1], Z[0]]); q([X[0], Y[0], Z[0]], [X[1], Y[0], Z[0]], [X[1], Y[0], Z[1]], [X[0], Y[0], Z[1]]); };
    if (church) { bx(0, 0, d / 2 + 2.2, 4.6, 19, 4.6, pl); const o = P.length / 3; const tp = T(0, 31, d / 2 + 2.2), q = [[-2.7, d / 2 - .5], [2.7, d / 2 - .5], [2.7, d / 2 + 4.9], [-2.7, d / 2 + 4.9]].map(([a, b]) => T(a, 19, b)); for (let i = 0; i < 4; i++) { const a = q[(i + 1) % 4], b = q[i], k = P.length / 3; const n = v3(b[0] - a[0], 0, b[2] - a[2]).cross(v3(tp[0] - a[0], tp[1] - a[1], tp[2] - a[2])).normalize(); P.push(...a, ...b, ...tp); for (let j = 0; j < 3; j++) { N.push(n.x, n.y, n.z); C.push(.09, .13, .11); UV.push(0, 0); } I.push(k, k + 1, k + 2); } }
    else { bx(w * .22, H + rh * .35, -d * .2, .8, rh + .5, .8, pl.map(v => v * .7)); if (h2 && type % 2 === 0) { bx(0, h1 - .1, d / 2 + .75, w * .96, .14, 1.5, wd); bx(0, h1 + .1, d / 2 + 1.44, w * .96, .85, .08, wd.map(v => v * 1.2)); bx(0, h1 + .82, d / 2 + 1.5, w * .9, .16, .2, [.42, .05, .06]); } bx(0, 0, d / 2 + .02, 1.1, 2.1, .1, wd.map(v => v * .8)); }
  };
  W.houses.forEach(house);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('wuv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  const m = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { lambert: 1, key: 'house', vpars: 'attribute vec2 wuv;varying vec2 vQ;', vert: 'vQ=wuv;', pars: 'varying vec2 vQ;float gW;float gI;', color: `gW=0.;gI=0.;diffuseColor.rgb*=.86+.28*vnoise(vWP.xz*1.1+vWP.y*2.);if(vQ.x+vQ.y>0.){vec2 c=floor(vQ),f=fract(vQ)-.5;float n=max(abs(f.x)*1.0-.20,abs(f.y-.02)-.25);float w=smoothstep(.012,-.012,n);float fr=smoothstep(.05,.03,n)-w;float cr=max(smoothstep(.018,.008,abs(f.x)),smoothstep(.018,.008,abs(f.y-.08)));float sh=step(abs(abs(f.x)-.325),.10)*step(abs(f.y-.02),.27);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.10,.06)*(.8+.4*step(.5,fract(vQ.y*14.))),sh*(1.-w));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55),max(fr,w*cr));gW=w*(1.-cr);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.016,.02),gW);gI=step(.42,hash12(c+floor(vWP.xz*.05)));}`, post: `if(gW>0.){vec3 V=normalize(vWP-uCam),R=reflect(V,normalize(gWN));R.y=abs(R.y);outgoingLight+=gW*skyLod(R,3.)*(.12+.6*pow(1.-abs(dot(V,gWN)),3.));outgoingLight+=gW*gI*uNight*vec3(1.,.62,.26)*1.5;}` });
  const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; scene.add(me);
  // street lamps
  const L = [], H = []; W.lampPts = []; for (const [x, z, y, a] of W.lamps) { if (a > 50) continue; const sx = Math.sin(a), cz = Math.cos(a), g0 = y - .3; L.push([x, g0 + 3, z, .13, 6.4, .13, a, .09, .1, .1], [x + sx * .9, g0 + 6.15, z + cz * .9, .09, .09, 1.9, a, .09, .1, .1]); H.push([x + sx * 1.75, g0 + 6.08, z + cz * 1.75, .26, .1, .62, a]); W.lampPts.push([x + sx * 1.75, g0 + 6.0, z + cz * 1.75]); }
  const p = new THREE.Mesh(boxes(L), patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { lambert: 1, key: 'vc' })); p.castShadow = true; scene.add(p); scene.add(new THREE.Mesh(boxes(H), W.lampMat));
  // night halo sprites
  const pts = [...W.lampPts, ...W.galleryLamps], gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); W.halo = new THREE.Points(gg, new THREE.ShaderMaterial({ uniforms: { k: U.uNight, uCam: U.uCam }, vertexShader: 'uniform vec3 uCam;varying float vD;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;gl_PointSize=min(900./max(vD,2.),190.);}', fragmentShader: 'uniform float k;varying float vD;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),3.)*.55+smoothstep(.12,.0,d);gl_FragColor=vec4(vec3(1.,.68,.34)*a*k*1.3*smoothstep(900.,200.,vD),1.);}', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); W.halo.frustumCulled = false; scene.add(W.halo);
}

// ---------------------------------------------------------------- water
function makeWater(scene, T) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uWN: { value: T.water } },
    vertexShader: 'varying vec3 vWP;void main(){vWP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.);}',
    fragmentShader: `${GLSL_COMMON}uniform sampler2D uWN,uHgt;float H(vec2 p){return texture2D(uHgt,vec2(p.x+2052.,2052.-p.y)/4104.).r;}
void main(){vec2 P=vWP.xz;float dep=-H(P);if(dep<-.25)discard;vec3 V=vWP-uCam;float l=length(V);V/=l;float t=uTime*.022;
 vec3 n=texture2D(uWN,P*.045+vec2(t,t*.6)).rgb+texture2D(uWN,P*.017-vec2(t*.5,-t*.7)).rgb+texture2D(uWN,P*.11+vec2(-t*1.4,t)).rgb*.8+texture2D(uWN,P*.0045+t*.15).rgb*.8;n=n/3.6*2.-1.;float amp=mix(.34,.10,smoothstep(20.,700.,l))*(1.+uWet*.8);vec3 N=normalize(vec3(n.x*amp,1.,n.y*amp));
 vec3 R=reflect(V,N);R.y=max(R.y,.015);float F=.02+.98*pow(1.-max(dot(-V,N),0.),5.);F=min(F,.92);
 vec3 sky=skyLod(R,1.6);float hit=0.;vec3 q=vWP;float st=14.;float land=0.;for(int i=0;i<11;i++){q+=R*st;st*=1.5;float h=H(q.xz);if(q.y<h+9.){land=smoothstep(-6.,6.,h+9.-q.y);hit=length(q-vWP);break;}}
 vec4 bl=bakedLight(q);vec3 lc=(uAmbU*.9+uSunCol*.28*bl.x)*mix(vec3(.030,.048,.020),vec3(.09,.085,.075),smoothstep(120.,320.,q.y));lc=fogged(lc,q);sky=mix(sky,lc,land*step(1.,hit));
 vec4 b0=bakedLight(vWP);vec3 deep=vec3(.006,.030,.040),sh=vec3(.055,.105,.085);float a=exp(-max(dep,0.)*.42);vec3 body=mix(deep,sh,a)*(uAmbU*.9+uSunCol*.30*b0.x);
 vec3 h=normalize(uSunDir-V);float sp=pow(max(dot(N,h),0.),420.)*18.+pow(max(dot(N,h),0.),60.)*.35;vec3 c=mix(body,sky,F)+uSunCol*sp*b0.x*(1.-uSel.w)*F*6.;
 float fo=smoothstep(.35,.0,dep+.12*sin(uTime*.8+P.x*.35)+n.x*.35);c=mix(c,(uAmbU+uSunCol*.3*b0.x)*.42,fo*.5);
 gl_FragColor=vec4(fogged(c,vWP),1.);}` });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3400, 1700).rotateX(-Math.PI / 2), mat); m.position.set(200, 0, 430); m.matrixAutoUpdate = false; m.updateMatrix(); scene.add(m); W.water = m;
}

// ---------------------------------------------------------------- vegetation
const SPW = [[8.67, 17.34], [7.65, 15.3], [11.73, 11.73], [12.75, 12.75]];
function makeTrees(scene, T, bin) {
  const head = new Uint32Array(bin, 0, 8); let o = 32; const geos = []; for (let q = 0; q < 4; q++) { const n = head[q * 2], ni = head[q * 2 + 1]; const p = new Int16Array(bin, o, n * 4); o += n * 8; const nn = new Int8Array(bin, o, n * 4); o += n * 4; const uv = new Uint16Array(bin, o, n * 2); o += n * 4; const ix = new Uint32Array(bin.slice(o, o + ni * 4)); o += ni * 4;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), A = new Float32Array(n * 2); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = p[i * 4 + k] / 32767 * 20; N[i * 3 + k] = nn[i * 4 + k] / 127; } A[i * 2] = p[i * 4 + 3] > 0 ? 1 : 0; A[i * 2 + 1] = nn[i * 4 + 3] / 127; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(uv), 2, true)); g.setAttribute('ta', new THREE.BufferAttribute(A, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); geos.push(g); }
  U.uTN = { value: 70 };
  const LEAF = 'uniform float uTN;varying vec3 vT;'; const wind = 'float wi=sin(uTime*1.7+instanceMatrix[3].x*.3+position.y*.6)*.5+sin(uTime*3.1+instanceMatrix[3].z*.5+position.x*1.3)*.3;transformed.xz+=wi*ta.x*.035*(position.y*.12+.4);';
  const tint = 'float tv=hash12(floor(vT.xy*3.7));diffuseColor.rgb*=mix(vec3(.88,.92,.86),vec3(1.08,1.03,.94),tv);';
  // translucency: light leaking through leaves when looking at the sun
  const trans = '{vec3 V=normalize(vWP-uCam);float b=pow(max(dot(V,uSunDir),0.),4.);reflectedLight.directDiffuse+=diffuseColor.rgb*uSunCol*gBL.x*(b*.55+.06)*vT.z;}';
  W.treeMat = patch(new THREE.MeshLambertMaterial({ map: T.trees, alphaTest: .30, alphaToCoverage: true, side: THREE.DoubleSide }), { lambert: 1, fol: 1, key: 'tree', vpars: 'attribute vec2 ta;uniform float uTN;varying vec3 vT;varying float vF;varying vec4 vZ;', vert: wind + 'vT=vec3(instanceMatrix[3].xz,ta.x);vF=ta.y;' + TREE_V('vT.xy'), uniforms: { uTN: U.uTN }, pars: LEAF + 'varying float vF;varying vec4 vZ;', color: tint + 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33)))*vec3(1.0,1.12,.62),.22)*mix(.66,1.10,vF);' + TREE_ZONE('step(.5,vT.z)*step(.13,vMapUv.y)*step(vMapUv.y,.56)') + '{float d=length(vT.xy-uCam.xz);diffuseColor.a*=1.-smoothstep(uTN-5.,uTN-.5,d);}', normal: 'if(!gl_FrontFacing)normal=-normal;', ao: 'mix(.55,1.,vF)' });
  W.treeMat.onBeforeCompile = (f => sh => { f(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>').replace('vec3 outgoingLight =', trans + '\nvec3 outgoingLight ='); })(W.treeMat.onBeforeCompile);
  const CAP = 420; W.treeNear = geos.map(g => { const m = new THREE.InstancedMesh(g, W.treeMat, CAP); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 2; scene.add(m); return m; });
  // cells
  const cell = W.treeCells = new Map(), byChunk = new Map(); W.treeCol = new Map();
  for (let i = 0; i < W.trees; i++) { const x = W.tb[i * 4] / 15.9 - 2048, z = W.tb[i * 4 + 1] / 15.9 - 2048, sr = W.tb[i * 4 + 2], sp = sr >> 14, rot = (sr & 16383) / 16383, sc = W.tb[i * 4 + 3] / 20000, y = hAt(x, z) - .25; if (inStation(x, z) || noTree(x, z)) continue; const t = [x, y, z, sp, rot, sc]; let k = Math.floor(x / 64) * 1000 + Math.floor(z / 64); let a = cell.get(k); if (!a) cell.set(k, a = []); a.push(t); k = Math.floor((x + 2048) / 512) * 10 + Math.floor((z + 2048) / 512); a = byChunk.get(k); if (!a) byChunk.set(k, a = []); a.push(t); k = Math.floor(x / 8) * 10000 + Math.floor(z / 8); a = W.treeCol.get(k); if (!a) W.treeCol.set(k, a = []); a.push(x, z, .32 * sc); }
  // billboards
  const q = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
  W.bbMat = patch(new THREE.MeshLambertMaterial({ map: T.treesBB, alphaTest: .30, alphaToCoverage: true }), { lambert: 1, fol: 1, key: 'bb', uniforms: { uTN: U.uTN }, vpars: 'attribute vec4 ip;attribute vec4 iq;uniform float uTN;varying vec3 vT;varying vec2 vB;varying vec4 vZ;', vnormal: 'vec2 td=uCam.xz-ip.xz;float tl=length(td);td/=max(tl,.01);objectNormal=normalize(vec3(td.y*position.x*1.5+td.x*.55,.35+(position.y-.4)*.5,-td.x*position.x*1.5+td.y*.55));', vert: 'transformed=ip.xyz+vec3(td.y*position.x*iq.x,position.y*iq.y,-td.x*position.x*iq.x);if(tl<uTN-10.)transformed=ip.xyz;vT=vec3(ip.xz,1.);vB=vec2(tl,position.y);' + TREE_V('ip.xz'), pars: LEAF + 'varying vec2 vB;varying vec4 vZ;', color: tint + TREE_ZONE('step(.5,vMapUv.x)') + 'diffuseColor.rgb*=.95*(.75+.4*vB.y);diffuseColor.a*=smoothstep(uTN-10.,uTN-5.,vB.x);' });
  W.bbMat.onBeforeCompile = (f => sh => { f(sh); sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((uv.x*(iq.w>.5?1.:-1.)+(iq.w>.5?0.:1.)+iq.z)/4.,uv.y);'); sh.fragmentShader = sh.fragmentShader.replace('vec3 outgoingLight =', trans + '\nvec3 outgoingLight ='); })(W.bbMat.onBeforeCompile);
  for (const [k, a] of byChunk) { const g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('normal', q.attributes.normal); const A = new Float32Array(a.length * 4), B = new Float32Array(a.length * 4); let mn = 1e9, mx = -1e9; a.forEach((t, i) => { A.set([t[0], t[1], t[2], 0], i * 4); B.set([SPW[t[3]][0] * t[5], SPW[t[3]][1] * t[5], t[3], t[4]], i * 4); mn = Math.min(mn, t[1]); mx = Math.max(mx, t[1] + 20); }); g.setAttribute('ip', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iq', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = a.length; const cx = (Math.floor(k / 10) + .5) * 512 - 2048, cz = (k % 10 + .5) * 512 - 2048; g.boundingSphere = new THREE.Sphere(v3(cx, (mn + mx) / 2, cz), Math.hypot(370, (mx - mn) / 2)); const m = new THREE.Mesh(g, W.bbMat); m.renderOrder = 3; m.matrixAutoUpdate = false; m.receiveShadow = true; scene.add(m); (W.bb = W.bb || []).push(m); }
}
let _tx = 1e9, _tz = 1e9; const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _S = new THREE.Vector3(), _P = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);
function updateTrees(x, z, force) {
  if (!force && Math.hypot(x - _tx, z - _tz) < 5) return; _tx = x; _tz = z; const R = U.uTN.value + 6, n = [0, 0, 0, 0]; const c0 = Math.floor((x - R) / 64), c1 = Math.floor((x + R) / 64), d0 = Math.floor((z - R) / 64), d1 = Math.floor((z + R) / 64);
  for (let a = c0; a <= c1; a++) for (let b = d0; b <= d1; b++) { const l = W.treeCells.get(a * 1000 + b); if (l) for (const t of l) { if ((t[0] - x) ** 2 + (t[2] - z) ** 2 > R * R) continue; const m = W.treeNear[t[3]]; if (n[t[3]] >= 420) continue; _M.compose(_P.set(t[0], t[1], t[2]), _Q.setFromAxisAngle(_Y, t[4] * 6.283), _S.setScalar(t[5])); m.setMatrixAt(n[t[3]]++, _M); } }
  W.treeNear.forEach((m, i) => { m.count = n[i]; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n[i] * 16); m.instanceMatrix.needsUpdate = true; });
}
function makeGrass(scene, T) {
  let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; const base = new THREE.BufferGeometry(); { const P = [], UVs = [], I = []; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, c = Math.cos(a) * .5, d = Math.sin(a) * .5, o = k * 4; P.push(-c, 0, -d, c, 0, d, c, 1, d, -c, 1, -d); UVs.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(o, o + 1, o + 2, o, o + 2, o + 3); } base.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); base.setAttribute('uv', new THREE.Float32BufferAttribute(UVs, 2)); base.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); base.setIndex(I); }
  const mat = patch(new THREE.MeshLambertMaterial({ map: T.grassTuft, alphaTest: .28, alphaToCoverage: true, side: THREE.DoubleSide }), { lambert: 1, fol: 1, key: 'grass', vpars: 'attribute vec4 ip;attribute vec4 iq;varying vec3 vT;', vert: 'float gd=length(uCam.xz-ip.xz);float gs=smoothstep(135.,85.,gd);float ca=cos(ip.w),sa=sin(ip.w);transformed=vec3(position.x*ca-position.z*sa,position.y,position.x*sa+position.z*ca)*vec3(iq.x,iq.y*gs,iq.x);float w=sin(uTime*2.2+ip.x*.4+ip.z*.3)*.10+sin(uTime*4.7+ip.x)*.04;transformed.x+=w*position.y*iq.y;transformed+=ip.xyz;vT=vec3(ip.xz,position.y);', pars: 'varying vec3 vT;uniform sampler2D uGrass;', uniforms: { uGrass: { value: T.grass } }, color: 'float lu=dot(diffuseColor.rgb,vec3(.3,.6,.1));vec3 mg=textureLod(uGrass,vT.xy*.0113,3.).rgb;mg*=.62+mg.g*1.25;float gn1=vnoise(vT.xy*.021);vec3 tt=mix(vec3(1.02,1.,.92),vec3(1.32,1.12,.62),smoothstep(.45,.85,gn1));tt=mix(tt,vec3(.72,.86,.74),smoothstep(.35,.1,gn1)*.8);tt*=vec3(.70,.93,.62);vec3 gc=mg*tt*(.55+lu*4.2);float fl=step(.42,max(diffuseColor.r,diffuseColor.b));diffuseColor.rgb=mix(mix(diffuseColor.rgb,gc,.86),diffuseColor.rgb,fl)*mix(.72,1.16,vT.z)*(1.-uWet*.3);', normal: 'normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);' });
  mat.onBeforeCompile = (f => sh => { f(sh); sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((uv.x+iq.z)/4.,uv.y);'); })(mat.onBeforeCompile);
  W.grass = []; for (let c = 0; c < W.n; c += 25) { const A = [], B = []; for (let i = 0; i < 1700; i++) { const q = c + r() * 25, sd = r() < .5 ? 1 : -1, d = 7.6 + Math.pow(r(), 1.7) * 17; const ii = Math.floor(q); if (W.flag[wrapI(ii)] & 9) continue; const p = roadAt(ii, q - ii), x = p.x + p.tz * sd * d, z = p.z - p.tx * sd * d; if (inStation(x, z, 1)) continue; const lo = { i: wrapI(ii), f: q - ii, off: sd * d }; W._v = null; const y = ground(x, z, lo).h; if (y < 1.2) continue; if (Math.abs(hAt(x + 1, z) - hAt(x - 1, z)) > 2.2) continue; const v = r(); const ty = v < .46 ? 0 : v < .80 ? 1 : v < .94 ? 2 : 3; const h = (.20 + r() * r() * .50) * (d < 9 ? .7 : 1); A.push(x, y - .04, z, r() * 6.28); B.push(h * 1.35, h, ty, 0); }
    if (!A.length) continue; const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.setAttribute('ip', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iq', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4; const p = roadAt(c + 12, 0); g.boundingSphere = new THREE.Sphere(v3(p.x, p.y, p.z), 68); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.visible = false; m.renderOrder = 1; scene.add(m); W.grass.push({ m, x: p.x, z: p.z }); } W._v = null;
}
function updateGrass(x, z, on) { for (const g of W.grass) g.m.visible = on && Math.hypot(g.x - x, g.z - z) < 185; }

// ---------------------------------------------------------------- sky
function makeSky(scene) {
  const mat = new THREE.ShaderMaterial({ uniforms: { ...U, uDisc: { value: 1 } }, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vWP;varying vec3 vD;void main(){vD=position;vWP=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: `${GLSL_COMMON}uniform float uDisc;varying vec3 vD;void main(){vec3 d=normalize(vD);vec2 u=skyUV(vec3(d.x,max(d.y,.002),d.z));float s=atan(d.z,d.x)<0.?1.:0.;vec3 c=skyDec(textureGrad(uSky,vec2(u.x+s,u.y),vec2(.0004,0.),vec2(0.,.0008)).rgb)*uFog.z;float mu=dot(d,uSunDir);vec3 q=c;c+=uSunCol*uDisc*(smoothstep(.99994,.99998,mu)*60.*smoothstep(2.6,.5,max(q.r,q.g))+pow(max(mu,0.),900.)*.9);if(d.y<.01)c=mix(c,skyLod(normalize(vec3(d.x,.045,d.z)),4.6),smoothstep(.01,-.02,d.y));gl_FragColor=vec4(c,1.);}` });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 20), mat); m.frustumCulled = false; m.renderOrder = -10; scene.add(m); W.sky = m;
}
const MOODS = {
  set: { name: 'Закат', sky: 'sky_set', sun: [.76, .150, -.65], col: [1.0, .56, .27], I: 4.1, sel: [0, 1, 0, 0], amb: 1.3, fog: [.00013, .0021, .82, .22], night: .12, wet: 0, exp: .86, env: 1.0, lights: 1, refl: .85 },
  day: { name: 'День', sky: 'sky_day', sun: [.46, .70, .55], col: [1.0, .945, .86], I: 5.2, sel: [1, 0, 0, 0], amb: 1.3, fog: [.00012, .0017, 1, .25], night: 0, wet: 0, exp: .92, env: 1.0, lights: 0, refl: .85 },
  night: { name: 'Ночь', sky: 'sky_night', sun: [.46, .70, .55], col: [.52, .68, 1.0], I: .5, sel: [1, 0, 1, 0], amb: 3.6, fog: [.00022, .0020, 1, .05], night: 1, wet: 0, exp: 1.55, env: 1.5, lights: 1, refl: .5 },
  rain: { name: 'Дождь', sky: 'sky_rain', sun: [.46, .70, .55], col: [.8, .88, 1.0], I: 0.0, sel: [0, 0, .55, 1], amb: 1.25, fog: [.00075, .0012, 1, 0], night: .4, wet: 1, exp: 1.12, env: 1.0, lights: 1, refl: .5 },
};
async function setMood(id, renderer, scene, sun) {
  const M = MOODS[id]; W.skies = W.skies || {}; if (!W.skies[id]) { const t = await loadTex('world/' + M.sky + '.webp'); t.wrapS = THREE.RepeatWrapping; W.skies[id] = t; } const t = W.skies[id];
  W.mood = M; W.moodId = id; U.uSky.value = t; U.uSunDir.value.set(...M.sun).normalize(); U.uSunCol.value.setRGB(...M.col).multiplyScalar(M.I); U.uSel.value.set(...M.sel); U.uFog.value.set(...M.fog); U.uNight.value = M.night; U.uWet.value = M.wet;
  sun.color.setRGB(...M.col); sun.intensity = M.I; sun.visible = M.I > 0; W.sky.material.uniforms.uDisc.value = id === 'rain' ? 0 : id === 'night' ? 2.2 : 1; if (W.lampMat) W.lampMat.color.setRGB(1, .74, .42).multiplyScalar(.25 + M.night * 5);
  // average sky colour for cheap ambient light
  const c = document.createElement('canvas'); c.width = 32; c.height = 16; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0, 32, 16); const d = g.getImageData(0, 0, 32, 16).data, up = [0, 0, 0]; let w = 0; for (let y = 0; y < 14; y++) { const v = 1 - (y + .5) / 16, el = (Math.pow(v, 1.35) * 1.08 - .055) * Math.PI / 2, k = Math.max(0, Math.cos(el) * (.35 + Math.sin(el))); for (let x = 0; x < 32; x++) { for (let q = 0; q < 3; q++) { const e = Math.min(.985, d[(y * 32 + x) * 4 + q] / 255), z = e * e; up[q] += z / (1 - z) * k; } w += k; } }
  const a = up.map(v => v / w * M.amb); U.uAmbU.value.setRGB(...a); const gl = .10 * M.I * (M.sel[3] ? 0 : M.sun[1] + .1); U.uAmbD.value.setRGB(a[0] * .30 + gl * M.col[0] * .5, a[1] * .30 + gl * M.col[1] * .46, a[2] * .24 + gl * M.col[2] * .26);
  bakeSky(renderer);
  // reflection environment
  const es = new THREE.Scene(); const sk = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), new THREE.ShaderMaterial({ uniforms: { ...U }, side: THREE.BackSide, vertexShader: 'varying vec3 vWP;void main(){vWP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `${GLSL_COMMON}void main(){vec3 d=normalize(vWP);vec3 c=skyLod(vec3(d.x,max(d.y,.01),d.z),1.);vec3 g=(uAmbU*.55+uSunCol*.10*max(uSunDir.y,0.))*vec3(.20,.20,.19);float hz=.05+.05*vnoise(vec2(atan(d.z,d.x)*5.,2.));c=mix(c,g*vec3(.55,.72,.42),smoothstep(hz+.03,hz-.02,d.y));c=mix(c,g,smoothstep(-.02,-.16,d.y));gl_FragColor=vec4(min(c,vec3(24.)),1.);}` })); es.add(sk);
  W.pm = W.pm || new THREE.PMREMGenerator(renderer); const old = W.envRT; W.envRT = W.pm.fromScene(es, 0, .1, 100); scene.environment = W.envRT.texture; scene.environmentIntensity = M.env; if (old) old.dispose(); sk.geometry.dispose(); sk.material.dispose();
}
