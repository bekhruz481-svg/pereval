// Lamp switch of the player's car and the photo mode
const LAMPM = ['Авто', 'Выключены', 'Габариты', 'Ближний свет', 'Дальний свет'], LAMPS_S = ['АВТО', 'ВЫКЛ', 'ГАБ', 'БЛИЖ', 'ДАЛЬ'], LORD = [0, 2, 3, 4, 1];
// [front lamps, rear lamps, beam on the road: 0 none, 1 low, 2 high]
function lampState(wn) { return [wn ? [1, 1, 1] : [.35, 0, 0], [0, 0, 0], [.45, .85, 0], [1, 1, 1], [1.6, 1, 2]][S.set.lgt | 0]; }
const LICO = {
  0: '<path d="M10 6c5.500 0 7.500 3 7.500 6s-2 6-7.500 6c-1.500-3.500-1.500-8.500 0-12zM7 8H3M6.500 12H2.500M7 16H3"/>', 1: '<path d="M10 6c5.500 0 7.500 3 7.500 6s-2 6-7.500 6c-1.500-3.500-1.500-8.500 0-12zM4 5l16 14"/>',
  2: '<path d="M9.500 7A5 5 0 0 0 9.500 17zM14.500 7a5 5 0 0 1 0 10zM3.500 8l-1.500-1M3 12H1.300M3.500 16L2 17M20.500 8l1.500-1M21 12h1.700M20.500 16l1.500 1"/>', 3: '<path d="M10 6c5.500 0 7.500 3 7.500 6s-2 6-7.500 6c-1.500-3.500-1.500-8.500 0-12zM7.300 7.200L3 8.700M6.800 10.500L2.500 12M6.800 13.800l-4.300 1.500M7.300 17L3 18.500"/>', 4: '<path d="M10 6c5.500 0 7.500 3 7.500 6s-2 6-7.500 6c-1.500-3.500-1.500-8.500 0-12zM7 7.500H3M6.500 10.500H2.500M6.500 13.500H2.500M7 16.500H3"/>' };
function lampBtn() { const m = S.set.lgt | 0, b = $('bLgt'); b.innerHTML = `<svg viewBox="0 0 24 24">${LICO[m]}</svg><span>${LAMPS_S[m]}</span>`; b.classList.toggle('off', m === 1); b.classList.toggle('hi', m === 4); b.setAttribute('aria-label', 'Фары: ' + LAMPM[m]); }
function lampSet(m) { S.set.lgt = m; lampBtn(); save(); }
function lampNext() { if (G.state !== 'drive') return; lampSet(LORD[(LORD.indexOf(S.set.lgt | 0) + 1) % LORD.length]); snd.burst(1500, .10, .03); say('', 'Фары: ' + LAMPM[S.set.lgt | 0].toLowerCase(), 1100); }

// ---------------------------------------------------------------- photo mode: the world stands still, the camera walks round the car
const PH = { on: 0, a: 0, h: 0, z: 6, f: 38, x: 0, y: 0, p: new Map(), shot: 0, busy: 0 }, LENS = [[62, 'Широкий'], [38, 'Обычный'], [20, 'Портрет']];
function photoOpen() {
  if (G.busy || PH.on || !P) return; const gar = G.state === 'garage'; PH.back = { gar, cam: G.cam, mood: S.mood, lgt: S.set.lgt | 0, st: P.v.steer };
  closeDlg(); G.state = 'photo'; G.cam = 0; document.body.classList.remove('inside'); Object.assign(PH, { on: 1, a: gar ? G.orbit.a : 2.55, h: .10, z: 6.2, f: 38, x: 0, y: 0, shot: 0 }); PH.p.clear(); $('hud').hidden = true; $('garage').hidden = true; $('photo').hidden = false; $('photo').classList.remove('bare'); G.vo = ''; cam.clearViewOffset(); resize(); photoUI(); if (!S.phSeen) { S.phSeen = 1; save(); toast('Один палец вращает камеру, два приближают и сдвигают. Нажми на картинку, чтобы спрятать кнопки', 4600); }
}
async function photoClose() {
  if (!PH.on || PH.busy) return; const b = PH.back; PH.on = 0; $('photo').hidden = true; P.v.steer = b.st; G.cam = b.cam; document.body.classList.toggle('inside', b.cam === 3 && !b.gar); S.set.lgt = b.lgt; lampBtn(); if (S.mood !== b.mood) { PH.busy = 1; S.mood = b.mood; try { await setMood(b.mood, renderer, scene, sun); } finally { PH.busy = 0; } }
  G.vo = ''; resize(); save(); if (b.gar) { G.state = 'garage'; $('garage').hidden = false; ui(); } else { $('hud').hidden = false; G.snap = 1; G.state = 'drive'; pause(); }
}
function photoUI() {
  const B = $('phBar'); B.innerHTML = ''; const seg = (t, items, cur, f) => { const w = el(`<div class="phg"><i>${t}</i><div class="seg"></div></div>`), s = w.lastChild; for (const [k, n] of items) { const b = el(`<button aria-pressed="${k === cur}">${n}</button>`); b.onclick = async () => { await f(k); s.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); }; s.append(b); } B.append(w); };
  seg('Фары', [[1, 'Выкл'], [2, 'Габариты'], [3, 'Ближний'], [4, 'Дальний']], S.set.lgt || (MOODS[S.mood].lights || TUN.on ? 3 : 0), k => { S.set.lgt = k; });
  seg('Время', [['day', 'День'], ['set', 'Закат'], ['night', 'Ночь'], ['rain', 'Дождь']], S.mood, async k => { if (PH.busy || k === S.mood) return; PH.busy = 1; try { S.mood = k; await setMood(k, renderer, scene, sun); G.exp = 0; } finally { PH.busy = 0; } });
  seg('Объектив', LENS, PH.f, k => { PH.f = k; }); const r = el(`<div class="phg"><i>Колёса</i><input type="range" min="-1" max="1" step=".02" value="${(-P.v.steer / .5).toFixed(2)}" aria-label="Поворот колёс"></div>`); r.lastChild.oninput = e => { P.v.steer = -e.target.value * .5; }; B.append(r);
}
// framing stays the same when the lens changes: a longer lens simply steps back
function photoCam(rt, v, asp) {
  const D = PH.z * (asp < 1 ? 1.35 : 1) * .3443 / Math.tan(PH.f * Math.PI / 360), yaw = v.yaw + PH.a, ch = Math.cos(PH.h), rx = Math.cos(yaw), rz = -Math.sin(yaw); cam.near = .12;
  cl.set(rt.position.x + rx * PH.x, v.y + .58 + PH.y, rt.position.z + rz * PH.x); cp.set(cl.x + Math.sin(yaw) * ch * D, cl.y + Math.sin(PH.h) * D, cl.z + Math.cos(yaw) * ch * D);
  if (TUN.on || CTY.on) { const l = locate(cp.x, cp.z), p = roadAt(l.i, l.f), a = CTY.on ? CTY.WL + 12 : 7.6, b = CTY.on ? -CTY.WR - 9 : -7.6, e = l.off - clamp(l.off, b, a); cp.x -= p.tz * e; cp.z += p.tx * e; if (TUN.on) cp.y = Math.min(cp.y, v.y + 6); }
  cp.y = Math.max(cp.y, (P.loc ? groundAt(cp.x, cp.z) : 0) + .16); cam.position.copy(cp); cam.up.set(0, 1, 0); cam.lookAt(cl); cYaw = v.yaw; return PH.f;
}
function photoShot() { if (PH.busy || PH.shot) return; PH.shot = 1; snd.burst(3400, .35, .05, 'highpass'); const f = $('phFlash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 90); }
// called right after the frame is drawn, while the picture is still in the canvas
function photoGrab() { if (!PH.shot || !PH.on) return; PH.shot = 0; renderer.domElement.toBlob(b => { if (b) photoShow(b); else toast('Не получилось сохранить снимок. Попробуй ещё раз'); }, 'image/jpeg', .93); }
function photoShow(b) {
  const n = 'pereval-' + S.car + '-' + Date.now() % 1e7 + '.jpg', url = URL.createObjectURL(b), file = window.File ? new File([b], n, { type: 'image/jpeg' }) : null, can = file && navigator.canShare && navigator.canShare({ files: [file] }), done = () => { closeDlg(); URL.revokeObjectURL(url); };
  const c = dialog(`<div class="shot"><img alt="Снимок ${spec0(S.car).name}"></div>`, [[can ? 'Сохранить или отправить' : 'Скачать', async () => { if (can) { try { await navigator.share({ files: [file] }); done(); } catch (e) { if (e.name !== 'AbortError') toast('Нажми на снимок и держи, чтобы сохранить'); } } else { const a = document.createElement('a'); a.href = url; a.download = n; a.click(); } }, 1], ['Снять ещё', done]]); c.classList.add('wide'); c.querySelector('img').src = url;
}
function bindPhoto() {
  const pad = $('phPad'), Q = PH.p; let mv = 0; pad.addEventListener('pointerdown', e => { e.preventDefault(); Q.set(e.pointerId, [e.clientX, e.clientY]); if (Q.size === 1) mv = 0; try { pad.setPointerCapture(e.pointerId); } catch (x) { } });
  pad.addEventListener('pointermove', e => {
    const o = Q.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; mv += Math.abs(dx) + Math.abs(dy); if (Q.size === 1) { PH.a -= dx * .0065; PH.h = clamp(PH.h + dy * .0045, -.12, 1.2); } else { const q = [...Q.entries()].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(o[0] - q[0], o[1] - q[1]), d1 = Math.hypot(e.clientX - q[0], e.clientY - q[1]); if (d0 > 20 && d1 > 20) PH.z = clamp(PH.z * d0 / d1, 1.6, 16); const k = PH.z * .0009; PH.x = clamp(PH.x - dx * k * .5, -4, 4); PH.y = clamp(PH.y + dy * k * .5, -.5, 2.6); } o[0] = e.clientX; o[1] = e.clientY; });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, e => { if (n === 'pointerup' && Q.size === 1 && mv < 8) $('photo').classList.toggle('bare'); Q.delete(e.pointerId); });
  pad.addEventListener('wheel', e => { PH.z = clamp(PH.z * (1 + e.deltaY * .001), 1.6, 16); }, { passive: true }); $('phShot').onclick = photoShot; $('phX').onclick = photoClose; $('bPhoto').onclick = photoOpen; $('bLgt').onclick = lampNext; lampBtn();
}
