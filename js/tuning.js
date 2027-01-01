// Upgrades change the numbers the physics runs on; the garage figures come from simulated launches.
const PARTS = {
  engine: { name: 'Двигатель', lv: ['Завод', 'Stage 1', 'Stage 2', 'Stage 3'], cost: [0, 6000, 14000, 30000], tip: 'Прошивка, впуск, турбина' },
  tires: { name: 'Шины', lv: ['Завод', 'Спорт', 'Полуслик', 'Слик'], cost: [0, 3000, 7000, 12000], tip: 'Держат в повороте, на старте и при торможении. Чем мягче, тем быстрее стираются. Слики слабее в дождь' },
  weight: { name: 'Облегчение', lv: ['Завод', '−4 %', '−8 %', '−13 %'], cost: [0, 4000, 9000, 18000], tip: 'Карбон, меньше шумоизоляции' },
  box: { name: 'Коробка', lv: ['Завод', 'Спорт', 'Гоночная'], cost: [0, 5000, 12000], tip: 'Быстрее переключения' },
  susp: { name: 'Подвеска', lv: ['Завод', 'Спорт', 'Койловеры'], cost: [0, 4000, 10000], tip: 'Ниже и жёстче' },
  aero: { name: 'Аэродинамика', lv: ['Завод', 'Спорт', 'Трек'], cost: [0, 5000, 11000], tip: 'Прижимает на скорости, чуть снижает максималку' },
  cool: { name: 'Охлаждение', lv: ['Завод', 'Спорт', 'Гоночное'], cost: [0, 3500, 8000], tip: 'Большой радиатор: мотор дольше держит полный газ' },
  brk: { name: 'Тормоза', lv: ['Завод', 'Спорт', 'Керамика'], cost: [0, 4000, 11000], tip: 'Короче тормозной путь, диски позже перегреваются' },
  nos: { name: 'Закись азота', lv: ['Нет', '4 секунды', '7 секунд'], cost: [0, 8000, 16000], tip: 'Кнопка N₂O сама даёт полный газ' },
  exh: { name: 'Выхлоп', lv: ['Завод', 'Спорт'], cost: [0, 2000], tip: 'Громче, с отстрелами' },
};
const DRIVES = { RWD: ['Задний', 'задний привод'], FWD: ['Передний', 'передний привод'], AWD: ['Полный', 'полный привод'] };
const TYRE_RUB = [1200, 2000, 3500, 5000];
const defTune = spec => ({ color: spec.colors[0][1], finish: 'metallic', rims: 'stock', tint: 0, neon: 'off', fd: 0, parts: {}, own: {} });
function tunedSpec(spec, t) {
  const p = k => (t.parts && t.parts[k]) || 0, e = [1, 1.10, 1.22, 1.40][p('engine')], w = [1, .96, .92, .87][p('weight')], tw = 1 + ([1, 1.12, 1.28, 1.52][p('engine')] - 1) * (spec.turbo ? 1 : .55);
  const s = { ...spec }; s.red = spec.red + [0, 0, 150, 300][p('engine')]; s.tq = spec.tq.map(([r, q]) => [r, q * (spec.turbo ? tw : 1 + (e - 1) * (.6 + .5 * r / spec.red))]); if (s.red > spec.red) s.tq = [...s.tq, [s.red, s.tq[s.tq.length - 1][1] * .97]];
  s.hp = Math.round(Math.max(...s.tq.map(([r, q]) => r * q / 7127)) * spec.hp / Math.max(...spec.tq.map(([r, q]) => r * q / 7127))); s.nm = Math.round(Math.max(...s.tq.map(q => q[1])));
  s.mass = Math.round(spec.mass * w); s.mu = spec.mu + [0, .06, .14, .24][p('tires')]; s.wetLoss = [.33, .34, .40, .50][p('tires')]; s.shift = spec.shift * [1, .6, .3][p('box')];
  s.stiff = [1, 1.25, 1.55][p('susp')]; s.cg = spec.cg - [0, .02, .035][p('susp')]; s.drop = [0, .018, .032][p('susp')]; s.mu += [0, .015, .03][p('susp')]; s.df = [0, .45, 1.0][p('aero')]; s.cda = spec.cda * [1, 1.015, 1.05][p('aero')];
  // drive swap: a transfer case and front shafts add weight, a front-driven car loses the rear half
  if (DRIVES[t.drv] && t.drv !== spec.drive) { s.drive = t.drv; const kg = { RWD: 0, FWD: -5, AWD: 65 }; s.mass += kg[t.drv] - kg[spec.drive]; s.fw += { RWD: 0, FWD: .045, AWD: .015 }[t.drv] - { RWD: 0, AWD: .015 }[spec.drive]; }
  s.wear = [1, 1.15, 1.4, 1.8][p('tires')];
  s.cool = [1, 1.18, 1.42][p('cool')] * (spec.cl || 1); s.brk = [1, 1.2, 1.4][p('brk')]; s.bkF = [1, 1.16, 1.34][p('brk')] * (1 + [0, .05, .11, .18][p('tires')]); s.bkG = [1.15, 1.22, 1.30][p('brk')]; s.lr = 1 + [0, .06, .13, .20][p('tires')]; s.bf = (spec.bf || 520) + [0, 70, 170][p('brk')]; s.base = spec.hp / 1.36; s.nos = p('nos') ? Math.round(110 + spec.nm * .16) : 0; s.nosT = [0, 4, 7][p('nos')]; s.fd = spec.fd * (1 + (t.fd || 0) / 100); return s;
}
// full-throttle run on a flat road with the game physics: 0-100, 402 m and speed at the line
function simulate(spec, info, wet = 0) {
  const v = new Vehicle(spec, info); v.wet = wet; let t = 0, t100 = 0, q = 0, qv = 0; const dt = 1 / 240; for (const w of v.W) w.h = 0;
  while (t < 30 && !q) { v.step(dt, { throttle: 1, brake: 0, steer: 0, hand: 0 }); t += dt; if (!t100 && v.vx * 3.6 >= 100) t100 = t; if (v.z >= 402.336) { q = t; qv = v.vx * 3.6; } } return { t100: t100 || 30, q: q || 30, qv, stop: stopFrom(spec, info, 100) };
}
// top speed with no electronic limiter: the fastest point where some gear still beats air and rolling resistance
function topSpeed(s, info) { const r = (info.wheels.RL.r + info.wheels.RR.r) / 2, tq = Vehicle.prototype.torque; let best = 0; for (const g of s.gears) for (let v = 30; v < 125; v += .25) { const n = v / r * g * s.fd * 9.5493; if (n > s.red) break; const F = tq.call({ s }, n) * g * s.fd * .925 / r, R = .6 * s.cda * v * v + s.mass * 9.81 * (.0105 + .0125 * Math.pow(v / 83, 2.6)); if (F >= R && v > best) best = v; } return best * 3.6; }
// metres from the given speed to a standstill, full pedal, cold discs
function stopFrom(spec, info, kmh) { const v = new Vehicle(spec, info), dt = 1 / 240; for (const w of v.W) w.h = 0; v.reset(0, 0, 0, 0, kmh / 3.6); for (let t = 0; t < .1; t += dt) v.step(dt, { throttle: 0, brake: 0, steer: 0, hand: 0 }); const z = v.z, k = kmh / 3.6 / Math.max(1, v.vx); for (let t = 0; t < 14 && v.vx > .3; t += dt) v.step(dt, { throttle: 0, brake: 1, steer: 0, hand: 0 }); return (v.z - z) * k * k; }
// steady cornering force in g at the given speed
function cornerG(spec, info, kmh) { const v = new Vehicle(spec, info), dt = 1 / 240; for (const w of v.W) w.h = 0; v.reset(0, 0, 0, 0, kmh / 3.6); let a = 0, n = 0; for (let t = 0; t < 1.4; t += dt) { v.step(dt, { throttle: .35, brake: 0, steer: 1, hand: 0 }); if (t > .8) { a += Math.abs(v.r * v.vx); n++; } } return a / n / 9.81; }
// what a part really changes on this very car: the same runs with and without it
function partEffect(k, spec, t, lv, info) {
  const wi = i => tunedSpec(spec, { ...t, parts: { ...t.parts, [k]: i } }), a = wi(0), b = wi(lv), n1 = x => x.toFixed(1).replace('.', ','), pr = (x, y) => Math.max(0, Math.round((y / x - 1) * 100));
  const stop = () => `Тормозной путь со 100: ${n1(stopFrom(a, info, 100))} → ${n1(stopFrom(b, info, 100))} м`, run = () => { const x = simulate(a, info), y = simulate(b, info); return [x, y]; };
  if (k === 'engine') { const [x, y] = run(); return `${a.hp} → ${b.hp} л.с., до 100 за ${n1(x.t100)} → ${n1(y.t100)} с`; }
  if (k === 'weight') { const [x, y] = run(); return `${a.mass} → ${b.mass} кг, до 100 за ${n1(x.t100)} → ${n1(y.t100)} с`; }
  if (k === 'box') { const [x, y] = run(); return `Переключение за ${Math.round(a.shift * 1000)} → ${Math.round(b.shift * 1000)} мс, 402 м на ${(x.q - y.q).toFixed(2).replace('.', ',')} с быстрее`; }
  if (k === 'tires') return `${stop()}, в повороте держат на ${pr(cornerG(a, info, 120), cornerG(b, info, 120))} % лучше`;
  if (k === 'brk') return stop();
  if (k === 'susp') return `В повороте держит на ${pr(cornerG(a, info, 120), cornerG(b, info, 120))} % лучше, крены меньше на ${Math.round((1 - a.stiff / b.stiff) * 100)} %`;
  if (k === 'aero') return `На 200 км/ч держит в повороте на ${pr(cornerG(a, info, 200), cornerG(b, info, 200))} % лучше`;
  if (k === 'cool') return `Мотор остывает на ${Math.round((b.cool / a.cool - 1) * 100)} % быстрее`;
  if (k === 'nos') return `Плюс ${b.nos} Н·м на ${b.nosT} секунд${b.nosT < 5 ? 'ы' : ''}`;
  return 'Меняет только звук';
}
const PI = s => Math.round(clamp((s.hp / s.mass * 1000) * .9 + (s.mu - 1) * 260 + (s.drive === 'AWD' ? 25 : s.drive === 'FWD' ? -25 : 0) + s.df * 20, 50, 999)); // class index used to match rivals
if (typeof module !== 'undefined') module.exports = { PARTS, partEffect, stopFrom, cornerG, topSpeed, tunedSpec, simulate, defTune, PI };
