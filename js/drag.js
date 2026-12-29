// Drag racing: burnout, staging, christmas tree, league of rivals and time slip
const DIST = { 201: 201.168, 402: 402.336, 804: 804.672 };
const LEAGUE = [
  { n: 'Студент', id: 'e30', l: 0, k: 'easy', c: '#c3120d', rims: 'stock', q: 'Мотор старый, зато душа новая.' },
  { n: 'Дед Макар', id: 'e39', l: 0, k: 'easy', c: '#0e1220', rims: 'silver', q: 'Я на таких ездил, когда тебя не было.' },
  { n: 'Аня Рядная', id: 'e46', l: 0, k: 'easy', c: '#1f86c9', rims: 'silver', q: 'Восемь тысяч оборотов решат спор.' },
  { n: 'Таксист', id: 'e60', l: 0, k: 'mid', c: '#8b9aa6', rims: 'black', q: 'Десять цилиндров, счётчик включён.' },
  { n: 'Близнецы', id: 'f87', l: 1, k: 'mid', c: '#1463ab', rims: 'black', neon: 'blue', q: 'Один рулит, второй переключает.' },
  { n: 'Механик', id: 'e92', l: 2, k: 'mid', c: '#d8420c', rims: 'black', neon: 'red', q: 'Этот V8 я собрал сам.' },
  { n: 'Ночная смена', id: 'f82', l: 2, k: 'mid', c: '#b59400', rims: 'black', neon: 'white', q: 'После полуночи трасса моя.' },
  { n: 'Отец семейства', id: 'x7', l: 2, k: 'mid', c: '#17395f', rims: 'silver', q: 'Дети сзади, но газ никто не отменял.' },
  { n: 'Директор', id: 'f92', l: 1, k: 'hard', c: '#0d1118', finish: 'matte', rims: 'bronze', neon: 'violet', q: 'У меня семь минут, успеем.' },
  { n: 'Охрана', id: 'xm', l: 2, k: 'hard', c: '#0d1118', finish: 'matte', rims: 'black', q: 'Почти три тонны, и все тебе навстречу.' },
  { n: 'Лёд', id: 'g82', l: 3, k: 'hard', c: '#eceef0', rims: 'bronze', neon: 'white', q: 'Я не нажимаю раньше зелёного.' },
  { n: 'Король Перевала', id: 'f90', l: 3, k: 'hard', c: '#7d0e18', finish: 'chrome', rims: 'black', neon: 'red', q: 'Девять секунд. Попробуй.' },
  { n: 'Тихая Лена', id: 'i8', l: 3, k: 'hard', c: '#e9ecef', rims: 'stock', neon: 'blue', q: 'Ты услышишь только ветер.' },
  { n: 'Прораб', id: 'x5', l: 3, k: 'hard', c: '#0d1118', rims: 'black', q: 'Цемент в багажнике, но я успею.' },
  { n: 'Пассажир', id: 'g70', l: 3, k: 'hard', c: '#1b2440', finish: 'matte', rims: 'silver', q: 'Сегодня водитель выходной.' },
  { n: 'Призрак', id: 'g90', l: 3, k: 'hard', c: '#1f3a2c', rims: 'black', neon: 'green', q: 'Меня видели только сзади.' },
];
const leaguePrize = i => 3000 + i * 1700;
const D = { phase: '', view: null };
function dragRival() {
  const wet = MOODS[S.mood].wet; D.len = DIST[S.dist] || DIST[402]; D.boss = null; const me = simulate(P.spec, P.info, wet).q;
  if (S.rival === 'league' && S.league < LEAGUE.length) { const b = LEAGUE[S.league]; let l = b.l, sp; for (; ; l++) { sp = tunedSpec(spec0(b.id), { ...defTune(spec0(b.id)), parts: partSet(l) }); const k = b.id + l + wet, q = simCache[k] || (simCache[k] = simulate(sp, G.infos[b.id], wet).q); if (l >= 3 || q < me + .22) break; } D.boss = b; D.lv = b.k; return { id: b.id, spec: sp, name: b.n, look: { color: b.c, finish: b.finish || 'metallic', rims: b.rims, tint: 1, neon: b.neon || 'off' } }; }
  D.lv = S.level; const r = pickDrag(); return { id: r.id, spec: r.spec, name: NAMES[Math.floor(Math.random() * NAMES.length)], look: { color: rndCol(r.id), finish: 'metallic', rims: ['stock', 'black', 'bronze', 'silver'][Math.floor(Math.random() * 4)], tint: 1, neon: 'off' } };
}
async function dragSetup(rv, wet) {
  const c = new Racer(rv.id, rv.spec, G.infos[rv.id], rv.look.color, rv.name); c.v.wet = wet; c.look = rv.look; dropRivalView();
  if (rv.id !== S.car) { const vw = await loadCar(rv.id); applyLook(vw, rv.look); D.view = vw; scene.add(vw.root); }
  const S0 = W.start * W.step - DIST[402]; D.s0 = S0;
  for (const [q, o] of [[P, -2.6], [c, 2.6]]) { const s = S0 - q.info.box[1][2] + q.v.cgz - 8.5, i = Math.floor(s / W.step); q.place(i, o); const p = roadAt(i, 0), e = s - q.v.cgz - i * W.step; q.v.x += p.tx * e; q.v.z += p.tz * e; q.after(); q.lastS = q.loc.s; q.dist = -8.5; q.off0 = o; q.v.neutral = q.v.held = true; q.heat = 0; q.v.hm = -.04; q.slip = {}; q.rt = null; q.et = 0; }
  G.racers = [P, c]; c.ai = new DragBot(c, D.lv); c.goal = { easy: .55, mid: .8, hard: .95 }[D.lv] + Math.random() * .1; c.bt = .3 + Math.random() * .5; G.sh = []; P.foul = 0; D.phase = 'burn'; D.t = 0; D.rel = 0; D.slow = 1; D.cool = 0; G.go = false; G.time = -9; dragProps(true); setTree(0, 0, 0); dragButton();
}
function dropRivalView() { if (D.view) { if (D.view !== view) scene.remove(D.view.root); D.view = null; } }
function dragButton() { const b = $('tUp'), t = { burn: 'К старту', roll: 'К старту', tree: 'ПУСК', run: 'Передача ▲', end: 'Передача ▲' }[D.phase]; b.textContent = t; b.hidden = D.phase === 'run' && !P.v.manual; b.classList.toggle('hot', D.phase === 'tree'); }
// the big left-hand button (or E): roll to the line, launch, shift
function dragPress() {
  const v = P.v; if (D.phase === 'burn') return dragRoll(); if (D.phase === 'tree' || (D.phase === 'run' && v.neutral)) { v.held = false; v.launch(); P.rt = G.time; P.go = G.time; if (G.time < 0) { P.foul = 1; setTree(0, 0, 1); say('Фальстарт', 'Дождись зелёного', 2200); snd.beep(180, .6); } else say(P.rt < .15 ? 'Молния!' : P.rt < .3 ? 'Отличный старт' : P.rt < .55 ? 'Старт' : 'Проспал', 'реакция ' + sec(P.rt, 3) + ' с', 1100, 1); D.phase = 'run'; dragButton(); return; }
  if (D.phase !== 'run' || !v.manual) return; const o = v.optShift(v.gear), r = v.rpm / o; if (v.shift(1)) { const q = r > 1.012 ? 'Поздно' : r > .955 ? 'Идеально' : r > .85 ? 'Рановато' : 'Рано'; G.sh.push(q); say(q, '', 480, 1); if (q === 'Идеально') snd.beep(1320, .07, .06); }
}
function dragRoll() { D.phase = 'roll'; P.v.burn = false; P.v.hm = heatMu(P.heat); say('', P.heat < .45 ? 'Шины холодные' : P.heat > 1.12 ? 'Шины перегреты' : 'Шины прогреты', 1300); dragButton(); }
const heatMu = h => h < .9 ? lerp(-.05, .09, clamp(h / .9, 0, 1)) : lerp(.09, -.05, clamp((h - 1) / .5, 0, 1));
function dragTick(dt) {
  const B = G.racers[1], v = P.v; D.t += dt;
  if (D.phase === 'burn') {
    for (const r of G.racers) { const bot = r !== P, th = bot ? (D.t > r.bt && r.heat < r.goal ? .9 : 0) : r.inp.throttle; if (bot) r.inp.throttle = th; r.v.burn = th > .3; if (r.v.burn) { r.heat += dt * .30 * (MOODS[S.mood].wet ? .7 : 1); } r.v.hm = heatMu(r.heat); }
    if (P.inp.throttle < .2 && P.heat > .3) D.rel += dt; else D.rel = 0; if (D.rel > .7 || D.t > 14 || P.heat > 1.4) dragRoll();
  } else if (D.phase === 'roll') {
    let ok = 0; for (const r of G.racers) { r.v.burn = false; if (r !== P) r.v.hm = heatMu(Math.max(r.heat, r.goal * .9)); if (r.dist < -.03) { r.v.held = false; r.v.brk = 0; r.v.vx = clamp(-r.dist * 1.6, .22, 2.9); r.v.vy = 0; r.v.r = 0; } else { r.v.vx = 0; r.v.held = true; ok++; } } if (ok === 2) { D.phase = 'tree'; D.cd = 2.3 + Math.random() * 1.1; dragButton(); say('', G.coarse ? 'Держи газ в зелёной зоне, жми ПУСК на зелёный' : 'Держи W в зелёной зоне, жми E на зелёный', 1700); }
  } else if (!G.go) {
    const b = D.cd; D.cd -= dt; G.time = -D.cd; for (const [k, n] of [[1.5, 1], [1, 2], [.5, 3]]) if (b > k && D.cd <= k) { if (!P.foul) setTree(n, 0, 0); snd.beep(520, .12); } if (D.cd <= 0) { G.go = true; if (!P.foul) setTree(0, 1, 0); snd.beep(1040, .4); }
  } else G.time += dt;
  if (D.phase === 'run' || D.phase === 'tree') for (const r of G.racers) {
    const go = r === P ? P.rt : r.ai.go; if (go === null || go === undefined) continue; const t = G.time - go, m = r.slip; r.v.hm = r.v.hm > 0 ? Math.max(0, r.v.hm - dt * .012) : r.v.hm; for (const d of [18.288, 201.168, 402.336]) if (!m[d] && r.dist >= d) m[d] = t - (r.dist - d) / Math.max(1, r.v.vx); if (!m.v100 && r.kmh >= 100) m.v100 = t; if (!r.et && r.dist >= D.len) { r.et = G.time - (r.dist - D.len) / Math.max(1, r.v.vx); r.trap = r.kmh; if (r === P) say(sec(r.et - P.rt, 3) + ' с', Math.round(r.trap) + ' км/ч на финише', 2800); }
  }
  $('tree').hidden = D.phase === 'burn' || G.go && G.time > 2.2;
  // photo finish in slow motion
  const lead = Math.max(P.dist, B.dist), gap = Math.abs(P.dist - B.dist); const near = G.go && !(P.et && B.et) && lead > D.len - 26 && gap < 7; D.slow = lerp(D.slow, near ? .3 : 1, Math.min(1, dt * 12));
  if ((P.et || B.et) && !G.done) { D.cool += dt; if ((P.et && B.et && D.cool > 2.6) || D.cool > 7) dragEnd(); } if (G.go && G.time > 32 && !P.et && !G.done) dragEnd();
}
function dragBrake(r) { const p = roadAt(r.loc.i, r.loc.f), I = r.inp; I.throttle = 0; I.nos = 0; I.brake = r.v.vx > 1 ? .5 : 0; I.hand = r.v.vx < 1 ? 1 : 0; I.steer = clamp(angD(Math.atan2(p.tx, p.tz) - r.v.yaw) * 3 + (r.off0 - r.loc.off) * .05, -1, 1); }
const recKey = () => S.car + '_' + S.dist;
function dragEnd() {
  const B = G.racers[1], win = !P.foul && P.et && (!B.et || P.et < B.et), my = P.et ? P.et - P.rt : 0, bg = B.ai.go || 0; let prize, extra = '', rec = false; if (my && !P.foul && (!S.drag[recKey()] || my < S.drag[recKey()])) { rec = !!S.drag[recKey()]; S.drag[recKey()] = +my.toFixed(3); }
  const boss = D.boss; if (boss) { prize = win ? leaguePrize(S.league) : 400; if (win) { S.league++; extra = S.league < LEAGUE.length ? `Следующий: ${LEAGUE[S.league].n}, ${spec0(LEAGUE[S.league].id).name} ${spec0(LEAGUE[S.league].id).code}.` : 'Лига пройдена. Ты новый король Перевала.'; } } else { S.streak = win ? S.streak + 1 : 0; prize = win ? 2200 * LEVELS[S.level].pay * (1 + Math.min(5, S.streak - 1) * .15) : 300; if (win && S.streak > 1) extra = 'Побед подряд: ' + S.streak + '.'; } pay(prize); if (G.bet) { if (win) { pay(G.bet * 2); extra += ` Ставка сыграла: +${fmt(G.bet)} ₽.`; } else extra += ` Ставка проиграна: −${fmt(G.bet)} ₽.`; G.bet = 0; } if (win) task('drag', 1);
  const z = (x, k = 3) => x > 0 ? sec(x, k) : '—', row = (n, a, b, w) => `<tr><td>${n}</td><td${w === 1 ? ' class="w"' : ''}>${a}</td><td${w === 2 ? ' class="w"' : ''}>${b}</td></tr>`, cmp = (n, a, b, k) => row(n, z(a, k), z(b, k), a > 0 && (!b || a < b) ? 1 : b > 0 ? 2 : 0), nm = r => spec0(r.id).name + ' ' + spec0(r.id).code; const by = P.et && B.et ? Math.abs(P.et - B.et) : 0; D.phase = 'end';
  const cnt = {}; G.sh.forEach(q => cnt[q] = (cnt[q] || 0) + 1); const sh = Object.entries(cnt).map(([k, n]) => k.toLowerCase() + ' ' + n).join(', ');
  endRide(`<h2>${P.foul ? 'Фальстарт' : win ? 'Победа' : 'Поражение'}</h2><p>${P.foul ? 'Ты тронулся до зелёного, заезд отдан сопернику.' : by ? (win ? 'Ты впереди на ' : 'Соперник впереди на ') + sec(by, 3) + ' с.' : ''}${rec ? ' Личный рекорд.' : ''} ${extra}</p><table class="res slip"><tr><th></th><th>Вы</th><th>${B.name}</th></tr>${row('Машина', nm(P), nm(B))}${row('Мощность', P.spec.hp + ' л.с.', B.spec.hp + ' л.с.')}${P.foul ? row('Реакция', 'фальстарт', z(bg)) : cmp('Реакция', P.rt, bg)}${cmp('18 м', P.slip[18.288], B.slip[18.288])}${cmp('0–100 км/ч', P.slip.v100, B.slip.v100, 2)}${D.len > 202 ? cmp('201 м', P.slip[201.168], B.slip[201.168]) : ''}${D.len > 403 ? cmp('402 м', P.slip[402.336], B.slip[402.336]) : ''}${cmp(S.dist + ' м', my, B.et ? B.et - bg : 0)}${row('На финише', P.trap ? Math.round(P.trap) + ' км/ч' : '—', B.trap ? Math.round(B.trap) + ' км/ч' : '—')}</table><p class="dim" style="margin-top:10px">Приз ${fmt(prize)} ₽ игровых.${sh ? ' Переключения: ' + sh + '.' : ''}</p>`, [['В тюнинг', async () => { await home(); tab('tune'); }]], boss && win && S.league < LEAGUE.length ? 'Следующий соперник' : S.league >= LEAGUE.length && D.boss && win ? 'Ещё заезд' : 'Реванш');
}
function dragHud() {
  const B = G.racers[1]; if (!B) return ''; $('dMe').style.transform = `scaleX(${clamp(P.dist / D.len, 0, 1)})`; $('dBot').style.transform = `scaleX(${clamp(B.dist / D.len, 0, 1)})`; const s = $('score');
  if (D.phase === 'burn') s.innerHTML = `<div class="heat"><i style="left:${clamp(P.heat / 1.4, 0, 1) * 100}%"></i></div><small>${P.heat < .1 ? (G.coarse ? 'Держи газ: прогрей шины' : 'Держи W: прогрей шины') : P.heat < .75 ? 'Ещё немного' : P.heat < 1.12 ? 'Идеально, отпускай газ' : 'Перегрев!'}</small>`; else if (s.innerHTML) s.innerHTML = '';
  const d = P.dist - B.dist; return `<b>${sec(Math.max(0, P.rt !== null && !P.foul ? (P.et || G.time) - P.rt : 0))}</b>` + (G.go && Math.abs(d) > .5 && !P.et ? `<br><span class="${d > 0 ? 'good' : 'bad'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(0)} м</span>` : '');
}
// 3D christmas tree, start line, distance boards, finish arch and parked spectators' cars
let DP = null; function dragProps(on) {
  if (!DP) { if (!on) return; DP = { g: new THREE.Group(), bulbs: [], arch: {} }; scene.add(DP.g); const S0 = W.start * W.step - DIST[402], p = roadS(S0), a = Math.atan2(p.tx, p.tz), at = (s, o) => { const q = roadS(S0 + s); return [q.x + q.tz * o, q.y - q.bank * o, q.z - q.tx * o, Math.atan2(q.tx, q.tz)]; };
    const vc = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { lambert: 1, key: 'vc' }), dk = [.045, .043, .04]; const t = at(9, 0), bx = [[t[0], t[1] + 1.35, t[2], .34, 2.3, .16, a, ...dk], [t[0], t[1] + .12, t[2], .7, .24, .7, a, .55, .3, .05]]; const pole = new THREE.Mesh(boxes(bx), vc); pole.castShadow = true; DP.g.add(pole);
    const bg = new THREE.SphereGeometry(.085, 12, 8); for (let k = 0; k < 5; k++) for (const s of [.24, -.24]) { const m = new THREE.MeshBasicMaterial({ color: 0x141210 }), b = new THREE.Mesh(bg, m); b.position.set(t[0] + p.tz * s - p.tx * .1, t[1] + 2.25 - k * .38, t[2] - p.tx * s - p.tz * .1); DP.g.add(b); (DP.bulbs[k] = DP.bulbs[k] || []).push(m); const hd = new THREE.Mesh(boxes([[b.position.x + p.tx * .06, b.position.y, b.position.z + p.tz * .06, .26, .28, .1, a, ...dk]]), vc); DP.g.add(hd); }
    const strip = (s, w, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(10.8, w).rotateX(-Math.PI / 2), patch(new THREE.MeshLambertMaterial({ color: c, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), { lambert: 1, key: 'plain' })); const q = at(s, 0); m.position.set(q[0], q[1] + .035, q[2]); m.rotation.y = q[3]; m.receiveShadow = true; DP.g.add(m); return m; }; strip(0, .22, 0xe8e6e0); strip(-.6, .08, 0xe8e6e0);
    const board = (s, txt) => { const tx = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#f6f1e7'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b1814'; g.fillRect(8, 8, w - 16, h - 16); g.fillStyle = '#ff9433'; g.font = 'italic 800 96px "Sofia Sans Extra Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 5); }); const q = at(s, -7.6), m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .85), patch(new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide }), { lambert: 1, key: 'ban', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(.05+.5*uNight);' })); m.position.set(q[0], q[1] + 1.0, q[2]); m.rotation.y = q[3] + Math.PI; DP.g.add(m); }; for (const s of [100, 200, 300, 500, 600, 700]) board(s, s + ' м');
    for (const k of [201, 804]) { const G2 = new THREE.Group(), q = at(DIST[k], 0), pr = roadS(S0 + DIST[k]), o = x => [q[0] + pr.tz * x, q[2] - pr.tx * x], c1 = o(8.2), c2 = o(-8.2); const fr = new THREE.Mesh(boxes([[c1[0], q[1] + 3, c1[1], .4, 6.4, .4, q[3], ...dk], [c2[0], q[1] + 3, c2[1], .4, 6.4, .4, q[3], ...dk], [q[0], q[1] + 6.2, q[2], 16.8, .2, .5, q[3], ...dk]]), vc); fr.castShadow = true; G2.add(fr); const tx = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#ff9433'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b1814'; g.font = 'italic 800 112px "Sofia Sans Extra Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ФИНИШ  ' + k + ' м', w / 2, h / 2 + 5); }); const b = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 1.9), patch(new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide }), { lambert: 1, key: 'ban', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(.05+.5*uNight);' })); b.position.set(q[0] - pr.tx * .3, q[1] + 5.1, q[2] - pr.tz * .3); b.rotation.y = q[3] + Math.PI; G2.add(b); const ck = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 1).rotateX(-Math.PI / 2), patch(new THREE.MeshLambertMaterial({ color: 0xe8e6e0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), { lambert: 1, key: 'chk2', color: 'vec2 cq=floor(vWP.xz/.68);diffuseColor.rgb*=mod(cq.x+cq.y,2.)<.5?.05:1.;' })); ck.position.set(q[0], q[1] + .035, q[2]); ck.rotation.y = q[3]; G2.add(ck); DP.arch[k] = G2; DP.g.add(G2); }
    DP.at = at; }
  DP.g.visible = on; if (!on) { DP.crowd = null; return; } for (const k in DP.arch) DP.arch[k].visible = +k === +S.dist;
  const ids = CARS.map(c => c.id).filter(i => fleet.t[i]); DP.crowd = []; for (let i = 0; i < Math.min(ids.length, G.tier === 'low' ? 4 : 10); i++) { const id = ids[(i * 3 + 1) % ids.length], s = -14 + i * 6.4, q = DP.at(s, -10.6), inf = G.infos[id]; const y = groundAt(q[0], q[2]); DP.crowd.push({ id, col: new THREE.Color(rndCol(id)), x: q[0], y, z: q[2], yaw: q[3] + Math.PI / 2 * 1 + (Math.random() - .5) * .25 - (i % 3 === 0 ? .5 : 0), bw: inf.box[1][0] - inf.box[0][0], bl: inf.box[1][2] - inf.box[0][2] }); }
}
function dragBulbs() { if (!DP || !DP.g.visible) return; const i = $('tree').children; [0, 1, 2, 3, 4].forEach(k => { const on = i[k].classList.contains('on'); DP.bulbs[k].forEach(m => on ? m.color.setRGB(...(k < 3 ? [9, 5, .5] : k === 3 ? [.6, 9, 1] : [9, .5, .3])) : m.color.setRGB(.03, .026, .02)); }); }
