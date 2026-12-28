// Tyre state: saved per car and per set of tyres, shown on a small chassis card left of the gauges
const TY = { key: '' };
const tyreKey = id => id + ':' + (tune(id).parts.tires || 0);
const tyreOf = id => { const q = S.tyre[tyreKey(id)]; return Array.isArray(q) && q.length === 4 ? q.slice() : [1, 1, 1, 1]; };
const treadPct = l => Math.max(0, Math.round(l * 100));
const treadCol = l => l > .5 ? '#8fd16a' : l > .25 ? '#ffc53d' : '#ff4b36';
const tyreRub = id => TYRE_RUB[tune(id).parts.tires || 0];
// a new set for money; without money a used one, so that nobody is left without tyres
function tyreDeal(id, low) { const c = tyreRub(id); return S.cash >= c ? { c, k: 1, t: `Новая резина ${fmt(c)} ₽` } : low < .55 ? { c: 0, k: .6, t: 'Б/у резина бесплатно' } : null; }
function tyreFit(id, d) { S.cash -= d.c; S.tyre[tyreKey(id)] = [d.k, d.k, d.k, d.k]; if (P && P.vit && P.id === id) { P.vit.tw = [d.k, d.k, d.k, d.k]; P.vit.tl = d.k; } TY.warn = 0; snd.burst(700, .3, .14); save(); }
function drawTyres(V, v, blink) {
  const t = V.tw, sl = v.W.map(w => w.rho > 1.35 && w.fz > 200 && Math.hypot(v.vx, v.vy) + Math.abs(w.om * w.r) > 3 ? 1 : 0), low = V.tl < .12, key = t.map(x => Math.round(x * 100)).join() + sl.join('') + (low ? blink : ''); if (key === TY.key) return; TY.key = key;
  const g = $('gW').getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 132, 204); g.fillStyle = 'rgba(18,16,13,.72)'; g.strokeStyle = low && blink ? '#ff4b36' : 'rgba(246,241,231,.20)'; g.lineWidth = 3; g.beginPath(); g.roundRect(2, 2, 128, 200, 26); g.fill(); g.stroke();
  // chassis: axles and shaft, driven axles lit
  const ax = (y, on) => { g.strokeStyle = on ? '#ff9433' : 'rgba(246,241,231,.38)'; g.lineWidth = on ? 7 : 4; g.beginPath(); g.moveTo(46, y); g.lineTo(86, y); g.stroke(); }, dr = P.spec.drive; g.strokeStyle = 'rgba(246,241,231,.38)'; g.lineWidth = 4; g.beginPath(); g.moveTo(66, 45); g.lineTo(66, 129); g.stroke(); ax(45, dr !== 'RWD'); ax(129, dr !== 'FWD');
  [1, 0, 3, 2].forEach((i, k) => { const [x, y] = [[16, 20], [84, 20], [16, 104], [84, 104]][k], l = clamp(t[i], 0, 1), c = treadCol(l), h = 50; g.save(); g.beginPath(); g.roundRect(x, y, 32, h, 8); g.fillStyle = '#26221c'; g.fill(); g.save(); g.clip(); g.fillStyle = c; g.fillRect(x, y + h * (1 - Math.max(l, .04)), 32, h); g.strokeStyle = 'rgba(18,16,13,.55)'; g.lineWidth = 3; g.beginPath(); for (let q = -8; q < h + 8; q += 12) { g.moveTo(x, y + q + 7); g.lineTo(x + 16, y + q); g.lineTo(x + 32, y + q + 7); } g.stroke(); g.restore(); g.lineWidth = 3; g.strokeStyle = sl[i] ? '#f6f1e7' : 'rgba(246,241,231,.5)'; g.beginPath(); g.roundRect(x, y, 32, h, 8); g.stroke(); g.restore(); });
  g.fillStyle = V.tl > .5 ? '#f6f1e7' : treadCol(V.tl); g.font = '700 40px "Sofia Sans Extra Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(treadPct(V.tl) + ' %', 66, 180);
}
