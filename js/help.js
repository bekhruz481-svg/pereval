// Road help for arrow keys: follows the bend a little, keeps the car from being steered off the asphalt,
// eases off before a corner that is too fast. Two separate helpers: steering (0 none, 1 light, 2 full) and braking (0 or 1).
const LANE = [[0, 'Нет'], [1, 'Лёгкое'], [2, 'Полное']], ABRK = [[0, 'Нет'], [1, 'Да']];
function helpNew(r) {
  const H = { r, pf: [null, null], key: '', turn: null, act: 0, brk: 0 }, W7 = i => wrapI(i) * 7;
  const prof = d => { const v = r.v, key = v.wet + '|' + r.spec.mu; if (H.key !== key || H.n !== W.n) { H.key = key; H.n = W.n; H.pf = [null, null]; } const j = d > 0 ? 0 : 1; if (!H.pf[j]) { const K = W.roadK, n = W.n; if (d > 0) H.pf[0] = speedProfile(r.spec, v.wet, 1, K); else { const q = speedProfile(r.spec, v.wet, 1, Float32Array.from({ length: n }, (_, i) => K[n - 1 - i])); H.pf[1] = Float32Array.from({ length: n }, (_, i) => q[n - 1 - i]); } } return H.pf[j]; };
  // lvl: help level, sg: which arrow is held (-1, 0, 1)
  H.tick = (I, dt, sg, lvl, bk) => {
    const v = r.v, l = r.loc; H.turn = null; H.brk = 0; H.act = 0; if (!l || v.vx < 5 || v.reverse || Math.abs(l.off) > 9) return;
    const R = W.road, spd = v.vx, yv = v.yaw + Math.atan2(v.vy, spd), o0 = l.i * 7, d = Math.cos(yv - Math.atan2(R[o0 + 3], R[o0 + 4])) >= 0 ? 1 : -1, st = W.step, tun = TUN.on;
    const grip = Math.sqrt(clamp((v.W[0].tg + v.W[1].tg + v.W[2].tg + v.W[3].tg) / 4, .4, 1)), at = m => wrapI(l.i + d * Math.round(m / st));
    // the next corner worth a warning: the first place that has to be taken clearly slower than now
    if (!tun && !CTY.on) { const K = W.roadK, a = 11.4 * r.spec.mu * (1 - (r.spec.wetLoss || .33) * v.wet); let b = null; for (let m = 0; m < 40 + spd * 4.2; m += st) { const i = at(m), q = Math.sqrt(a / Math.max(K[i], 1e-4)) * grip; if (b) { if (m - b.m > 70) break; if (q < b.v) { b.v = q; b.i = i; } } else if (q < spd * .97) b = { m, v: q, i }; } if (b && b.v < 62) H.turn = { v: b.v, m: b.m, d: Math.sign(R[b.i * 7 + 5]) * d, hot: spd - Math.sqrt(b.v * b.v + 2 * 7.5 * Math.max(0, b.m - spd * .5)) }; }
    if (!lvl && !bk || I.hand || v.drift) return;
    const fade = clamp((spd - 9) / 7, 0, 1), ym = v.yawMax(), A = lvl > 1 ? .78 : .5;
    // --- steering, worked out as a yaw rate
    let k = 0; for (let q = 0; q < 3; q++) k += R[W7(l.i + d * Math.round((spd * (.16 + .13 * q)) / st)) + 5] / 3; k *= d;
    const oa = W7(l.i + d * Math.round(spd * .10 / st)), he = angD(Math.atan2(R[oa + 3] * d, R[oa + 4] * d) - yv), off = l.off * d; const rf = k * spd;
    let c = I.steer * ym; if (sg) c += rf * .85 * A * (sg * rf > 0 ? .55 : .8); else c += (rf + he * 2.0) * A;
    // the asphalt minus half a car; petrol stations and the tunnel road are open on their side
    let hi = RW - r.bw / 2 - .30, lo = -hi; for (let m = -12; m < 30 + spd * 1.2; m += 12) { const i = at(m), S = W.stationAt && W.stationAt.get(i), z = tun ? 0 : W.jz && W.jz.get(i); if (S && !tun) S.sd * d > 0 ? hi = 24 : lo = -24; if (z) z * d > 0 ? hi = 24 : lo = -24; } if (tun) { hi = 7.6; lo = -7.6; } if (CTY.on) { hi = CTY.WL - r.bw / 2 - .35; lo = r.bw / 2 + .35 - CTY.WR; if (d < 0) { const q = hi; hi = -lo; lo = -q; } }
    const T = .85, g = 2 / (spd * T * T), top = rf + g * (hi - off + spd * he * T), bot = rf + g * (lo - off + spd * he * T), cl = top < bot ? (top + bot) / 2 : clamp(c, bot, top); c += (cl - c) * (lvl > 1 ? 1 : .85);
    if (lvl) { const s = clamp(c / ym, -1, 1); H.act = Math.abs(s - I.steer) * fade; I.steer += (s - I.steer) * fade; }
    // --- speed
    if (tun || CTY.on || !bk) return; const p = prof(d), out = clamp((-off * Math.sign(k) - 1) / 3 + spd * he * Math.sign(k) * .12, 0, 1) * clamp(Math.abs(rf / ym) * 2 - .8, 0, 1), vt = p[at(spd * .22)] * grip * (1 - .12 * out), ov = spd - vt; if (ov > 0) { I.throttle *= clamp(1 - ov / 1.5, 0, 1); if (I.throttle < .5) I.nos = 0; if (ov > .4) { H.brk = clamp(ov * .22, 0, 1); I.brake = Math.max(I.brake, H.brk); I.throttle = 0; } }
  };
  return H;
}
