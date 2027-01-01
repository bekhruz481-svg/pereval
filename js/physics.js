// Vehicle dynamics: 6-DOF-ish chassis (planar motion + heave/pitch/roll on four springs),
// combined-slip tyres, torque curve, gearbox, diffs, ABS, traction and stability control.
// Axes: yaw 0 looks along +z, +x is the car's LEFT. Positive steer / yaw = left.
const G9 = 9.81;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const TC = 1.45, TB = Math.tan(Math.PI / (2 * TC));
const LATG = 1.46;   // cornering grip over straight-line grip: keeps corners fun on a phone, launches stay true to life
// arrow keys: how fast the held arrow winds the wheel on and off
function STEER(v, st, dl, dt) { const f = clamp((v.vx - 12) / 45, 0, 1), cap = 1 - .08 * f, back = dl === 0 || dl * st < 0, k = dt * (back ? 7.5 : 6.2 - 2.6 * f); return st + clamp(dl * cap - st, -k, k); }
const YK = .93;
const magic = r => Math.sin(TC * Math.atan(TB * r));
const slipFor = f => Math.tan(Math.asin(clamp(f, 0, 1)) / TC) / TB;   // slip that gives this share of the peak force
// tread left 1..0 -> grip; the first half costs almost nothing, bald tyres let go early, in the wet even more
const treadGrip = (l, wet) => 1 - .34 * Math.pow(1 - l, 2) - .22 * wet * (1 - l);

class Vehicle {
  constructor(spec, info) {
    this.s = spec;
    const w = info.wheels, wb = w.FL.c[2] - w.RL.c[2];
    this.wb = wb; this.a = wb * (1 - spec.fw); this.b = wb * spec.fw;
    // model origin sits at the wheelbase centre; cgz = cg position ahead of it
    this.cgz = wb / 2 - this.a;
    // the 3D models are not perfectly even: a few millimetres between left and right would pull the car to one side
    const ev = i => { const [l, r] = i < 2 ? [w.FL, w.FR] : [w.RL, w.RR]; return [(Math.abs(l.c[0]) + Math.abs(r.c[0])) / 2 * (i % 2 ? -1 : 1), (l.r + r.r) / 2]; };
    this.W = ['FL', 'FR', 'RL', 'RR'].map((k, i) => ({
      x: ev(i)[0], z: i < 2 ? this.a : -this.b, r: ev(i)[1], front: i < 2,
      om: 0, sx: 0, sy: 0, fz: spec.mass * G9 / 4, c: 0, pc: 0, h: 0, rot: 0, slip: 0, abs: 1, grip: 1, fx: 0, fy: 0, fd: 1, qb: 0, tg: 1, qt: 0, drv: spec.drive === 'AWD' || (spec.drive === 'FWD') === i < 2 }));
    const m = spec.mass;
    this.m = m; this.Iz = m * this.a * this.b * 1.04; this.Ip = m * 1.75; this.Ir = m * .36;
    const sf = spec.stiff || 1; this.kf = m * spec.fw / 2 * 118 * sf; this.kr = m * (1 - spec.fw) / 2 * 128 * sf;
    this.arbF = m * 26 * sf; this.arbR = m * 14 * sf; this.nosT = spec.nosT || 0; this.drift = false; this.held = false; this.burn = false; this.hm = 0;
    this.Iw = 1.35; this.Ie = .10;
    this.assist = 2;           // 2 DSC on, 1 M Dynamic Mode, 0 off
    this.manual = false; this.wet = 0; this.canRev = false; this.off = false; this.pw = 1; this.revT = 0; this.Te = 0;
    this.D = this.W.filter(w => w.drv); this.R = this.D[0];
    // M xDrive: with stability control off the front axle is let go and only the rear wheels drive
    this.m2 = spec.m2 && spec.drive === 'AWD' ? this.W.slice(2) : null; this.two = false; this.bo = false;
    this.reset(0, 0, 0, 0);
  }
  reset(x, z, yaw, y, v = 0) {
    Object.assign(this, { lc: 0, bo0: false, slipP: 0, x, z, yaw, y: y, vx: v, vy: 0, r: 0, vyy: 0, pitch: 0, roll: 0, wp: 0, wr: 0, steer: 0, gear: 1, rpm: 900, shiftT: 0, tcs: 1, thr: 0, brk: 0, ax: 0, ay: 0, gx: 0, gy: 0, up: 0, hand: 0, limiter: 0, hit: 0, dsc: 0, sinceShift: 1, reverse: false, boost: 0, load: 0, neutral: false, dump: 0, nosOn: false, bog: 0, revT: 0, rr: 0, yi: 0, lu: 0, gust: 0 }); this.nosT = this.s.nosT || 0;
    for (const w of this.W) { w.om = v / w.r; w.c = w.pc = (w.front ? this.m * this.s.fw / 2 * G9 / this.kf : this.m * (1 - this.s.fw) / 2 * G9 / this.kr); w.h = y; w.abs = 1; w.ht = 0; w.tt = 30; w.ps = 0; w.lc = undefined; }
    if (v > 0) { while (this.gear < this.s.gears.length && this.rpmIn(this.gear) > this.s.red * .7) this.gear++; }
  }
  // useful road-wheel lock at this speed: geometry for the grip available plus peak slip angle
  steerLim() { const v = Math.max(3, Math.abs(this.vx)), mu = this.s.mu * (1 - (this.s.wetLoss || .33) * this.wet); return Math.min(.60, .098 + this.wb * mu * this.lat() * G9 / (v * v)); }
  lat() { return this.drift ? 1.04 : (this.assist === 0 ? 1.34 : LATG) + .16 * clamp((Math.abs(this.vx) - 22) / 40, 0, 1); }
  // the highest yaw rate the front tyres and the steering lock allow at this speed
  yawMax() { const v = Math.max(3, Math.abs(this.vx)), W = this.W; let f = 0; for (const w of W) f += w.fz; const mu = this.s.mu * (1 - (this.s.wetLoss || .33) * this.wet) * Math.min(1, (W[0].grip + W[1].grip) / 2) * (W[0].tg + W[1].tg) / 2; return Math.min(mu * this.lat() * clamp(f / this.m, 5, 16) * YK / v, v * .62 / this.wb); }
  rpmIn(g) { const R = this.R.r; return Math.abs(this.vx) / R * this.s.gears[g - 1] * this.s.fd * 9.5493; }
  torque(rpm) { const t = this.s.tq; if (rpm <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (rpm < t[i][0]) { const f = (rpm - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * f; } return rpm < this.s.red + 120 ? t[t.length - 1][1] : 0; }
  // best full-throttle upshift point: where the next gear pulls harder
  optShift(g) { const s = this.s; if (g >= s.gears.length) return s.red; this._os = this._os || {}; if (this._os[g]) return this._os[g]; let r = s.red - 60; const q = s.gears[g] / s.gears[g - 1]; for (let x = s.red * .6; x < s.red - 60; x += 20) if (this.torque(x) < this.torque(x * q) * q) { r = x; break; } return this._os[g] = r; }
  burnGear() { if (this._bg) return this._bg; const s = this.s, need = this.m * G9 * (1 - s.fw) * s.mu * .97; let g = 1; while (g < 3 && s.nm * .9 * s.gears[g] * s.fd * .925 / this.R.r > need) g++; return this._bg = g; }
  // clutch dump from neutral: too few revs bog the engine, too many spin the tyres
  launch() { if (!this.neutral) return; this.neutral = false; this.gear = 1; this.shiftT = 0; const id = this.launchRpm(); const e = (this.rpm - id) / id; this.dump = clamp(e - .08, 0, 1.2) * 1.3; this.bog = clamp(-e * 1.5 - .1, 0, .75); this.boost = this.s.turbo ? clamp(this.rpm / id, 0, 1) : 1; this.sinceShift = 0; }
  launchRpm() { return 850 + (this.s.turbo ? 2300 : 3300); }
  shift(d) { const n = this.gear + d; if (n < 1 || n > this.s.gears.length || this.shiftT > 0) return false; if (d < 0 && this.rpmIn(n) > this.s.red + 150) return false; this.gear = n; this.shiftT = this.s.shift; this.sinceShift = 0; this.shifted = d; return true; }
  autobox(dt) {
    this.sinceShift += dt; if (this.shiftT > 0) return;
    const { red, gears } = this.s, dw = this.two ? this.m2 : this.D, spin = Math.max(dw[0].slip, dw[1].slip), rpm = Math.max(this.rpmIn(this.gear), spin < .3 ? this.rpm : 0), t = this.thr; this.spinT = spin > .5 && this.rpm > red - 260 ? (this.spinT || 0) + dt : 0;
    // burning rubber on the spot or round in circles: stay in the highest gear that still spins the tyres
    if (this.assist === 0 && t > .5 && (this.bo || spin > .8 && this.vx < 11)) { const tg = this.bo ? this.burnGear() : Math.min(2, this.burnGear()); if (this.gear < tg && this.rpm > red - 500 && this.sinceShift > (this.bo ? .5 : .9)) { this.gear++; this.sinceShift = 0; this.shifted = 1; } /* no lift: the spinning wheels carry the revs over */ return; }
    // wheels spinning on the limiter: a driver would take the next gear after a moment
    if (this.spinT > .7 && this.gear < Math.min(3, gears.length)) { this.spinT = 0; this.shift(1); return; }
    const up = 2300 + (red - 330 - 2300) * Math.pow(clamp(t * 1.12, 0, 1), 1.5);
    if (this.gear < gears.length && rpm > up && this.sinceShift > .35 && spin < .5) { const n = this.rpmIn(this.gear + 1); if (n > 1200) this.shift(1); return; }
    if (this.gear > 1 && this.sinceShift > .45 && !(this.assist === 0 && t > .5 && spin > .3)) {
      const n = this.rpmIn(this.gear - 1), low = this.brk > .15 ? 2600 : 1450;
      if (rpm < low && n < red * .8) this.shift(-1);
      else if (t > .8 && n < red * .80) this.shift(-1);
    }
  }
  // inp: throttle 0..1, brake 0..1, steer -1..1 (left +), hand 0/1. W[].h must hold ground heights.
  step(dt, inp) {
    const s = this.s, m = this.m, W = this.W, spd = Math.hypot(this.vx, this.vy);
    // pedals: brake becomes reverse once stopped
    let th = inp.throttle, br = inp.brake;
    if (inp.park) { th = 0; br = 1; this.reverse = false; this.revT = 0; }
    else if (!this.reverse) { if (this.canRev && !this.neutral && br > .3 && th < .1 && Math.abs(this.vx) < .5) { this.revT += dt; if (this.revT > .3) { this.reverse = true; this.revT = 0; } } else this.revT = 0; }
    if (this.reverse) {
      if (th > .1 || this.vx > 2) { if (this.vx > -.9) { this.reverse = false; this.gear = 1; } else { th = 0; br = 1; } }
      else { th = br > .05 && this.vx > -11 ? br * .5 : 0; br = 0; }
    }
    if (th < .02 && br < .02 && spd < .7 && !this.neutral) br = .5; // auto hold
    // gas and brake together at a standstill with the systems off: the front discs hold, the rear tyres burn
    const two = this.two = !!this.m2 && this.assist === 0 && !this.drift; this.bo = this.assist === 0 && !this.reverse && !this.neutral && !this.off && th > .5 && br > .3 && spd < 7 && (s.drive === 'RWD' || two || this.drift); if (this.bo && !this.bo0) this.dump = Math.max(this.dump, 1); this.bo0 = this.bo;
    // flooring it from a standstill drops the clutch at high revs: strong rear-drive cars leave in a cloud
    if (th < .4) this.lc = 0; else if (th > .9 && !this.lc) { this.lc = 1; if (this.assist === 0 && spd < 1.5 && !this.reverse && !this.neutral && !this.bo) this.dump = Math.max(this.dump, .85); }

    if (this.off) th = 0;
    this.thr += clamp(th - this.thr, -dt * 9, dt * 6.5); this.brk += clamp(br - this.brk, -dt * 12, dt * 8);
    this.hand = inp.hand;
    // steering: lock shrinks with speed so full input sits near peak slip
    const mu0 = s.mu * (1 - (s.wetLoss || .33) * this.wet), v = Math.max(3, Math.abs(this.vx));
    const beta = this.vx > 5 ? Math.atan2(this.vy, this.vx) : 0, lim = this.steerLim(); let tgt;
    if (this.drift) {
      tgt = inp.steer * (lim + .09) + clamp(beta, -.5, .5) * (this.vx > 5 ? .62 : 0);
      if (this.vx > 5) { const e = clamp(Math.abs(beta) - .62, 0, 1); tgt += Math.sign(beta) * e * .9; } tgt = clamp(tgt, -.72, .72);
    } else {
      // reference: what a good driver would ask for. It gives way when the car slides further than the assist level allows
      const ym = this.yawMax() * (this.hand ? 1.5 : 1), B = this.hand ? .75 : this.assist ? [0, .20, .085][this.assist] : .52 + .45 * clamp((10 - this.vx) / 6, 0, 1); let want = inp.steer * ym; const over = Math.abs(beta) - B;
      if (over > 0 && this.vx > 5) want += Math.sign(beta) * Math.min(over * [2.2, 4, 7][this.assist], 1) * ym;
      const r1 = this.rr; this.rr += (want - this.rr) * Math.min(1, dt * 13); const dr = (this.rr - r1) / dt, er = this.rr - this.r;
      // braking or pulling front tyres give less side force than asked for: this term adds lock until the car turns as commanded
      if (this.vx < 6 || this.hand || Math.abs(inp.steer) < .02) this.yi *= Math.exp(-dt * 9); else if (Math.abs(this.lu || 0) < .97 || er * this.yi < 0) this.yi = clamp(this.yi + er * 34 * dt, -6, 6);
      // front axle force for that turn plus the correction, turned back into a slip angle
      const f0 = W[0], f1 = W[1], cap = mu0 * this.lat() * Math.max(400, f0.fz * f0.grip * f0.tg + f1.fz * f1.grip * f1.tg), need = ((W[2].fy + W[3].fy) * this.b + this.Iz * (dr + 10 * er + this.yi)) / this.a, u = clamp(need / cap, -1, 1), soft = f0.grip < .7 ? 1.7 : 1;
      const force = Math.atan2(this.vy + this.r * this.a, v) + Math.sign(u) * slipFor(Math.abs(u) * .985) * .116 * soft, k = clamp((this.vx - 4) / 5, 0, 1);
      tgt = clamp(inp.steer * lim * (1 - k) + force * k, -.62, .62); this.lu = u;
    }
    const rate = (this.drift ? 4.6 - clamp(v / 60, 0, 1) * 1.1 : 5) * dt; this.steer += clamp(tgt - this.steer, -rate, rate);
    // --- drivetrain
    if (!this.manual && !this.reverse) this.autobox(dt); else this.sinceShift += dt;
    if (this.shiftT > 0) this.shiftT -= dt;
    const ratio = (this.reverse ? -s.gears[0] * 1.05 : s.gears[this.gear - 1]) * s.fd;
    const awd = s.drive === 'AWD' && !two, drv = two ? this.m2 : this.D;
    let om = 0; for (const w of drv) om += w.om; om /= drv.length;
    const wr = Math.abs(om * ratio) * 9.5493, idle = 850;
    const launch = idle + this.thr * (s.turbo ? 2300 : 3300) * (s.lr || 1);
    let eng = wr, clutch = 1; if (this.off) clutch = 0; else if (wr < launch && (this.gear === 1 || this.bo || this.assist === 0 && this.thr > .7 && this.gear < 3 && spd < 9) || this.reverse && wr < launch) { eng = Math.max(idle, launch); clutch = .96 * (this.reverse ? 1 : s.lr || 1) ** 1.6; }
    if (this.shiftT > 0) clutch = 0;
    if (this.off) { this.rpm += (0 - this.rpm) * Math.min(1, dt * 2.5); if (this.rpm < 30) this.rpm = 0; } if (this.neutral) { clutch = 0; br = this.held ? 1 : br; if (this.held) this.brk = 1; const cut = this.rpm > s.red - 40 ? -4200 : 0; this.rpm += clamp((idle + this.thr * (s.red + 300 - idle) - this.rpm) * 3.2 + cut, -9000, 11000) * dt; eng = this.rpm; }
    if (this.dump > 0) this.dump = Math.max(0, this.dump - dt * .9); if (this.bog > 0) this.bog = Math.max(0, this.bog - dt * .42);
    if (!this.neutral && !this.off) this.rpm += (Math.max(idle, Math.min(eng * (1 - this.bog * .6), s.red + 60)) - this.rpm) * Math.min(1, dt * (this.shiftT > 0 ? 16 : 24));
    if (eng > s.red + 20 && !this.neutral) this.limiter = .05; if (this.limiter > 0) this.limiter -= dt;
    // traction control
    let slip = 0; for (const w of drv) slip = Math.max(slip, w.slip * Math.sign(ratio));
    const cu = Math.min(1, Math.abs(this.ay) / (mu0 * this.lat() * G9)), st = this.assist === 2 ? .098 * (1 - .62 * cu * cu) : this.assist === 1 ? .22 * (1 - .4 * cu * cu) : 9;
    const want = slip > st && !(this.dump > .05) ? clamp(1 - (slip - st) * 5.5, .12, 1) : 1; this.tcs += (want - this.tcs) * Math.min(1, dt * (want < this.tcs ? 40 : 9));
    this.boost += (this.thr - this.boost) * Math.min(1, dt * (s.turbo ? 5 : 30));
    /* no electronic speed limit: air, rolling resistance and the last gear decide */
    let Te = this.limiter > 0 ? 0 : this.torque(Math.max(eng, idle)) * this.thr * (s.turbo ? .62 + .38 * this.boost : 1) * this.tcs * (1 - .4 * this.dsc) * this.pw * (1 - this.bog) * (1 + this.dump * .9);
    this.nosOn = !!inp.nos && !this.off && this.nosT > 0 && this.thr > .5 && eng > 2600 && !this.neutral && this.shiftT <= 0; if (this.nosOn) { this.nosT -= dt; Te += s.nos * (this.limiter > 0 ? 0 : 1) * Math.max(this.tcs, .3); }
    const drag = this.thr < .05 && wr > 1000 && !this.off ? (14 + wr * .0075 * (s.cyl / 7)) : 0; Te -= drag * (this.reverse ? -1 : 1) * (this.reverse ? -1 : 1);
    this.load = Te / s.nm; this.Te = Te;
    const Td = Te * ratio * .925 * clutch;
    const Tq = [0, 0, 0, 0];
    if (awd && !this.drift) { const f = clamp(.36 + (((W[2].om + W[3].om) - (W[0].om + W[1].om)) * .5) * .035, .15, .5) * (this.assist ? 1 : .62) * (1 - .7 * Math.min(1, Math.abs(this.steer) / lim)); Tq[0] = Tq[1] = Td * f / 2; Tq[2] = Tq[3] = Td * (1 - f) / 2; } else { const q = drv[0].front && !this.drift ? 0 : 2; Tq[q] = Tq[q + 1] = Td / 2; }
    { const q = Tq[2] || !drv[0].front ? 2 : 0, lock = clamp((W[q].om - W[q + 1].om) * 260, -Math.abs(Td) * .32 - 90, Math.abs(Td) * .32 + 90) * (q ? 1 : .6); Tq[q] -= lock; Tq[q + 1] += lock; }
    const refl = this.shiftT > 0 ? 0 : this.Ie * ratio * ratio / drv.length;
    // --- vertical: springs
    let Fz = 0, Mp = 0, Mr = 0;
    const cgH = s.cg; const df = .5 * 1.2 * (s.df || 0) * spd * spd;
    for (let i = 0; i < 4; i++) { const w = W[i]; const bh = this.y + this.pitch * -w.z + this.roll * w.x; w.pc = w.c; const k = w.front ? this.kf : this.kr; const rest = (w.front ? m * s.fw : m * (1 - s.fw)) / 2 * G9 / k; w.c = clamp(rest + w.h - bh, -.09, .16); }
    for (let i = 0; i < 4; i++) { const w = W[i], o = W[i ^ 1], k = w.front ? this.kf : this.kr; const cv = clamp((w.c - w.pc) / dt, -1.6, 1.6); const d = 2 * (cv > 0 ? .42 : .62) * Math.sqrt(k * m / 4);
      let f = k * w.c + d * cv + (w.front ? this.arbF : this.arbR) * (w.c - o.c); if (w.c > .115) f += (w.c - .115) * k * 4 + Math.max(0, cv) * d * 2.5; if (w.c <= -.085) f = 0; w.fz = Math.max(0, f); }
    // --- tyres
    let Fx = 0, Fy = 0, Mz = 0, sc = 0; const cs = Math.cos(this.steer), sn = Math.sin(this.steer);
    const cr = .0105 + .0125 * Math.pow(spd / 83, 2.6), bt = this.s.mass * 1.18 * G9 * W[0].r, bkF = s.bkF || 1, LT = this.lat();
    for (let i = 0; i < 4; i++) {
      const w = W[i], ux = this.vx - this.r * w.x, uy = this.vy + this.r * w.z;
      const wx = w.front ? ux * cs + uy * sn : ux, wy = w.front ? -ux * sn + uy * cs : uy;
      const v0 = 2.6, soft = w.grip < .7 ? 1.7 : 1, den = Math.max(Math.abs(wx), v0), kap = (w.om * w.r - wx) / Math.max(den, Math.abs(w.om * w.r) * .55), al = wy / den;
      const kp = .088 * soft, ap = (w.front ? .116 : .108) * soft; const sx = kap / kp, sy = al / ap, rho = Math.hypot(sx, sy) + 1e-6;
      const hot = clamp((w.tt - 140) / 130, 0, 1), F0 = m * G9 / 4, mu = mu0 * w.grip * w.tg * (1 - .20 * hot * hot * (3 - 2 * hot)) * (w.front ? 1 : 1.06 + this.hm) * (1 - .085 * (w.fz / F0 - 1)); const f = mu * w.fz * magic(rho);
      let fx = f * sx / rho * (sx < 0 ? s.bkG || 1.15 : 1.22) * (this.burn ? .1 : 1), fy = -f * sy / rho * (w.grip > .9 ? LT : w.grip > .7 ? 1 + (LT - 1) * .6 : 1 + (LT - 1) * .25); w.slip = kap; w.al = al; w.rho = rho; w.fx = fx; w.fy = fy; sc = Math.max(sc, (rho - 1.1) * Math.min(1, spd / 6 + Math.abs(kap)));
      // brakes + ABS
      let Tb = this.brk * bt * bkF * (w.front ? .31 : this.bo ? 0 : .19) * w.fd; if (kap < -(bkF > 1 ? .100 : .115) && spd > 3 && !this.bo) w.abs = Math.max(.12, w.abs - dt * 16); else w.abs = Math.min(1, w.abs + dt * (bkF > 1 ? 11 : 7)); Tb *= w.abs;
      if (!w.front && this.hand) Tb = Math.max(Tb, bt * .42); const Td0 = Tb + (this.dscB && i === this.dscW ? this.dscB : 0); Tb += w.fz * w.r * (w.grip > .9 ? cr : w.grip > .7 ? .03 : .075);
      if (this.dscB && i === this.dscW) Tb += this.dscB;
      // implicit wheel spin
      const I = this.Iw + (w.drv && !(two && w.front) ? refl : 0), K = Math.max(0, f / rho / kp / Math.max(den, 1) * w.r * w.r);
      let o = w.om + dt * (Tq[i] - fx * w.r) / I / (1 + dt * K / I); const db = dt * Tb / I / (1 + dt * K / I); o = Math.abs(o) <= db ? 0 : o - Math.sign(o) * db; if (this.burn && (awd ? !w.front : w.drv)) o = w.om + (this.thr * 78 - w.om) * Math.min(1, dt * 7); w.om = o; w.rot += o * dt; if (!this.burn) { w.qb += Td0 * Math.abs(o) * dt; const Ps = Math.abs(fx * (o * w.r - wx)) + Math.abs(fy * wy); w.ps = (w.ps || 0) + (Ps - (w.ps || 0)) * Math.min(1, dt * 14); w.qt += Ps * dt * (rho > 1.15 ? 1 : .4); /* tread surface: friction heats it, air and carcass cool it */ w.tt = clamp(w.tt + (Ps * .55 * (1 - .8 * this.wet) - (w.tt - 22) * (95 + 11 * spd)) / 1500 * dt, 10, 320); }
      const X = w.front ? fx * cs - fy * sn : fx, Y = w.front ? fx * sn + fy * cs : fy;
      Fx += X; Fy += Y; Mz += Y * w.z - X * w.x; Fz += w.fz; Mp += w.fz * -w.z; Mr += w.fz * w.x;
    }
    { const pw = Math.max(W[2].ps || 0, W[3].ps || 0, W[0].ps || 0, W[1].ps || 0) / 7e4; this.slipP = pw; this.skid = Math.max(sc, W[2].grip > .9 ? Math.min(1.5, pw) : 0); }
    // stability control: oppose yaw error by braking one wheel
    this.dscB = 0; this.dsc *= 1 - Math.min(1, dt * 8);
    if (this.assist && !this.drift && this.vx > 6 && !this.hand) { const e = this.r - this.rr, lm = this.assist === 2 ? .10 : .30, sl = clamp((Math.abs(beta) - (this.assist === 2 ? .06 : .16)) / .06, 0, 1); if (sl > 0 && Math.abs(e) > lm && Math.sign(e) === Math.sign(this.r)) { const q = Math.min(1, (Math.abs(e) - lm) * 3) * sl; this.dscB = q * 1100; this.dscW = e > 0 ? 1 : 0; Mz -= Math.sign(e) * q * m * (this.assist === 2 ? 3.6 : 2.2); if (q > .15) this.dsc = Math.max(this.dsc, this.assist === 2 ? q : q * .4); } }
    // drift mode: scrubs the last bit of rotation so a slide can be held instead of ending in a spin
    if (this.drift && this.vx > 4) { const b = Math.atan2(this.vy, this.vx), over = Math.abs(b) - .55; if (over > 0 && Math.sign(this.r) !== Math.sign(b)) Mz += Math.sign(b) * Math.min(over * 3.2, 1.6) * this.Iz * 5; Mz -= this.r * this.Iz * .55; }
    // systems off: a slide on the throttle settles at a big angle, only a clumsy one ends in a spin
    if (this.assist === 0 && !this.drift && spd > 1.5 && this.thr > .3 && !this.reverse) { const b = Math.atan2(this.vy, this.vx), lo = clamp((11 - spd) / 6, 0, 1), over = Math.abs(b) - (.62 + .28 * lo); if (over > 0 && Math.sign(this.r) !== Math.sign(b)) Mz += Math.sign(b) * Math.min(over * 2.6, 1.5) * this.Iz * 5; const rm = 1.25 + .85 * lo; if (Math.abs(this.r) > rm) Mz -= Math.sign(this.r) * (Math.abs(this.r) - rm) * this.Iz * 7; }
    // aero, slope
    const q = .5 * 1.2 * s.cda * spd; Fx -= q * this.vx; Fy -= q * this.vy * 2.2; if (this.gust) Fy += m * this.gust;
    const gp = ((W[0].h + W[1].h) - (W[2].h + W[3].h)) / 2 / this.wb, gr = ((W[0].h + W[2].h) - (W[1].h + W[3].h)) / 2 / (W[0].x - W[1].x);
    Fx -= m * G9 * clamp(gp, -.6, .6); Fy -= m * G9 * clamp(gr, -.6, .6); this.gp = gp; this.gr = gr; const climb = (gp * this.vx + gr * this.vy) / Math.max(1, spd); if (climb > .42 && spd > 2) { const k = Math.exp(-dt * (climb - .42) * 14); this.vx *= k; this.vy *= k; }
    // integrate planar
    const ax = Fx / m, ay = Fy / m; this.vx += (ax + this.r * this.vy) * dt; this.vy += (ay - this.r * this.vx) * dt; this.r += Mz / this.Iz * dt;
    if (spd < 1.2 && this.thr < .04) { const d = Math.exp(-dt * (this.brk > .05 || this.hand ? 22 : 5)); this.vx *= d; this.vy *= d; this.r *= d; if (spd < .06) for (const w of W) w.om *= .8; }
    if (spd < 3) { const d = Math.exp(-dt * 6 * (1 - spd / 3)); this.vy *= d; this.r *= Math.exp(-dt * 3 * (1 - spd / 3)); }
    this.yaw += this.r * dt; const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw); this.x += (sy * this.vx + cy * this.vy) * dt; this.z += (cy * this.vx - sy * this.vy) * dt;
    this.ax += (ax + G9 * clamp(gp, -.6, .6) - this.ax) * Math.min(1, dt * 14); this.ay += (ay + G9 * clamp(gr, -.6, .6) - this.ay) * Math.min(1, dt * 14);
    // integrate body (tyre forces act at the ground -> pitch / roll moments)
    const hz = cgH * .82; this.up += (Fz / m - G9 - (1.2 * s.cda * .05 * spd * spd + df) / m) * dt;
    { let on = 0; for (const w of W) if (w.fz > 0) on++; const gv = this.vx * gp + this.vy * gr, hop = this.up - gv; if (on && hop > .7) this.up = gv + .7 + (hop - .7) * Math.exp(-dt * 26); if (this.up < gv - 6) this.up = gv - 6; }
    this.y += this.up * dt;
    this.wp += (Mp * 1 - m * ax * hz) / this.Ip * dt; this.wr += (Mr + m * ay * hz * Math.min(1, 1.24 / LT)) / this.Ir * dt; // pitch>0 nose down, roll>0 left side up
    const p0 = -Math.atan(clamp(gp, -.9, .9)), r0 = Math.atan(clamp(gr, -.9, .9)), pn = this.pitch + this.wp * dt, rn = this.roll + this.wr * dt; this.pitch = clamp(pn, p0 - .09, p0 + .09); this.roll = clamp(rn, r0 - .10, r0 + .10); if (this.pitch !== pn) this.wp *= .6; if (this.roll !== rn) this.wr *= .6;
  }
}
// Tank, consumption, engine and brake disc temperatures of the player's car.
// Fuel follows indicated power (brake power plus friction for the displacement), so the trip computer
// lands near the factory figures when cruising and climbs to 40-70 l/100 km flat out.
// WEAR_J: friction work that takes a tyre from new to bald, about 8-10 minutes of non-stop sliding
const BRK_Q = 1, HEAT = 125, HEAT_K = .0042, WEAR_J = 5e7;
class Vitals {
  constructor(spec, fuel, amb) { this.s = spec; this.tank = spec.tank; this.fuel = clamp(fuel, 0, spec.tank); this.T = 88; this.amb = amb; this.used = 0; this.dist = 0; this.flow = 0; this.avg = 0; this.hot = 0; const pk = kw => Vitals.fuelKW(spec, kw, spec.red * .92), b = pk(spec.base || spec.hp / 1.36); this.peak = Math.pow(b, .45) * Math.pow(pk(spec.hp / 1.36), .55) * (spec.cool || 1);
    // discs: iron mass and surface from the diameter; pads let go above `bf`
    const br = spec.br || [.35, .34], bk = spec.brk || 1; this.bC = br.map((d, i) => (i ? 64 : 80) * d * d * 520 * bk); this.bA = br.map(d => 1.97 * d * d); this.bf = spec.bf || 520; this.bt = [0, 1, 2, 3].map(() => amb + 35); this.bh = amb + 35; this.bcool = spec.brk || 1; this.tw = [1, 1, 1, 1]; this.tk = (spec.wear || 1) / WEAR_J; }
  brakes(dt, v, sp) {
    let mx = 0; for (let i = 0; i < 4; i++) { const w = v.W[i], a = i >> 1, T = this.bt[i], K = T + 273, A = this.amb + 273, h = (55 + 3 * sp) * this.bcool; const out = this.bA[a] * (h * (T - this.amb) + 2.4e-8 * (K ** 4 - A ** 4)); this.bt[i] = clamp(T + (w.qb * BRK_Q - out * dt) / this.bC[a], this.amb, 980); w.qb = 0; w.fd = 1 - .5 * clamp((this.bt[i] - this.bf) / 240, 0, 1); mx = Math.max(mx, this.bt[i]); } this.bh = mx; }
  // tread: rubbed off by the work done in the contact patch, so spinning, sliding and locked wheels eat it, cruising hardly does
  tyres(v) { for (let i = 0; i < 4; i++) { const w = v.W[i]; if (w.grip > .7) this.tw[i] = clamp(this.tw[i] - w.qt * this.tk * (this.noWear ? 0 : this.wm === undefined ? 1 : this.wm), 0, 1); w.qt = 0; w.tg = treadGrip(this.tw[i], v.wet) * (1 - .07 * (w.ht || 0)); } /* a tyre kept at its limit overheats and slowly goes greasy */ this.tl = Math.min(...this.tw); }
  // fk fits part load to the factory cycle; flat out every engine burns what its power costs
  static fuelKW(s, kw, rpm) { const q = clamp((kw / (s.hp / 1.36) - .35) / .5, 0, 1), fk = 1 + ((s.fk || 1) - 1) * (1 - q * q * (3 - 2 * q)), fr = (.95 + rpm * .00021) * 7.96 * s.disp * rpm / 9549, rich = 1 + (s.turbo ? .22 : .14) * clamp(kw / (s.hp / 1.36) - .7, 0, .3) / .3; return Math.max(0, kw + fr) / .375 * rich * fk; }
  step(dt, v) {
    const kw = Math.max(0, v.Te) * v.rpm / 9549, cut = v.thr < .03 && v.rpm > 1500 && Math.abs(v.vx) > 4 || v.off; const f = cut ? 0 : Vitals.fuelKW(this.s, kw, Math.max(v.rpm, 700)); this.flow = f / 8.9; const q = this.flow * dt / 3600; this.fuel = Math.max(0, this.fuel - q * (this.mul || 1)); this.used += q; const sp = Math.hypot(v.vx, v.vy); this.dist += sp * dt;
    const l100 = sp > 3 ? this.flow / (sp * 3.6) * 100 : 0; this.inst = l100; if (this.dist > 60) this.avg = this.used / this.dist * 1e5;
    // coolant: heat follows burnt fuel, the radiator needs airflow, the thermostat holds about 90 degrees
    const air = v.off ? 2.4 : (.34 + .66 * Math.min(1, sp / 42) + .28 * clamp((sp - 42) / 45, 0, 1)) * (this.T > 121 ? .80 : 1), open = clamp((this.T - 86) / 9, .04, 1), H = HEAT_K; this.T += (f / this.peak * HEAT * H - H * air * open * (this.T - this.amb)) * dt; this.T = clamp(this.T, this.amb, 140);
    this.tyres(v); this.brakes(dt, v, sp); if (this.T > 131) this.hot = 1; if (this.T < 106) this.hot = 0; v.pw = this.T > 118 ? 1 - .34 * clamp((this.T - 118) / 10, 0, 1) : 1; v.off = this.hot > 0 || this.fuel <= 0;
  }
}
if (typeof module !== 'undefined') { module.exports = { Vehicle, Vitals }; global.Vehicle = Vehicle; global.clamp = clamp; global.G9 = G9; }
