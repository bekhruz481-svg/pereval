// BMW line-up: factory figures drive both the garage cards and the physics.
// tq: [rpm, Nm] full-throttle torque curve. gears + fd: transmission ratios.
const CARS = [
  { id: 'e30', br: [0.280, 0.282], disp: 2.3, tank: 70, l100: 7.8, fk: 0.99, name: 'M3', code: 'E30', year: '1991', engine: '2.3 R4 S14', cyl: 4, hp: 215, nm: 230, mass: 1275, fw: .52, cda: .63, cg: .50, mu: 1.02, drive: 'RWD', box: 'Механика, 5',
    tq: [[900,130],[2000,175],[3500,212],[4600,230],[5800,222],[6750,208],[7300,180]], gears: [3.72,2.40,1.77,1.26,1.0], fd: 3.25, red: 7300, shift: .22, top: 241, t100: 6.7, tone: 1.0,
    colors: [['Brillantrot','#c3120d'],['Alpinweiß','#eceef0'],['Diamantschwarz','#14161a'],['Lachssilber','#a9a39c'],['Macaoblau','#17305e'],['Misanorot','#8f0f16']] },
  { id: 'e39', br: [0.345, 0.328], disp: 4.94, tank: 70, l100: 13.9, fk: 1.09, name: 'M5', code: 'E39', year: '2003', engine: '4.9 V8 S62', cyl: 8, hp: 400, nm: 500, mass: 1870, fw: .52, cda: .69, cg: .55, mu: 1.0, drive: 'RWD', box: 'Механика, 6',
    tq: [[800,300],[1800,410],[2800,470],[3800,500],[5000,480],[6000,455],[6600,425],[7000,385]], gears: [4.23,2.53,1.67,1.23,1.0,.83], fd: 3.15, red: 7000, shift: .22, top: 250, t100: 5.3, tone: .8,
    colors: [['Le-Mans-Blau','#122b78'],['Carbonschwarz','#0e1220'],['Titansilber','#9ea4a8'],['Imolarot','#8d0d14'],['Anthrazit','#3a3d40'],['Alpinweiß','#eceef0']] },
  { id: 'e46', br: [0.325, 0.328], disp: 3.25, tank: 63, l100: 11.9, fk: 1.21, name: 'M3', code: 'E46', year: '2005', engine: '3.2 R6 S54', cyl: 6, hp: 343, nm: 365, mass: 1570, fw: .505, cda: .67, cg: .52, mu: 1.05, drive: 'RWD', box: 'Механика, 6',
    tq: [[900,210],[2000,285],[3000,320],[4000,345],[4900,365],[6000,352],[7000,335],[7900,305],[8100,280]], gears: [4.23,2.53,1.67,1.23,1.0,.83], fd: 3.62, red: 8000, shift: .18, top: 250, t100: 5.2, tone: 1.1,
    colors: [['Phoenixgelb','#c9a800'],['Laguna-Seca-Blau','#1f86c9'],['Imolarot','#8d0d14'],['Carbonschwarz','#0e1220'],['Alpinweiß','#eceef0'],['Titansilber','#9ea4a8']] },
  { id: 'e60', br: [0.374, 0.370], disp: 5.0, tank: 70, l100: 14.4, fk: 1.07, name: 'M5', code: 'E60', year: '2009', engine: '5.0 V10 S85', cyl: 10, hp: 507, nm: 520, mass: 1855, fw: .52, cda: .70, cg: .55, mu: 1.05, drive: 'RWD', box: 'SMG III, 7',
    tq: [[1000,300],[2000,390],[3500,450],[5000,500],[6100,520],[7000,495],[7750,460],[8250,420]], gears: [3.99,2.65,1.81,1.39,1.16,1.0,.83], fd: 3.62, red: 8250, shift: .1, top: 305, t100: 4.7, tone: 1.15,
    colors: [['Silverstone','#8b9aa6'],['Interlagosblau','#13246b'],['Indianapolisrot','#6d0c17'],['Sepangbronze','#6d5b42'],['Schwarz','#0c0d0f'],['Alpinweiß','#eceef0']] },
  { id: 'e92', br: [0.360, 0.350], disp: 4.0, tank: 63, l100: 11.2, fk: 1.01, name: 'M3', code: 'E92', year: '2008', engine: '4.0 V8 S65', cyl: 8, hp: 420, nm: 400, mass: 1680, fw: .512, cda: .67, cg: .51, mu: 1.08, drive: 'RWD', box: 'M DCT, 7',
    tq: [[1000,250],[2000,340],[3900,400],[5500,392],[6500,382],[7500,368],[8300,355],[8400,340]], gears: [4.78,2.93,2.15,1.68,1.39,1.20,1.0], fd: 3.15, red: 8400, shift: .07, top: 280, t100: 4.6, tone: 1.2,
    colors: [['Melbournerot','#9c0f14'],['Interlagosblau','#13246b'],['Jerezschwarz','#101318'],['Alpinweiß','#eceef0'],['Fire Orange','#d8420c'],['Silverstone','#8b9aa6']] },
  { id: 'f82', br: [0.380, 0.370], disp: 2.98, tank: 60, l100: 8.3, fk: 0.87, name: 'M4', code: 'F82', year: '2014', engine: '3.0 R6 битурбо S55', cyl: 6, turbo: 1, hp: 431, nm: 550, mass: 1612, fw: .52, cda: .75, cg: .50, mu: 1.13, drive: 'RWD', box: 'M DCT, 7',
    tq: [[1000,260],[1500,430],[1850,550],[5500,550],[6300,488],[7300,414],[7600,380]], gears: [4.806,2.593,1.701,1.277,1.0,.844,.671], fd: 3.462, red: 7600, shift: .06, top: 280, t100: 4.1, tone: .95,
    colors: [['Austin Yellow','#b59400'],['Yas Marina Blue','#2d8fd0'],['Sakhir Orange','#b93a12'],['Mineral White','#e6e4de'],['Black Sapphire','#0d1118'],['Silverstone','#8b9aa6']] },
  { id: 'f87', br: [0.380, 0.370], disp: 2.98, tank: 52, l100: 9.2, fk: 0.97, name: 'M2 Competition', code: 'F87', year: '2018', engine: '3.0 R6 битурбо S55', cyl: 6, turbo: 1, hp: 410, nm: 550, mass: 1650, fw: .52, cda: .77, cg: .50, mu: 1.13, drive: 'RWD', box: 'M DCT, 7',
    tq: [[1000,250],[1700,430],[2350,550],[5200,550],[6000,480],[7000,411],[7600,365]], gears: [4.806,2.593,1.701,1.277,1.0,.844,.671], fd: 3.462, red: 7600, shift: .06, top: 280, t100: 4.2, tone: .95,
    colors: [['Long Beach Blue','#1463ab'],['Alpine White','#eceef0'],['Sunset Orange','#a5310f'],['Hockenheim Silver','#8f9499'],['Black Sapphire','#0d1118']] },
  { id: 'f90', br: [0.395, 0.380], disp: 4.4, tank: 68, l100: 10.6, fk: 0.88, name: 'M5', code: 'F90', year: '2018', engine: '4.4 V8 битурбо S63', cyl: 8, turbo: 1, hp: 600, nm: 750, mass: 1930, fw: .55, cda: .78, cg: .53, mu: 1.12, drive: 'AWD', box: 'M Steptronic, 8',
    tq: [[1000,380],[1500,640],[1800,750],[5600,750],[6100,690],[6700,629],[7200,560]], gears: [5.0,3.20,2.14,1.72,1.31,1.0,.82,.64], fd: 3.15, red: 7200, shift: .09, top: 305, t100: 3.4, tone: .75,
    colors: [['Marina Bay Blue','#1a3f93'],['Snapper Rocks Blue','#1b7fa8'],['Donington Grey','#4b5257'],['Motegi Red','#7d0e18'],['Alpine White','#eceef0'],['Black Sapphire','#0d1118']] },
  { id: 'f92', br: [0.395, 0.380], disp: 4.4, tank: 68, l100: 10.6, fk: 0.88, name: 'M8 Competition', code: 'F92', year: '2020', engine: '4.4 V8 битурбо S63', cyl: 8, turbo: 1, hp: 625, nm: 750, mass: 1960, fw: .545, cda: .75, cg: .50, mu: 1.14, drive: 'AWD', box: 'M Steptronic, 8',
    tq: [[1000,380],[1500,640],[1800,750],[5800,750],[6200,705],[6700,650],[7200,575]], gears: [5.0,3.20,2.14,1.72,1.31,1.0,.82,.64], fd: 3.15, red: 7200, shift: .08, top: 305, t100: 3.2, tone: .75,
    colors: [['Barcelona Blue','#123f97'],['Brands Hatch Grey','#7f868b'],['Motegi Red','#7d0e18'],['Alpine White','#eceef0'],['Black Sapphire','#0d1118']] },
  { id: 'g82', br: [0.400, 0.380], bf: 640, disp: 2.99, tank: 59, l100: 10.0, fk: 1.04, name: 'M4 CSL', code: 'G82', year: '2022', engine: '3.0 R6 битурбо S58', cyl: 6, turbo: 1, hp: 550, nm: 650, mass: 1650, fw: .525, cda: .80, cg: .48, mu: 1.28, drive: 'RWD', box: 'M Steptronic, 8',
    tq: [[1000,300],[1800,500],[2750,650],[5950,650],[6250,618],[6800,560],[7200,510]], gears: [5.0,3.20,2.14,1.72,1.31,1.0,.82,.64], fd: 3.15, red: 7200, shift: .06, top: 307, t100: 3.7, tone: 1.0,
    colors: [['Frozen Brooklyn Grey','#83898d'],['Alpine White','#eceef0'],['Sapphire Black','#0d1118']] },
];
if (typeof module !== 'undefined') module.exports = { CARS };

// left lamps in car space (metres), measured on the models: inner x y, outer x y, lens radius, depth; tail lamp x y z; ring: 1 round halo, 2 light guides from the texture
const LAMPS = { e30: [.41, .60, .585, .60, .075, 1.88, .56, .65, -2.21, 0], e39: [.44, .5625, .597, .5625, .064, 2.07, .61, .73, -2.40, 1], e46: [.43, .64, .59, .64, .066, 1.92, .56, .78, -2.24, 1], e60: [.545, .665, .672, .665, .05, 2.04, .64, .85, -2.38, 1], e92: [.5125, .61, .64, .61, .05, 1.90, .58, .80, -2.29, 1], f82: [.565, .59, .728, .60, .05, 1.97, .61, .84, -2.29, 2], f87: [.54, .655, .697, .675, .052, 1.98, .64, .80, -2.08, 2], f90: [.60, .645, .765, .645, .05, 2.20, .58, .87, -2.47, 2], f92: [.65, .68, .80, .68, .05, 2.06, .65, .83, -2.28, 2], g82: [.61, .64, .757, .65, .05, 2.07, .64, .84, -2.31, 2] };
// number plates: height, depth, tilt in degrees; rear, then front
const PLATES = { e30: ['M3 E30', .60, 2.181, -12, .41, 2.046, 0], e39: ['M5 E39', .71, 2.450, -14, .39, 2.267, 0], e46: ['M3 E46', .70, 2.277, -11, .47, 2.128, 4], e60: ['M5 E60', .79, 2.482, -16, .47, 2.302, 0], e92: ['M3 E92', .765, 2.313, -15.5, .45, 2.177, 0], f82: ['M4 F82', .785, 2.316, -16, .40, 2.212, 8], f87: ['M2 F87', .73, 2.179, -18.7, .42, 2.140, 8], f90: ['M5 F90', .79, 2.485, -16, .42, 2.347, 7], f92: ['M8 F92', .62, 2.359, -13.5, .46, 2.355, 0], g82: ['M4 CSL', .785, 2.356, -15, .43, 2.272, 3] };
