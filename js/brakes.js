// Brake discs on screen: the little car beside the gauges and the glow of hot discs behind the spokes
const BK = { key: '', t: [] };
// cold steel, normal green, hot amber, overheated red; the scale follows the pads fitted
function brakeCol(T, bf) {
  const s = [[90, 116, 134, 150], [210, 143, 209, 106], [bf * .86, 143, 209, 106], [bf + 30, 255, 197, 61], [bf + 130, 255, 75, 54], [2000, 255, 75, 54]]; let i = 0; while (i < s.length - 2 && T > s[i + 1][0]) i++;
  const a = s[i], b = s[i + 1], k = clamp((T - a[0]) / (b[0] - a[0]), 0, 1), m = j => Math.round(a[j] + (b[j] - a[j]) * k); return `rgb(${m(1)},${m(2)},${m(3)})`;
}
const BK_BODY = new Path2D('M66 15C52 15 43 18 39 27C36 35 35 47 35 58L34.500 118C34.500 133 36 144 41 149C47 154 57 155 66 155C75 155 85 154 91 149C96 144 97.500 133 97.500 118L97 58C97 47 96 35 93 27C89 18 80 15 66 15Z');
const BK_GLASS = new Path2D('M42 64C49 58 83 58 90 64L84.500 81C76 78 56 78 47.500 81ZM47 120C56 123 76 123 85 120L89 134C81 139 51 139 43 134ZM40.500 70L45 84V116L40.500 126ZM91.500 70L87 84V116L91.500 126Z');
const BK_LINE = new Path2D('M46 26C44 38 45 50 48 58M86 26C88 38 87 50 84 58M35 62L28 65V70L35 69M97 62L104 65V70L97 69');
function drawBrakes(V, blink) {
  const t = V.bt, hot = V.bh > V.bf + 110, key = t.map(x => Math.round(x / 6)).join() + (hot ? blink : ''); if (key === BK.key) return; BK.key = key;
  const g = $('gB').getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 132, 204);
  g.fillStyle = 'rgba(18,16,13,.72)'; g.strokeStyle = hot && blink ? '#ff4b36' : 'rgba(246,241,231,.20)'; g.lineWidth = 3; g.beginPath(); g.roundRect(2, 2, 128, 200, 26); g.fill(); g.stroke();
  // wheels first, the body covers their inner edge
  [[98, 26], [34, 26], [98, 110], [34, 110]].forEach(([x, y], i) => { const c = brakeCol(t[[1, 0, 3, 2][i]], V.bf), T = t[[1, 0, 3, 2][i]]; g.save(); if (T > V.bf) { g.shadowColor = c; g.shadowBlur = 16; } g.fillStyle = hot && !blink && T > V.bf + 110 ? '#7a2c22' : c; g.beginPath(); g.roundRect(x - 13, y, 26, 34, 7); g.fill(); g.restore(); });
  g.fillStyle = '#39342c'; g.fill(BK_BODY); g.lineWidth = 3; g.strokeStyle = '#f6f1e7'; g.stroke(BK_BODY); g.fillStyle = 'rgba(246,241,231,.30)'; g.fill(BK_GLASS); g.lineWidth = 2; g.strokeStyle = 'rgba(246,241,231,.6)'; g.lineCap = 'round'; g.stroke(BK_LINE);
  g.fillStyle = V.bh > V.bf + 30 ? brakeCol(V.bh, V.bf) : '#f6f1e7'; g.font = '700 40px "Sofia Sans Extra Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Math.round(V.bh / 5) * 5 + '°', 70, 180);
}
// Discs start to glow at about 480 degrees. The plane of the disc behind the spokes is found once per car
// with rays along the axle: the nearer hits are spokes, the far cluster is the disc.
function discDepth(vw, k, ro) {
  const hub = vw.hubs[k], out = Math.sign(vw.info.wheels[k].c[0]), rc = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(), X = []; hub.updateWorldMatrix(true, true);
  for (const q of [.66, .8, .93]) for (let i = 0; i < 20; i++) { const a = (i + q) / 20 * 6.28318; o.set(out * .4, Math.cos(a) * ro * q, Math.sin(a) * ro * q); hub.localToWorld(o); d.set(-out, 0, 0).transformDirection(hub.matrixWorld); rc.set(o, d); const h = rc.intersectObject(vw.wheels[k], true)[0]; if (h) X.push(.4 - h.distance); }
  X.sort((a, b) => a - b); return X.length ? X[Math.floor(X.length * .22)] : 0;
}
function makeGlow(vw, br) {
  if (vw.glow) return; const dep = {}; vw.glow = ['FL', 'FR', 'RL', 'RR'].map((k, i) => { const h = vw.hubs[k]; if (!h) return null; const ro = Math.min(br[i >> 1] / 2, vw.info.wheels[k].r * .60), ax = i >> 1; if (dep[ax] === undefined) dep[ax] = clamp(discDepth(vw, k, ro), -.12, .12);
    const m = new THREE.Mesh(new THREE.RingGeometry(ro * .54, ro, 48).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.position.x = Math.sign(vw.info.wheels[k].c[0]) * (dep[ax] + .005); m.visible = false; h.add(m); return m; }); vw.glowD = dep;
}
function glowBrakes(vw, V) {
  if (vw.glow) vw.glow.forEach((m, i) => { if (!m) return; const k = V ? clamp((V.bt[i] - 480) / 330, 0, 1) : 0; m.visible = k > .01; if (m.visible) { const q = Math.pow(k, 1.6) * 1.5 / W.mood.exp; m.material.color.setRGB(q, q * (.04 + .09 * k), q * .008); } });
}
