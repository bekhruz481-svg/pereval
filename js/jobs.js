// Ways to earn: delivery and taxi runs, speed traps and overtaking streaks in free ride, stakes in drag racing, three daily tasks
const JOBS = { none: ['Без работы', ''], cargo: ['Доставка', 'Забери груз и довези его целым и вовремя.'], taxi: ['Такси', 'Вези пассажира быстро, но плавно: от этого зависят чаевые.'] };
// t: how much time is given, c: how easily it is damaged or upset, p: pay
const LOADS = [
  { n: 'Горячая пицца', t: .82, c: .6, p: 1.05 }, { n: 'Аквариум с рыбками', t: 1.18, c: 1.7, p: 1.35 }, { n: 'Запчасти для сервиса', t: 1, c: .7, p: 1 }, { n: 'Свадебный торт', t: 1.12, c: 1.5, p: 1.3 }, { n: 'Срочные документы', t: .76, c: .3, p: 1.2 }, { n: 'Телевизор', t: 1.05, c: 1.2, p: 1.15 },
];
const RIDERS = [
  { n: 'Бизнесмен', q: 'Самолёт через час, гони', t: .80, c: .7, p: 1.25, col: '#2b3444' }, { n: 'Бабушка', q: 'Не торопись, внучок', t: 1.25, c: 1.7, p: 1.1, col: '#8a5a78' }, { n: 'Турист', q: 'Покажи самый красивый вид', t: 1.1, c: 1.1, p: 1, col: '#d06a1e' }, { n: 'Студентка', q: 'Опаздываю на экзамен', t: .88, c: .8, p: 1.05, col: '#2f7d6b' }, { n: 'Тренер', q: 'Проверим, как ты водишь', t: .86, c: 1.2, p: 1.35, col: '#b3261e' },
];
const J = { ph: '', s: 0, d: 0, t: 0, c: 1, run: 0, hits: 0, hold: 0 }, JV = {};
const loopD = (a, b) => { let d = a - b; const L = W.len; while (d > L / 2) d -= L; while (d < -L / 2) d += L; return d; };
// straight places without guard rail on the right, away from bridges, stations and tunnel mouths
function jobSpots() {
  if (W.spots) return W.spots; const o = [], n = W.n, k = Math.round(35 / W.step), yaw = i => Math.atan2(W.road[wrapI(i) * 7 + 3], W.road[wrapI(i) * 7 + 4]);
  for (let i = 0; i < n; i += 8) { let ok = Math.abs(angD(yaw(i + k) - yaw(i - k))) < .16; for (let j = i - k; ok && j <= i + k; j += 4) if (W.flag[wrapI(j)] & 9 || W.stationAt.has(wrapI(j)) || W.jz.has(wrapI(j))) ok = false; if (ok) o.push({ s: i * W.step, l: !(W.flag[i] & 2), r: !(W.flag[i] & 4) }); }
  return W.spots = o;
}
function pickSpot(from, dir, a, b) { const l = jobSpots(), fit = (lo, hi, side) => l.filter(q => { const d = ((q.s - from) * dir % W.len + W.len) % W.len; return d > lo && d < hi && (!side || (dir > 0 ? q.r : q.l)); }); let c = fit(a, b, 1); if (!c.length) c = fit(a, b * 1.4, 0); if (!c.length) c = l; return c[Math.floor(Math.random() * c.length)].s; }
const travelDir = () => { const p = roadAt(P.loc.i, 0); return Math.cos(P.v.yaw - Math.atan2(p.tx, p.tz)) >= 0 ? 1 : -1; };

// ---------------------------------------------------------------- things on the road
function jobView() {
  if (JV.g) return; const g = JV.g = new THREE.Group(); g.visible = false; scene.add(g);
  const m = JV.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() }, uT: U.uTime }, vertexShader: 'varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 q;uniform vec3 c;uniform float uT;void main(){float a=q.y<.03?.75:.24*pow(1.-clamp(q.y/3.4,0.,1.),1.5)*(.8+.2*sin(q.y*6.-uT*4.));gl_FragColor=vec4(c,a);}' });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 3.4, 40, 1, true).translate(0, 1.75, 0), m), ring = new THREE.Mesh(new THREE.RingGeometry(3.15, 3.6, 48).rotateX(-Math.PI / 2).translate(0, .02, 0), m); wall.renderOrder = ring.renderOrder = 6; g.add(wall, ring);
  // seen from afar: a tall pillar of light and a round badge that keeps its size on the screen
  const bm = JV.beam = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 90, 20, 1, true).translate(0, 45, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: m.uniforms.c, k: { value: 1 } }, vertexShader: 'varying float y;varying float e;void main(){y=position.y/90.;vec4 p=modelViewMatrix*vec4(position,1.);e=abs(dot(normalize(p.xyz),normalize(normalMatrix*normal)));gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float y;varying float e;uniform vec3 c;uniform float k;void main(){gl_FragColor=vec4(c,.95*k*pow(1.-y,1.2)*e);}' })); bm.renderOrder = 6; bm.frustumCulled = false; g.add(bm);
  const pin = q => canvasTex(128, 128, x => { x.fillStyle = q === 2 ? '#2f9e5b' : '#ff9433'; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.lineWidth = 7; x.strokeStyle = '#fff'; x.stroke(); x.fillStyle = x.strokeStyle = '#fff'; x.lineJoin = x.lineCap = 'round'; if (q === 0) { x.beginPath(); x.arc(64, 42, 14, 0, 7); x.fill(); x.beginPath(); x.moveTo(38, 98); x.quadraticCurveTo(38, 63, 64, 63); x.quadraticCurveTo(90, 63, 90, 98); x.closePath(); x.fill(); } else if (q === 1) { x.lineWidth = 8; x.strokeRect(36, 46, 56, 46); x.beginPath(); x.moveTo(36, 46); x.lineTo(46, 32); x.lineTo(82, 32); x.lineTo(92, 46); x.moveTo(64, 34); x.lineTo(64, 60); x.stroke(); } else { x.lineWidth = 8; x.beginPath(); x.moveTo(44, 100); x.lineTo(44, 30); x.stroke(); x.beginPath(); x.moveTo(44, 32); x.lineTo(92, 40); x.lineTo(76, 52); x.lineTo(92, 66); x.lineTo(44, 66); x.closePath(); x.fill(); } });
  JV.pins = [0, 1, 2].map(pin); JV.pin = new THREE.Sprite(new THREE.SpriteMaterial({ map: JV.pins[0], transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false })); JV.pin.renderOrder = 9; g.add(JV.pin);
  const L = c => patch(new THREE.MeshLambertMaterial({ color: c }), { lambert: 1, key: 'job' }), cap = (r, h, x, y, z, mt, a = 0) => { const q = new THREE.Mesh(new THREE.CapsuleGeometry(r, h, 4, 10), mt); q.position.set(x, y, z); q.rotation.z = a; q.castShadow = true; return q; };
  const man = JV.man = new THREE.Group(), coat = JV.coat = L('#2b3444'), dark = L('#1c2026'), skin = L('#c98f6b'); man.add(cap(.075, .62, .10, .46, 0, dark), cap(.075, .62, -.10, .46, 0, dark), cap(.17, .40, 0, 1.12, 0, coat), cap(.052, .46, .25, 1.12, 0, coat, .12), cap(.052, .46, -.30, 1.42, 0, coat, 2.55), cap(.105, .06, 0, 1.60, 0, skin)); const hair = new THREE.Mesh(new THREE.SphereGeometry(.115, 12, 8, 0, 7, 0, 1.6), dark); hair.position.y = 1.64; man.add(hair); const bag = new THREE.Mesh(new THREE.BoxGeometry(.42, .52, .20), L('#7a4a24')); bag.position.set(.62, .26, 0); bag.castShadow = true; man.add(bag); g.add(man);
  const vc = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { lambert: 1, key: 'vc' }); const bx = JV.box = new THREE.Mesh(boxes([[0, .30, 0, .8, .6, .6, .1, .46, .29, .14], [.75, .25, .1, .55, .5, .5, -.3, .50, .33, .17], [.12, .80, 0, .5, .4, .45, .5, .52, .35, .19], [0, .30, 0, .82, .10, .62, .1, .70, .62, .42]]), vc); bx.castShadow = true; g.add(bx);
}
const RAD = [];
function makeRadars() {
  if (RAD.length) return; const l = jobSpots(), yaw = i => Math.atan2(W.road[wrapI(i) * 7 + 3], W.road[wrapI(i) * 7 + 4]); // four traps, each at the straightest place of its quarter of the lap
  for (let q = 0; q < 4; q++) { let b = null; for (const p of l) { const f = p.s / W.len * 4; if (f < q + .15 || f > q + .9) continue; const i = Math.round(p.s / W.step), k = Math.round(110 / W.step); let e = Math.abs(angD(yaw(i) - yaw(i - k))) + Math.abs(angD(yaw(i + k) - yaw(i))) + (p.l && p.r ? 0 : .3); if (!b || e < b.e) b = { e, s: p.s }; } if (b) RAD.push({ s: b.s, ...roadS(b.s) }); }
  const B = []; for (const r of RAD) for (const sd of [1, -1]) { const a = Math.atan2(r.tx, r.tz), at = (x, z = 0) => [r.x + r.tz * sd * x + r.tx * z, r.z - r.tx * sd * x + r.tz * z], y = r.y - r.bank * sd * RW - .25, [x, z] = at(6.95), [hx, hz] = at(6.6); B.push([x, y + 1.9, z, .12, 3.8, .12, a, .30, .31, .33], [hx, y + 3.75, hz, .9, .10, .12, a, .30, .31, .33], [hx, y + 3.45, hz, .34, .40, .62, a, .80, .80, .78], [hx, y + 3.45, hz, .26, .28, .66, a, .02, .025, .03], [x, y + 2.45, z, .62, .62, .05, a, .82, .50, .02], [x, y + 2.45, z, .46, .46, .07, a, .03, .03, .035]); }
  const m = new THREE.Mesh(boxes(B), patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { lambert: 1, key: 'vc' })); m.castShadow = true; m.frustumCulled = false; scene.add(m);
}

// ---------------------------------------------------------------- delivery and taxi
function jobStart() {
  jobView(); J.ph = ''; J.run = 0; JV.g.visible = false; for (const r of RAD) r.d = null; if (G.mode !== 'free' || S.job === 'none' || !JOBS[S.job]) return; J.left = null;
  // orders stand on the mountain road; a ride that begins in the tunnel gets the first one after the exit
  if (TUN.on) J.ph = 'wait'; else jobNext(P.loc.s, 330, 800);
}
function jobNext(from, a, b) { const t = S.job === 'taxi', L = t ? RIDERS : LOADS; let it; do it = L[Math.floor(Math.random() * L.length)]; while (it === J.it); J.it = it; J.ph = 'to'; J.hold = 0; J.dir = travelDir(); J.s = pickSpot(from, J.dir, a, b); jobPlace(); }
function jobPlace() {
  const p = roadS(J.s), sd = -J.dir, off = sd * 2.7, g = JV.g, go = J.ph === 'go'; g.position.set(p.x + p.tz * off, p.y - p.bank * off + .03, p.z - p.tx * off); g.rotation.set(0, Math.atan2(p.tx, p.tz), 0); J.x = g.position.x; J.z = g.position.z; g.visible = true; JV.mat.uniforms.c.value.set(go ? '#5fe08a' : '#ffa53a').multiplyScalar(1.6); JV.pin.material.map = JV.pins[go ? 2 : S.job === 'taxi' ? 0 : 1];
  const w = sd * (RW + .75 - 2.7), y = -p.bank * w - .06; for (const q of [JV.man, JV.box]) { q.position.set(w, y, 0); q.rotation.y = sd > 0 ? -1.5 : 1.5; } JV.man.visible = !go && S.job === 'taxi'; JV.box.visible = !go && S.job === 'cargo'; if (J.it.col) JV.coat.color.set(J.it.col);
}
function jobTick(dt) {
  if (G.mode !== 'free') return; seeTick(dt); trapTick(); task('km', Math.max(0, P.v.vx) * dt / 1000); if (P.kmh > 200) task('top', P.kmh, 1);
  if (!J.ph) return; if (J.ph === 'wait') { if (TUN.on || !P.loc) return; jobNext(P.loc.s, 330, 800); say(S.job === 'taxi' ? 'Новый пассажир' : 'Новый груз', J.it.n + '. Ищи светящийся столб справа', 3000, 1); } JV.g.visible = !TUN.on; { const d = Math.hypot(P.v.x - J.x, P.v.z - J.z); JV.pin.position.y = 3.4 + Math.min(d, 150) * .04 + Math.sin(G.t * 2.4) * .25; JV.pin.scale.setScalar(clamp(d * .045, 1.7, 9)); JV.pin.material.opacity = clamp((d - 7) / 12, 0, 1); JV.beam.material.uniforms.k.value = clamp((d - 14) / 50, 0, 1) * (U.uNight.value > .3 ? .5 : 1); } const go = J.ph === 'go', v = P.v; if (go) { J.t -= dt; const hit = G.hits - J.hits; J.hits = G.hits; if (hit > 0 && G.t - (J.ht || -9) > .7) { J.ht = G.t; J.c -= .09 * J.it.c; } if (P.tar < .5 && P.kmh > 25) J.c -= .035 * dt * J.it.c; if (S.job === 'taxi') { const q = Math.abs(v.r * v.vx) + Math.max(0, -CM.acc) * .5; J.c -= Math.max(0, q - 7.5) * .011 * dt * J.it.c; } J.c = clamp(J.c, 0, 1); }
  if (TUN.on) { J.left = null; return; } J.left = Math.abs(loopD(J.s, P.loc.s)); const at = Math.hypot(v.x - J.x, v.z - J.z) < 6.5; if (!at || P.kmh > 5) { J.hold = 0; return; }
  J.hold += dt; if (J.hold < .7) return; J.hold = 0;
  if (!go) { const dir = travelDir(); J.ph = 'go'; J.from = J.s; J.dir = dir; J.s = pickSpot(J.from, dir, 1500, 3400); J.len = ((J.s - J.from) * dir % W.len + W.len) % W.len; J.par = J.t = Math.round((J.len / 28 + 14) * J.it.t); J.c = 1; J.hits = G.hits; jobPlace(); snd.beep(760, .1); say(J.it.n, (J.it.q ? J.it.q + '. ' : 'Груз в багажнике. ') + sec(J.len / 1000, 1) + ' км за ' + clockT(J.t), 3600, 1); return; }
  const late = J.t < 0, base = (900 + J.len) * J.it.p, fast = late ? 0 : base * .45 * clamp(J.t / J.par * 2, 0, 1), n = Math.min(5, J.run); let sum = (base * (.35 + .65 * J.c) + fast) * (1 + n * .1); if (late) sum *= .5; sum = Math.round(sum / 10) * 10; J.run = late || J.c < .3 ? 0 : J.run + 1; pay(sum); S.jobs = (S.jobs | 0) + 1; snd.beep(1040, .18); task('job', 1); say('+' + fmt(sum) + ' ₽', (S.job === 'taxi' ? 'Настроение ' : 'Груз цел на ') + Math.round(J.c * 100) + ' %' + (late ? ', опоздал' : fast > base * .2 ? ', очень быстро' : '') + (J.run > 1 ? `. Подряд: ${J.run}` : ''), 3400, 1); jobNext(J.s, 260, 700);
}
const clockT = t => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
function jobHud() {
  if (!J.ph) return ''; if (J.ph === 'wait') return `<b>${JOBS[S.job][0]}</b><br>Заказ ждёт на трассе,<br>выезжай из тоннеля`; const go = J.ph === 'go', d = J.left === null || J.left === undefined ? 'тоннель' : J.left > 950 ? sec(J.left / 1000, 1) + ' км' : Math.round(J.left / 10) * 10 + ' м';
  return go ? `<b class="${J.t < 0 ? 'bad' : ''}">${J.t < 0 ? 'Поздно' : clockT(J.t)}</b><br>${J.it.n}, ${d}<br><span class="${J.c < .6 ? 'bad' : 'good'}">${S.job === 'taxi' ? 'Настроение' : 'Груз цел'} ${Math.round(J.c * 100)} %</span>` : `<b>${d}</b><br>${S.job === 'taxi' ? 'Пассажир: ' : 'Груз: '}${J.it.n.toLowerCase()}`;
}
function jobNote() { if (!J.ph || J.ph === 'wait' || J.left === null || J.left > 260) return false; const b = loopD(J.s, P.loc.s) * travelDir() < -12; note(b ? 'Проехал. Развернись' : J.left > 14 ? `Остановка справа через ${Math.round(J.left / 10) * 10} м` : 'Остановись в круге', b ? 'warn' : 'good'); return true; }

// ---------------------------------------------------------------- speed traps, overtaking streaks
function trapTick() {
  if (TUN.on || !P.loc) return; for (let k = 0; k < RAD.length; k++) { const r = RAD[k], d = loopD(P.loc.s, r.s), o = r.d; r.d = d; if (o === null || o === undefined || Math.abs(d) > 40 || Math.abs(o) > 40 || o * d > 0 || G.t - (r.t || -99) < 12) continue; r.t = G.t; const v = Math.round(P.kmh); if (v < 100 || Math.abs(P.loc.off) > 9) continue; const b = (S.rad || (S.rad = {}))[k] || 0, rec = v > b, sum = Math.round((v - 100) * 7 + (rec && b ? 600 : 0)); if (rec) S.rad[k] = v; pay(sum); if (v >= 180) task('rad', 1); snd.burst(3200, .5, .07, 'highpass'); say(v + ' км/ч', `Радар +${fmt(sum)} ₽` + (rec ? (b ? ', рекорд радара' : '') : `, рекорд ${b}`), 1900, 1); }
}
function overtake() { G.nmt = G.t - (G.nmAt || -99) < 9 && !G.nmHit ? Math.min(6, (G.nmt || 1) + 1) : 1; G.nmHit = 0; G.nmAt = G.t; G.near++; const n = 40 * G.nmt; pay(n); task('near', 1); say('', `Впритирку${G.nmt > 1 ? ' ×' + G.nmt : ''} +${n} ₽`, 900); }

// ---------------------------------------------------------------- daily tasks: [text, targets, reward, unit]
const TASKS = {
  near: ['Обгони впритирку', [10, 15, 20], 3000, 'раз'], drag: ['Победи в драге', [1, 2, 3], 4000, 'раз'], race: ['Приди в тройке в кольцевой гонке', [1], 4500, 'раз'], drift: ['Набери очки в дрифте', [4000, 6000, 9000], 3500, 'очков'], lap: ['Проедь круг на время', [1, 2], 2500, 'раз'],
  job: ['Выполни заказы доставки или такси', [2, 3, 4], 5000, 'раз'], rad: ['Проедь радары быстрее 180 км/ч', [3, 4, 6], 3500, 'раз'], km: ['Проедь в свободной езде', [10, 15, 20], 3000, 'км'], top: ['Разгонись в свободной езде', [220, 230, 240], 3000, 'км/ч'],
};
const DAY_ALL = 6000, dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function dayRoll() {
  const k = dayKey(); if (S.day && S.day.d === k && S.day.t.every(q => TASKS[q.id])) return S.day; let h = 7; for (const c of k) h = (h * 131 + c.charCodeAt(0)) % 2147483647; const rn = () => (h = h * 16807 % 2147483647) / 2147483647, ids = Object.keys(TASKS), t = []; for (let i = 0; i < 8; i++) rn();
  while (t.length < 3) { const id = ids.splice(Math.floor(rn() * ids.length), 1)[0], q = TASKS[id][1]; t.push({ id, n: q[Math.floor(rn() * q.length)], v: 0, ok: 0 }); } return S.day = { d: k, t, all: 0 };
}
function task(id, v, abs) {
  const D0 = S.day; if (!D0) return; for (const q of D0.t) { if (q.id !== id || q.ok) continue; q.v = abs ? Math.max(q.v, v) : q.v + v; if (q.v < q.n) continue; q.v = q.n; q.ok = 1; pay(TASKS[id][2]); let m = `Задание дня выполнено: +${fmt(TASKS[id][2])} ₽`; if (D0.t.every(x => x.ok) && !D0.all) { D0.all = 1; pay(DAY_ALL); m = `Все задания дня выполнены: +${fmt(TASKS[id][2] + DAY_ALL)} ₽`; } toast(m); snd.beep(1180, .2, .1); }
}
let dayOpen = false;
function dayBlock() {
  const d = dayRoll(), n = d.t.filter(q => q.ok).length, left = d.t.reduce((a, q) => a + (q.ok ? 0 : TASKS[q.id][2]), 0) + (d.all ? 0 : DAY_ALL), e = el(`<details class="day"${dayOpen ? ' open' : ''}><summary><b>Задания дня</b><span>${n} из 3${left ? ', ещё ' + fmt(left) + ' ₽' : ''}</span></summary></details>`);
  for (const q of d.t) { const T = TASKS[q.id]; e.append(el(`<div class="tsk${q.ok ? ' ok' : ''}"><div><span>${T[0]}: ${fmt(q.n)} ${T[3]}</span><b>${q.ok ? 'Готово' : fmt(T[2]) + ' ₽'}</b></div><i><u style="transform:scaleX(${clamp(q.v / q.n, 0, 1).toFixed(3)})"></u></i></div>`)); } e.append(el(`<small>За все три ещё ${fmt(DAY_ALL)} ₽. Новые задания каждый день.</small>`)); e.ontoggle = () => { dayOpen = e.open; }; return e;
}
const BETS = [[0, 'Нет'], [2000, '2 000'], [10000, '10 000'], [50000, '50 000']];
