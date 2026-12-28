// Upgrades change the numbers the physics runs on; the garage figures come from simulated launches.
const PARTS = {
  engine: { name: 'Двигатель', lv: ['Завод', 'Stage 1', 'Stage 2', 'Stage 3'], cost: [0, 6000, 14000, 30000], tip: 'Прошивка, впуск, турбина' },
  tires: { name: 'Шины', lv: ['Завод', 'Спорт', 'Полуслик', 'Слик'], cost: [0, 3000, 7000, 12000], tip: 'Сцепление. Чем мягче, тем быстрее стираются. Слики слабее в дождь' },
  weight: { name: 'Облегчение', lv: ['Завод', '−4 %', '−8 %', '−13 %'], cost: [0, 4000, 9000, 18000], tip: 'Карбон, меньше шумоизоляции' },
  box: { name: 'Коробка', lv: ['Завод', 'Спорт', 'Гоночная'], cost: [0, 5000, 12000], tip: 'Быстрее переключения' },
  susp: { name: 'Подвеска', lv: ['Завод', 'Спорт', 'Койловеры'], cost: [0, 4000, 10000], tip: 'Ниже и жёстче' },
  aero: { name: 'Аэродинамика', lv: ['Завод', 'Спорт', 'Трек'], cost: [0, 5000, 11000], tip: 'Прижимает на скорости, чуть снижает максималку' },
  cool: { name: 'Охлаждение', lv: ['Завод', 'Спорт', 'Гоночное'], cost: [0, 3500, 8000], tip: 'Большой радиатор: мотор дольше держит полный газ' },
  brk: { name: 'Тормоза', lv: ['Завод', 'Спорт', 'Керамика'], cost: [0, 4000, 11000], tip: 'Диски позже перегреваются и быстрее остывают' },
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
  s.cool = [1, 1.18, 1.42][p('cool')] * (spec.cl || 1); s.brk = [1, 1.2, 1.4][p('brk')]; s.bf = (spec.bf || 520) + [0, 70, 170][p('brk')]; s.base = spec.hp / 1.36; s.nos = p('nos') ? Math.round(110 + spec.nm * .16) : 0; s.nosT = [0, 4, 7][p('nos')]; s.fd = spec.fd * (1 + (t.fd || 0) / 100); s.top = p('engine') ? 345 : spec.top; return s;
}
// full-throttle run on a flat road with the game physics: 0-100, 402 m and speed at the line
function simulate(spec, info, wet = 0) {
  const v = new Vehicle(spec, info); v.wet = wet; let t = 0, t100 = 0, q = 0, qv = 0; const dt = 1 / 240; for (const w of v.W) w.h = 0;
  while (t < 30 && !q) { v.step(dt, { throttle: 1, brake: 0, steer: 0, hand: 0 }); t += dt; if (!t100 && v.vx * 3.6 >= 100) t100 = t; if (v.z >= 402.336) { q = t; qv = v.vx * 3.6; } } return { t100: t100 || 30, q: q || 30, qv };
}
const PI = s => Math.round(clamp((s.hp / s.mass * 1000) * .9 + (s.mu - 1) * 260 + (s.drive === 'AWD' ? 25 : s.drive === 'FWD' ? -25 : 0) + s.df * 20, 50, 999)); // class index used to match rivals
if (typeof module !== 'undefined') module.exports = { PARTS, tunedSpec, simulate, defTune, PI };
