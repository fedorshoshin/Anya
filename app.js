'use strict';
/* Калькулятор курсовой «Разработка технологической схемы прокладки подземного
   трубопровода участка дождевой канализации» (методичка Б. К. Папова, СГУ, 2023). */

const KEY = 'anya-kursovaya-v2';
const $ = s => document.querySelector(s);
const num = v => (v === '' || v == null) ? NaN : parseFloat(String(v).replace(',', '.'));
const fin = Number.isFinite;
const f = (v, d = 2) => fin(v) ? v.toFixed(d) : '—';
const f0 = v => fin(v) ? Math.round(v).toString() : '—';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const floor2 = v => Math.floor(v * 100 + 1e-7) / 100;
const PI = Math.PI;

/* ---------- данные из методички ---------- */
const soilOf = v => v <= 6 ? 'супесь' : v <= 12 ? 'песчаные' : v <= 18 ? 'лессы' : v <= 24 ? 'глина' : 'суглинок';
const pipeTypeOf = v => v <= 10 ? 'Т' : v <= 20 ? 'ТС' : 'ТБ';
// Табл. 2: крутизна откосов (заложение m) при глубине до 1,5 / 3 / 5 м
const SOILS = {
  'супесь':   { m: [0.25, 0.67, 0.85], kr: 1.12, krTxt: '1,08–1,17' },
  'песчаные': { m: [0.5, 1, 1],        kr: 1.12, krTxt: '1,08–1,17' },
  'лессы':    { m: [0, 0.5, 0.5],      kr: 1.21, krTxt: '1,18–1,24' },
  'глина':    { m: [0, 0.25, 0.5],     kr: 1.27, krTxt: '1,24–1,30' },
  'суглинок': { m: [0, 0.5, 0.75],     kr: 1.21, krTxt: '1,14–1,28' },
};

/* ---------- параметры (значение по умолчанию считается, можно переопределить) ---------- */
const SCHEMA = [
  { g: 'Труба (ГОСТ 6482-2011)', items: [
    { k: 'Dvn', l: 'Внутренний диаметр Dвн', u: 'м', def: (P, S) => S.variant % 2 ? 0.5 : 0.6 },
    { k: 't', l: 'Толщина стенки t', u: 'м', def: () => 0.06, n: 'сверьте с таблицей ГОСТ 6482-2011' },
    { k: 'Dnar', l: 'Наружный диаметр D = Dвн + 2t', u: 'м', ro: true, def: P => P('Dvn') + 2 * P('t') },
    { k: 'Dbell', l: 'Наружный диаметр раструба Do', u: 'м', def: P => P('Dnar') + 0.2, n: 'сверьте с ГОСТ' },
    { k: 'Lp', l: 'Полезная длина трубы', u: 'м', def: () => 5.0 },
  ]},
  { g: 'Траншея и основание (табл. 1, рис. 1–2)', items: [
    { k: 'b', l: 'Ширина траншеи по дну b', u: 'м', def: P => { const D = P('Dnar'); return +(D + (D <= 0.5 ? 0.6 : D <= 1.6 ? 1.0 : 1.4)).toFixed(2); } },
    { k: 'alpha', l: 'Угол охвата трубы α (≥ 90°)', u: '°', def: () => 120 },
    { k: 'hBase', l: 'Высота ЖБ основания от низа трубы', u: 'м', def: () => 0.21, n: '0,20–0,22' },
    { k: 'bBase', l: 'Ширина ЖБ основания (D + 0,1)', u: 'м', def: P => +(P('Dnar') + 0.1).toFixed(2) },
    { k: 'hPrep', l: 'Высота бетонной подготовки', u: 'м', def: () => 0.07 },
    { k: 'bPrep', l: 'Ширина подготовки (осн. + 0,1)', u: 'м', def: P => +(P('bBase') + 0.1).toFixed(2) },
  ]},
  { g: 'Грунт (табл. 2, СП 45.13330.2017)', items: [
    { k: 'm15', l: 'Заложение откоса m при H ≤ 1,5 м', u: '', def: (P, S) => SOILS[soilOf(S.variant)].m[0] },
    { k: 'm3', l: 'm при 1,5 < H ≤ 3 м', u: '', def: (P, S) => SOILS[soilOf(S.variant)].m[1] },
    { k: 'm5', l: 'm при 3 < H ≤ 5 м', u: '', def: (P, S) => SOILS[soilOf(S.variant)].m[2] },
    { k: 'Kr', l: 'Коэффициент разрыхления Kр', u: '', def: (P, S) => SOILS[soilOf(S.variant)].kr, n: S => 'справочно ' + SOILS[soilOf(S.variant)].krTxt + ', уточните по СП 45' },
  ]},
  { g: 'Продольный профиль (задание, СП 32.13330.2018)', items: [
    { k: 'hmin', l: 'Мин. глубина до верха трубы', u: 'м', def: () => 1.6 },
    { k: 'hmax', l: 'Макс. глубина до верха трубы', u: 'м', def: () => 3.0 },
    { k: 'imin', l: 'Минимальный уклон', u: '', def: () => 0.007 },
  ]},
  { g: 'Колодцы (ГОСТ 8020-2016)', items: [
    { k: 'dMH', l: 'Внутренний диаметр колодца', u: 'м', def: () => 1.0 },
    { k: 'dOut', l: 'Наружный диаметр кольца КС10', u: 'м', def: () => 1.16 },
    { k: 'aPit', l: 'Размер дна котлована a = b', u: 'м', def: () => 1.9 },
    { k: 'hTray', l: 'Верх плиты днища ниже лотка', u: 'м', def: () => 0.15 },
    { k: 'hPlate', l: 'Толщина плиты днища ПД10', u: 'м', def: () => 0.15 },
    { k: 'hCrush', l: 'Щебёночная подсыпка под колодец', u: 'м', def: () => 0.10 },
    { k: 'hSlab', l: 'Толщина плиты перекрытия ПП10', u: 'м', def: () => 0.15 },
    { k: 'hHatch', l: 'Высота люка до верха (омоноличивание)', u: 'м', def: () => 0.10 },
    { k: 'hAbove', l: 'Люк выше земли', u: 'м', def: () => 0, n: '0 — в покрытии, 0,2 — незастроенная территория' },
    { k: 'dSlab', l: 'Диаметр плиты перекрытия', u: 'м', def: () => 1.16 },
    { k: 'dHatch', l: 'Наружный диаметр люка', u: 'м', def: () => 0.67 },
  ]},
  { g: 'Приямки (табл. 3)', items: [
    { k: 'lPr', l: 'Длина приямка', u: 'м', def: () => 1.0 },
    { k: 'wPr', l: 'Ширина приямка (Do + 0,5)', u: 'м', def: P => +(P('Dbell') + (P('Dnar') <= 0.64 ? 0.5 : 1.0)).toFixed(2) },
    { k: 'dPr', l: 'Глубина приямка', u: 'м', def: P => P('Dnar') <= 0.64 ? 0.3 : 0.4 },
  ]},
  { g: 'Арматура и опалубка ЖБ основания', items: [
    { k: 'nLong', l: 'Продольных стержней Ø10 А240', u: 'шт', def: () => 6 },
    { k: 'kg10', l: 'Масса 1 м Ø10', u: 'кг/м', def: () => 0.617 },
    { k: 'step6', l: 'Шаг поперечных Ø6 А240', u: 'м', def: () => 0.2 },
    { k: 'kg6', l: 'Масса 1 м Ø6', u: 'кг/м', def: () => 0.222 },
    { k: 'delta', l: 'Толщина доски опалубки δ', u: 'м', def: () => 0.03, n: '0,02–0,03' },
  ]},
];
const ITEM = {};
SCHEMA.forEach(g => g.items.forEach(it => ITEM[it.k] = it));

/* ---------- трасса варианта 7, снята со схемы DWG ----------
   Горизонтали приняты 47–63 м с шагом 1 м (подписей высот в DWG нет).
   Для каждой точки: расстояние от предыдущей, колодец, H1/H2 — соседние
   горизонтали, l — от точки до H1, L — между H1 и H2 (м, по плану М 1:1000),
   red — проектная отметка: ложбину в т. 11–13 подсыпаем, иначе труба
   между колодцами 2 и 3 уходит глубже 3 м. */
const SCHEME = [[0,0,49,50,5.6,16.81],[9.76,1,49,50,9.57,14.85],[10,0,50,51,3.43,14.33],[10,0,50,51,11.55,13.95],[10,0,51,52,5.98,9.62],[10,0,52,53,3.61,10.51],[10,0,53,54,0.07,7.39],[9.98,1,53,54,6.96,9.5],[10,0,53,54,6.53,11.87],[10,0,53,54,3.41,12.26],[10,0,52,53,12.94,13.21,53.15],[10,0,52,53,13.34,15.32,53.40],[10,0,53,54,2.77,8.98,53.65],[10,0,54,55,2.59,4.55],[10.93,1,55,56,8.1,14.08],[10,0,56,57,2.45,12.93],[10,0,56,57,9.02,12.11],[10,0,57,58,3.88,10.3],[10,0,58,59,1.5,11.13],[10,0,58,59,9.21,10.52],[6.95,1,59,60,4.32,12.97],[10.83,0,60,61,7.12,21.63]];
function samplePoints() {
  return SCHEME.map(([d, mh, H1, H2, l, L, red], i) => ({ dist: i ? String(d) : '', black: '', H1: String(H1), H2: String(H2), l: String(l), L: String(L), red: red ? String(red) : '', mh: !!mh }));
}

/* ---------- состояние ---------- */
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch (e) { S = null; }
if (!S || !Array.isArray(S.points)) S = { variant: 7, over: {}, invOver: {}, points: samplePoints(), sample: true };
S.over = S.over || {}; S.invOver = S.invOver || {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };

function makeP() {
  const c = {};
  const P = k => {
    if (k in c) return c[k];
    const it = ITEM[k];
    const o = it.ro ? NaN : num(S.over[k]);
    return (c[k] = fin(o) ? o : it.def(P, S));
  };
  return P;
}

/* ================= РАСЧЁТ ================= */
function compute() {
  const P = makeP();
  const R = { P, err: [] };
  const n = S.points.length;
  if (n < 2) { R.err.push('Нужно минимум 2 точки трассы.'); return R; }

  // точки
  let x = 0;
  const pts = S.points.map((p, i) => {
    const d = i ? num(p.dist) : 0;
    if (i && !(d > 0)) R.err.push(`Точка ${i + 1}: не задано расстояние от предыдущей.`);
    x += fin(d) ? d : 0;
    const H1 = num(p.H1), H2 = num(p.H2), l = num(p.l), L = num(p.L);
    const interp = [H1, H2, l, L].every(fin) && L > 0;
    const black = interp ? H1 + (H2 - H1) * l / L : num(p.black);
    if (!fin(black)) R.err.push(`Точка ${i + 1}: не задана чёрная отметка.`);
    const redIn = num(p.red);
    return { i, no: i + 1, d, x, mh: !!p.mh, interp, H1, H2, l, L, black, red: fin(redIn) ? redIn : black, redSet: fin(redIn) };
  });
  R.pts = pts;
  if (R.err.length) return R;

  // ключевые точки: начало, колодцы, конец
  const keys = pts.filter((p, i) => i === 0 || i === n - 1 || p.mh).map(p => p.i);
  const mhNo = {}; let c = 0; pts.forEach(p => { if (p.mh) mhNo[p.i] = ++c; });
  R.keys = keys; R.mhNo = mhNo;
  const Dvn = P('Dvn'), t = P('t'), D = P('Dnar'), Rr = D / 2;
  const hmin = P('hmin'), hmax = P('hmax'), imin = P('imin');

  // направление потока: от более высокой (красная отметка) точки к более низкой
  const upFirst = pts[0].red >= pts[n - 1].red;
  R.upFirst = upFirst;
  const gp = pts.map(p => p.red - hmin - Dvn - t); // наибольшая допустимая отметка лотка
  const ord = upFirst ? keys.slice() : keys.slice().reverse();
  // Подбор отметок лотка в ключевых точках перебором (шаг 1 см): минимум площади
  // выемки по всей трассе при глубине до верха трубы ≥ hmin и уклоне ≥ imin.
  // Глубина > hmax допускается только со штрафом (если иначе нельзя).
  const bW = P('b'), zOff = t + P('hBase') + P('hPrep');
  const mOf0 = H => H <= 1.5 ? P('m15') : H <= 3 ? P('m3') : P('m5');
  const w = pts.map((p, i) => ((i < n - 1 ? pts[i + 1].x - p.x : 0) + (i ? p.x - pts[i - 1].x : 0)) / 2);
  const ptCost = (i, v) => {
    const H = pts[i].black - (v - zOff);
    const ex = (pts[i].red - v - Dvn - t) - hmax;
    return w[i] * H * (bW + mOf0(H) * H) + (ex > 0.005 ? 1e4 * ex : 0);
  };
  const solve = cand => {
    let cost = cand[0].map(v => ptCost(ord[0], v));
    const back = [null];
    for (let j = 1; j < ord.length; j++) {
      const p = ord[j - 1], k = ord[j], len = Math.abs(pts[k].x - pts[p].x);
      const lo = Math.min(p, k), hi = Math.max(p, k);
      const mids = [];
      for (let i = lo + 1; i < hi; i++) mids.push([i, Math.abs(pts[i].x - pts[p].x) / len]);
      const nc = new Array(cand[j].length).fill(Infinity), bk = new Array(cand[j].length).fill(-1);
      cand[j].forEach((v, vi) => {
        const base = ptCost(k, v);
        for (let ui = 0; ui < cand[j - 1].length; ui++) {
          const u = cand[j - 1][ui];
          if (!fin(cost[ui]) || u - v < imin * len - 1e-6) continue;
          let c = cost[ui] + base, ok = true;
          for (const [i, r] of mids) {
            const iv = u + (v - u) * r;
            if (iv > gp[i] + 1e-6) { ok = false; break; }
            c += ptCost(i, iv);
          }
          if (ok && c < nc[vi]) { nc[vi] = c; bk[vi] = ui; }
        }
      });
      cost = nc; back.push(bk);
    }
    let vi = cost.indexOf(Math.min(...cost));
    if (!fin(cost[vi])) return null;
    const res = [];
    for (let j = ord.length - 1; j >= 0; j--) { res[j] = cand[j][vi]; if (j) vi = back[j][vi]; }
    return res;
  };
  // сначала грубо (шаг 5 см), затем уточнение ±10 см с шагом 1 см
  const grid = (step, J, around) => ord.map((k, j) => {
    const o = num(S.invOver[k]);
    if (fin(o)) return [o];
    const top = floor2(gp[k]);
    const hiV = around ? Math.min(top, around[j] + 0.10) : top;
    const loV = around ? around[j] - 0.10 : top - J * step;
    const out = [];
    for (let v = hiV; v >= loV - 1e-9; v -= step) out.push(+v.toFixed(2));
    return out;
  });
  const coarse = solve(grid(0.05, 120));
  const best = coarse ? solve(grid(0.01, 0, coarse)) || coarse : solve(grid(0.01, 600));
  if (!best) {
    R.err.push('Не удалось подобрать положение трубы с уклоном ≥ ' + imin + ' и глубиной ≥ ' + hmin + ' м. Проверьте отметки или ручные значения лотка.');
    return R;
  }
  const inv = {}, invAuto = {};
  ord.forEach((k, j) => { inv[k] = invAuto[k] = best[j]; });
  R.inv = inv; R.invAuto = invAuto;

  // отметки лотка во всех точках (линейно между ключевыми)
  for (let j = 0; j < keys.length - 1; j++) {
    const a = keys[j], b = keys[j + 1];
    for (let i = a; i <= b; i++) {
      const s = pts[b].x - pts[a].x;
      pts[i].inv = s > 0 ? inv[a] + (inv[b] - inv[a]) * (pts[i].x - pts[a].x) / s : inv[a];
    }
  }

  // участки между ключевыми точками
  R.segs = [];
  for (let j = 0; j < keys.length - 1; j++) {
    const a = keys[j], b = keys[j + 1];
    const len = pts[b].x - pts[a].x;
    const drop = upFirst ? inv[a] - inv[b] : inv[b] - inv[a];
    const i = len > 0 ? drop / len : NaN;
    const cut = (pts[a].mh ? P('dMH') / 2 : 0) + (pts[b].mh ? P('dMH') / 2 : 0);
    const Lpipe = Math.max(0, len - cut);
    const nP = Math.ceil(Lpipe / P('Lp') - 1e-9);
    R.segs.push({ a, b, len, drop, i, cut, Lpipe, nP, joints: Math.max(0, nP - 1) });
  }

  // геометрия сечения
  const alpha = P('alpha') * PI / 180;
  const hseg = Rr * (1 - Math.cos(alpha / 2));
  const segA = Rr * Rr / 2 * (alpha - Math.sin(alpha));
  const hBaseTot = P('hBase') + hseg;
  const Abase = P('bBase') * hBaseTot - segA;
  const Aprep = P('bPrep') * P('hPrep');
  const Apipe = PI * Rr * Rr;
  const hc = P('hPrep') + P('hBase') + Rr; // от дна траншеи до центра трубы
  const b = P('b');
  const mOf = H => H <= 1.5 ? P('m15') : H <= 3 ? P('m3') : P('m5');
  Object.assign(R, { hseg, segA, hBaseTot, Abase, Aprep, Apipe, hc, b, alpha, Rr, D });

  pts.forEach(p => {
    p.top = p.inv + Dvn + t;               // шелыга (верх трубы снаружи)
    p.depthTop = p.red - p.top;            // глубина до верха трубы
    p.zb = p.inv - t - P('hBase') - P('hPrep'); // дно траншеи
    p.H = p.black - p.zb;                  // глубина выемки
    p.m = mOf(p.H);
    p.F = p.H * (b + p.m * p.H);           // площадь выемки
    p.B = b + 2 * p.m * p.H;               // ширина поверху
    p.Fc = hc * (b + p.m * hc);            // площадь выемки до центра трубы
    p.Agr = p.Fc - Aprep - Abase - Apipe / 2;     // гравийно-галечниковый грунт
    p.Aloc = p.F - p.Fc - Apipe / 2;              // местный грунт
  });

  // участки между соседними профилями
  R.parts = [];
  for (let i = 0; i < n - 1; i++) {
    const p = pts[i], q = pts[i + 1], l = q.x - p.x;
    R.parts.push({ p, q, l, V: l * (p.F + q.F) / 2, Vloc: l * (p.Aloc + q.Aloc) / 2, Vgr: l * (p.Agr + q.Agr) / 2, S: l * (p.B + q.B) / 2 });
  }
  const sum = (arr, k) => arr.reduce((s, o) => s + o[k], 0);
  R.Vtr = sum(R.parts, 'V'); R.VlocTr = sum(R.parts, 'Vloc'); R.Vgr = sum(R.parts, 'Vgr'); R.Splan = sum(R.parts, 'S');

  // колодцы
  const a = P('aPit');
  R.wells = pts.filter(p => p.mh).map(p => {
    const pitBottom = p.inv - P('hTray') - P('hPlate') - P('hCrush');
    const Hk = p.black - pitBottom, mk = mOf(Hk), a1 = a + 2 * Hk * mk;
    const Vk = Hk / 6 * ((2 * a + a1) * a + (2 * a1 + a) * a1);
    const Vtrp = a * p.F;
    const widen = Math.max(0, Vk - Vtrp);
    const Hr = (p.red + P('hAbove') - P('hHatch') - P('hSlab')) - (p.inv - P('hTray'));
    const Hround = Math.max(0.3, Math.round(Hr / 0.3 + 1e-9) * 0.3);
    let rest = Hround;
    const n9 = Math.floor(rest / 0.9 + 1e-6); rest -= n9 * 0.9;
    const n6 = Math.floor(rest / 0.6 + 1e-6); rest -= n6 * 0.6;
    const n3 = Math.max(0, Math.round(rest / 0.3));
    const Vmh = a * a * P('hCrush') + PI * (P('dOut') / 2) ** 2 * (p.black - pitBottom - P('hCrush'));
    return { p, no: mhNo[p.i], pitBottom, Hk, mk, a1, Vk, Vtrp, widen, Hr, Hround, n9, n6, n3, Vmh };
  });
  R.Vkotl = sum(R.wells, 'widen');
  R.VmhAll = sum(R.wells, 'Vmh');
  const nW = R.wells.length;

  // трубы, приямки, основание
  R.Lpipe = sum(R.segs, 'Lpipe'); R.nPipes = sum(R.segs, 'nP'); R.nPr = sum(R.segs, 'joints');
  R.Vpr1 = P('lPr') * P('wPr') * P('dPr');
  R.Vpr = R.nPr * R.Vpr1;
  R.Lbase = Math.max(0, R.Lpipe - R.nPr * P('lPr'));
  R.Vbase = Abase * R.Lbase; R.Vprep = Aprep * R.Lbase; R.VpipeOut = Apipe * R.Lpipe;
  R.pieces = R.segs.length + R.nPr;
  R.Aform = 2 * R.Lbase * (P('hPrep') + hBaseTot) + 2 * R.pieces * (P('bPrep') * P('hPrep') + P('bBase') * hBaseTot);
  R.Vform = R.Aform * P('delta');
  R.L10 = P('nLong') * R.Lbase; R.m10 = R.L10 * P('kg10');
  R.ls6 = P('bBase') + 2 * hBaseTot; R.n6 = Math.ceil(R.Lbase / P('step6')) + R.pieces;
  R.L6 = R.n6 * R.ls6; R.m6 = R.L6 * P('kg6');
  R.Aiso = 2 * PI * D * R.Lpipe;
  R.Vhatch = nW * PI / 4 * (P('dSlab') ** 2 - P('dHatch') ** 2) * P('hHatch');
  R.Vcrush = R.Vpr + nW * a * a * P('hCrush');
  R.rings = { n9: sum(R.wells, 'n9'), n6: sum(R.wells, 'n6'), n3: sum(R.wells, 'n3') };

  // итоги
  R.V = R.Vtr + R.Vkotl + R.Vpr;
  R.Vtrub = R.VpipeOut + R.Vbase + R.Vprep + R.Vpr;
  R.Vvyv = R.Vtrub + R.VmhAll;
  R.Vobr = (R.V - R.Vvyv) * P('Kr');
  R.Vloc = R.Vobr - R.Vgr;
  return R;
}

/* ================= ОТРИСОВКА ================= */
const FB = (title, ...lines) => `<div class="f">${title ? `<span class="t">${title}</span>` : ''}${lines.join('<br>')}</div>`;
const copyBtn = id => `<button type="button" class="ghost copy" data-copy="${id}">Копировать для Excel</button>`;

function renderVariant() {
  const sel = $('#variant');
  if (!sel.options.length) for (let v = 1; v <= 30; v++) sel.add(new Option(v, v));
  sel.value = S.variant;
  const v = S.variant;
  $('#variant-info').innerHTML = [
    `Грунт: <b>${soilOf(v)}</b>`, `Тип трубы: <b>${pipeTypeOf(v)}</b>`,
    `Dвн = <b>${v % 2 ? 500 : 600} мм</b>`, `Глубина до верха трубы: <b>1,6–3,0 м</b>`,
  ].map(s => `<span class="chip">${s}</span>`).join('');
}

function renderParams() {
  const P = makeP();
  $('#params').innerHTML = SCHEMA.map(g => `<div class="pgroup"><h3>${g.g}</h3><div class="pgrid">${g.items.map(it => {
    const over = !it.ro && S.over[it.k] !== undefined && S.over[it.k] !== '';
    const note = typeof it.n === 'function' ? it.n(S) : it.n;
    return `<label class="param${over ? ' over' : ''}"><span>${it.l}${it.u ? ', ' + it.u : ''}</span>
      <span class="pin"><input inputmode="decimal" data-p="${it.k}" value="${over ? esc(S.over[it.k]) : +P(it.k).toFixed(4)}"${it.ro ? ' disabled' : ''}>
      ${over ? `<button type="button" class="icon" data-reset="${it.k}" aria-label="Вернуть по умолчанию" title="Вернуть по умолчанию">↺</button>` : ''}</span>
      ${note ? `<small>${note}</small>` : ''}</label>`;
  }).join('')}</div></div>`).join('');
}

function renderPoints() {
  const head = `<thead><tr><th>№</th><th>Колодец</th><th>Расст. от пред., м</th><th>Чёрная отм., м</th><th>Красная отм., м</th><th>H₁ гориз.</th><th>H₂ гориз.</th><th>l — от H₁ до точки</th><th>L — между H₁ и H₂</th><th></th></tr></thead>`;
  const rows = S.points.map((p, i) => `<tr data-i="${i}">
    <td>${i + 1}</td>
    <td><label class="chk"><input type="checkbox" data-k="mh" ${p.mh ? 'checked' : ''} aria-label="Колодец в точке ${i + 1}"></label></td>
    <td>${i ? `<input inputmode="decimal" data-k="dist" value="${esc(p.dist)}">` : '0'}</td>
    <td><input inputmode="decimal" data-k="black" value="${esc(p.black)}"></td>
    <td><input inputmode="decimal" data-k="red" value="${esc(p.red)}" placeholder="= чёрн."></td>
    <td><input inputmode="decimal" data-k="H1" value="${esc(p.H1)}"></td>
    <td><input inputmode="decimal" data-k="H2" value="${esc(p.H2)}"></td>
    <td><input inputmode="decimal" data-k="l" value="${esc(p.l)}"></td>
    <td><input inputmode="decimal" data-k="L" value="${esc(p.L)}"></td>
    <td><button type="button" class="icon" data-del="${i}" aria-label="Удалить точку ${i + 1}">✕</button></td></tr>`).join('');
  $('#pts').innerHTML = head + '<tbody>' + rows + '</tbody>';
  $('#sample-note').hidden = !S.sample;
  syncInterpInputs();
}

// если отметка считается интерполяцией — показываем результат в поле «Чёрная» и блокируем его
function syncInterpInputs(R) {
  document.querySelectorAll('#pts tbody tr').forEach(tr => {
    const i = +tr.dataset.i, p = S.points[i];
    const inp = tr.querySelector('[data-k=black]');
    const ok = ['H1', 'H2', 'l', 'L'].every(k => fin(num(p[k]))) && num(p.L) > 0;
    inp.disabled = ok;
    if (ok) inp.value = f(num(p.H1) + (num(p.H2) - num(p.H1)) * num(p.l) / num(p.L));
    else if (inp.value !== p.black) inp.value = p.black;
  });
}

function renderAll() {
  syncInterpInputs();
  const R = compute();
  const outIds = ['relief', 'cross', 'long', 'ozr', 'wells', 'mat', 'total'];
  if (R.err.length) {
    const msg = `<div class="warn">Заполните трассу, чтобы получить расчёт:<br>${R.err.slice(0, 6).map(esc).join('<br>')}${R.err.length > 6 ? '<br>…' : ''}</div>`;
    outIds.forEach(id => $('#' + id).innerHTML = msg);
    $('#interp').innerHTML = '';
    return;
  }
  const P = R.P;
  renderInterp(R);
  renderRelief(R);
  renderCross(R, P);
  renderLong(R, P);
  renderOzr(R, P);
  renderWells(R, P);
  renderMat(R, P);
  renderTotal(R, P);
  if (window.scheduleDrawing) window.scheduleDrawing();
}

function renderInterp(R) {
  const list = R.pts.filter(p => p.interp);
  $('#interp').innerHTML = list.length ? `<details open><summary>Интерполяция отметок (рис. 3) — ${list.length} точ.</summary>${list.map(p =>
    FB(`Точка ${p.no}`, `H<sub>x</sub> = H₁ + (H₂ − H₁)·l/L = ${f(p.H1)} + (${f(p.H2)} − ${f(p.H1)})·${f(p.l)}/${f(p.L)} = <b>${f(p.black)} м</b>`)).join('')}</details>` : '';
}

function renderRelief(R) {
  const p = R.pts, n = p.length;
  const hs = p.map(q => q.black);
  const Hmax = Math.max(...hs), Hmin = Math.min(...hs), Ltot = p[n - 1].x;
  const iv = [];
  for (let i = 1; i < n; i++) iv.push({ a: p[i - 1], b: p[i], i: (p[i].black - p[i - 1].black) / (p[i].x - p[i - 1].x) * 1000 });
  const abs = iv.map(o => Math.abs(o.i));
  const imax = Math.max(...abs), iminv = Math.min(...abs);
  const iavg = (p[n - 1].black - p[0].black) / Ltot * 1000;
  const cls = v => v < 50 ? 'слабопересечённое плато (< 50 ‰)' : v < 100 ? 'пересечённое плато (50–100 ‰)' : v < 200 ? 'сильнопересечённый рельеф (100–200 ‰)' : 'резкопересечённый рельеф (> 200 ‰)';
  const maxI = iv[abs.indexOf(imax)];
  $('#relief').innerHTML = `
    <p>Значения для раздела «Исходные данные и их анализ» — по оси трубопровода. Виды поверхностей (склон, холм, гребень, тальвег) определите по своей схеме горизонталей.</p>
    ${FB('Абсолютный перепад отметок по оси', `ΔH = H<sub>max</sub> − H<sub>min</sub> = ${f(Hmax)} − ${f(Hmin)} = <b>${f(Hmax - Hmin)} м</b>`)}
    ${FB('Длина трассы', `L = Σl = <b>${f(Ltot)} м</b>`)}
    ${FB('Средний уклон по оси', `i<sub>ср</sub> = (H<sub>кон</sub> − H<sub>нач</sub>)/L = (${f(p[n - 1].black)} − ${f(p[0].black)})/${f(Ltot)} = ${f(iavg / 1000, 4)} = <b>${f(Math.abs(iavg), 1)} ‰</b>`)}
    ${FB('Максимальный уклон по оси', `i<sub>max</sub> = |ΔH|/l = |${f(maxI.b.black)} − ${f(maxI.a.black)}|/${f(maxI.b.x - maxI.a.x)} = <b>${f(imax, 1)} ‰</b> (участок ${maxI.a.no}–${maxI.b.no})`)}
    ${FB('Минимальный уклон по оси', `i<sub>min</sub> = <b>${f(iminv, 1)} ‰</b>`)}
    <p>Характер рельефа по среднему уклону: <b>${cls(Math.abs(iavg))}</b>.</p>
    <details><summary>Уклоны по всем участкам</summary>
      <div class="wrap"><table id="t-slopes"><thead><tr><th>Участок</th><th>l, м</th><th>ΔH, м</th><th>i, ‰</th></tr></thead><tbody>
      ${iv.map(o => `<tr><td>${o.a.no}–${o.b.no}</td><td>${f(o.b.x - o.a.x)}</td><td>${f(o.b.black - o.a.black)}</td><td>${f(o.i, 1)}</td></tr>`).join('')}
      </tbody></table></div>${copyBtn('t-slopes')}</details>`;
}

function renderCross(R, P) {
  const D = R.D, a = P('alpha');
  $('#cross').innerHTML = `
    <h3>Размеры траншеи (табл. 1, рис. 1)</h3>
    ${FB('Наружный диаметр трубы', `D = Dвн + 2t = ${f(P('Dvn'))} + 2·${f(P('t'))} = <b>${f(D)} м</b>`)}
    ${FB('Наименьшая ширина траншеи (раструбные ЖБ трубы, укладка отдельными трубами)',
      `${D <= 0.5 ? 'D ≤ 0,5 м → b = D + 0,6' : D <= 1.6 ? '0,5 < D ≤ 1,6 м → b = D + 1,0' : 'D > 1,6 м → b = D + 1,4'} = ${f(D)} + ${D <= 0.5 ? '0,6' : D <= 1.6 ? '1,0' : '1,4'} = <b>${f(R.b)} м</b>`)}
    ${FB(`Крутизна откосов (табл. 2, грунт «${soilOf(S.variant)}»)`, `H ≤ 1,5 м: 1:${P('m15')}; H ≤ 3 м: 1:${P('m3')}; H ≤ 5 м: 1:${P('m5')}`)}
    <h3>ЖБ основание и бетонная подготовка (рис. 2)</h3>
    ${FB('Ширина ЖБ основания и подготовки', `b<sub>осн</sub> = D + 0,1 = ${f(D)} + 0,1 = <b>${f(P('bBase'))} м</b>`, `b<sub>подг</sub> = b<sub>осн</sub> + 0,1 = <b>${f(P('bPrep'))} м</b>`)}
    ${FB(`Высота охвата трубы основанием при α = ${a}°`, `h<sub>α</sub> = R·(1 − cos(α/2)) = ${f(R.Rr, 3)}·(1 − cos ${a / 2}°) = <b>${f(R.hseg, 3)} м</b>`)}
    ${FB('Площадь сегмента трубы, «утопленного» в основание', `S<sub>сегм</sub> = R²/2·(α − sin α) = ${f(R.Rr, 3)}²/2·(${f(R.alpha, 4)} − ${f(Math.sin(R.alpha), 4)}) = <b>${f(R.segA, 4)} м²</b>`)}
    ${FB('Площадь сечения ЖБ основания', `A<sub>осн</sub> = b<sub>осн</sub>·(h<sub>осн</sub> + h<sub>α</sub>) − S<sub>сегм</sub> = ${f(P('bBase'))}·(${f(P('hBase'))} + ${f(R.hseg, 3)}) − ${f(R.segA, 4)} = <b>${f(R.Abase, 4)} м²</b>`)}
    ${FB('Площадь сечения бетонной подготовки', `A<sub>подг</sub> = b<sub>подг</sub>·h<sub>подг</sub> = ${f(P('bPrep'))}·${f(P('hPrep'))} = <b>${f(R.Aprep, 4)} м²</b>`)}
    ${FB('Площадь сечения трубы (по наружному диаметру)', `A<sub>тр</sub> = π·D²/4 = π·${f(D)}²/4 = <b>${f(R.Apipe, 4)} м²</b>`)}
    <h3>Обратная засыпка</h3>
    <p>До середины трубы — гравийно-галечниковый грунт (вручную, с трамбованием), выше — местный грунт.</p>
    ${FB('Высота от дна траншеи до центра трубы', `h<sub>ц</sub> = h<sub>подг</sub> + h<sub>осн</sub> + D/2 = ${f(P('hPrep'))} + ${f(P('hBase'))} + ${f(D / 2, 3)} = <b>${f(R.hc, 3)} м</b>`)}`;
}

function renderLong(R, P) {
  const pts = R.pts, n = pts.length;
  const warns = [];
  R.segs.forEach(s => { if (!(s.i >= P('imin') - 1e-9)) warns.push(`Участок ${pts[s.a].no}–${pts[s.b].no}: уклон ${f(s.i, 4)} меньше минимального ${P('imin')}.`); });
  pts.forEach(p => {
    if (p.depthTop < P('hmin') - 0.005) warns.push(`Точка ${p.no}: глубина до верха трубы ${f(p.depthTop)} м < ${P('hmin')} м.`);
    if (p.depthTop > P('hmax') + 0.005) warns.push(`Точка ${p.no}: глубина до верха трубы ${f(p.depthTop)} м > ${P('hmax')} м — нужно менять трассу/рельеф или согласовать с руководителем.`);
  });
  const name = p => p.i === 0 ? 'Начало' : p.i === n - 1 ? 'Конец' : 'Колодец ' + R.mhNo[p.i];
  const keyRows = R.keys.map(k => {
    const p = pts[k], over = S.invOver[k] !== undefined && S.invOver[k] !== '';
    return `<tr class="${p.mh ? 'mh' : ''}"><td class="l">${name(p)} (т. ${p.no})</td><td>${f(p.x)}</td><td>${f(p.red)}</td><td>${f(R.invAuto[k])}</td>
      <td><label class="param${over ? ' over' : ''}"><span class="pin"><input inputmode="decimal" data-inv="${k}" value="${over ? esc(S.invOver[k]) : f(R.inv[k])}" style="width:96px" aria-label="Отметка лотка, ${name(p)}">
      ${over ? `<button type="button" class="icon" data-invreset="${k}" aria-label="Вернуть авто">↺</button>` : ''}</span></label></td>
      <td>${f(p.depthTop)}</td></tr>`;
  }).join('');

  const s0 = R.segs[0];
  $('#long').innerHTML = `
    <p>Направление потока: от точки ${R.upFirst ? 1 : n} к точке ${R.upFirst ? n : 1} (сверху вниз по рельефу). Трубы укладывают снизу вверх по уклону, раструбами вперёд.</p>
    <p>Отметки лотка подобраны автоматически: труба лежит как можно выше (меньше земляных работ), но глубина до её верха не меньше ${P('hmin')} м в каждой точке, а уклон не меньше ${P('imin')}. Отметку в любой ключевой точке можно задать вручную.</p>
    ${FB('Наибольшая допустимая отметка лотка в точке', `H<sub>л</sub> ≤ H<sub>кр</sub> − h<sub>min</sub> − Dвн − t`,
      `например, т. ${pts[R.keys[0]].no}: ${f(pts[R.keys[0]].red)} − ${P('hmin')} − ${f(P('Dvn'))} − ${f(P('t'))} = ${f(pts[R.keys[0]].red - P('hmin') - P('Dvn') - P('t'))} м`)}
    <div class="wrap"><table><thead><tr><th class="l">Точка</th><th>Расст. от начала, м</th><th>Красная отм., м</th><th>Лоток авто, м</th><th>Отметка лотка, м</th><th>Глубина до верха трубы, м</th></tr></thead><tbody>${keyRows}</tbody></table></div>
    ${warns.length ? `<div class="warn">⚠ ${warns.map(esc).join('<br>⚠ ')}</div>` : `<p class="okmsg">✓ Все уклоны и глубины в пределах требований.</p>`}
    <h3>Уклоны по участкам</h3>
    ${R.segs.map(s => FB(`Участок ${pts[s.a].no}–${pts[s.b].no}`, `i = ΔH/l = ${f(Math.abs(R.inv[s.a] - R.inv[s.b]))}/${f(s.len)} = <b>${f(s.i, 3)}</b>${s.i >= P('imin') ? ` ≥ ${P('imin')} ✓` : ` < ${P('imin')} ✗`}`)).join('')}
    <h3>График продольного профиля</h3>
    <div class="legend"><span><i style="border-color:var(--c-black)"></i>Существующий рельеф (чёрные)</span><span><i style="border-color:var(--c-red);border-top-style:dashed"></i>Проектный рельеф (красные)</span><span><i style="border-color:var(--c-inv)"></i>Труба (лоток и шелыга)</span></div>
    ${chartSVG(R)}
    <h3>Подпрофильная таблица</h3>
    <div class="wrap"><table id="t-prof"><thead><tr><th>Точка</th><th>Расстояние, м</th><th>От начала, м</th><th>Натурная (чёрная) отметка, м</th><th>Проектная (красная) отметка, м</th><th>Отметка лотка, м</th><th>Отметка шелыги, м</th><th>Глубина до верха трубы, м</th><th>Глубина до лотка, м</th></tr></thead><tbody>
    ${pts.map(p => `<tr class="${p.mh ? 'mh' : ''}"><td>${p.no}${p.mh ? ' (К' + R.mhNo[p.i] + ')' : ''}</td><td>${p.i ? f(p.d) : '—'}</td><td>${f(p.x)}</td><td>${f(p.black)}</td><td>${f(p.red)}</td><td>${f(p.inv)}</td><td>${f(p.top)}</td><td>${f(p.depthTop)}</td><td>${f(p.red - p.inv)}</td></tr>`).join('')}
    </tbody></table></div>${copyBtn('t-prof')}
    <p class="muted">Шелыга = лоток + Dвн + t. Для чертежа: условный горизонт возьмите кратным 1 м ниже минимальной отметки дна траншеи (${f(Math.floor(Math.min(...pts.map(p => p.zb)) - 1))}).</p>`;
  bindChart(R);
}

function chartSVG(R) {
  const pts = R.pts, W = 960, H = 320, L = 56, Rm = 16, T = 16, B = 36;
  const xs = pts.map(p => p.x), ys = pts.flatMap(p => [p.black, p.red, p.inv, p.zb]);
  const x0 = 0, x1 = Math.max(...xs) || 1;
  const y0 = Math.floor(Math.min(...ys) - 0.5), y1 = Math.ceil(Math.max(...ys) + 0.5);
  const sx = v => L + (v - x0) / (x1 - x0) * (W - L - Rm);
  const sy = v => T + (y1 - v) / (y1 - y0) * (H - T - B);
  const line = k => pts.map((p, i) => (i ? 'L' : 'M') + sx(p.x).toFixed(1) + ' ' + sy(p[k]).toFixed(1)).join(' ');
  const band = pts.map((p, i) => (i ? 'L' : 'M') + sx(p.x).toFixed(1) + ' ' + sy(p.top).toFixed(1)).join(' ') + ' ' +
    pts.slice().reverse().map(p => 'L' + sx(p.x).toFixed(1) + ' ' + sy(p.inv).toFixed(1)).join(' ') + ' Z';
  let grid = '';
  const step = (y1 - y0) > 12 ? 2 : 1;
  for (let v = y0; v <= y1; v += step) grid += `<line x1="${L}" x2="${W - Rm}" y1="${sy(v)}" y2="${sy(v)}" stroke="#e6e6e1"/><text x="${L - 8}" y="${sy(v) + 4}" text-anchor="end">${v}</text>`;
  const xstep = x1 > 300 ? 50 : x1 > 120 ? 20 : 10;
  for (let v = 0; v <= x1; v += xstep) grid += `<text x="${sx(v)}" y="${H - B + 20}" text-anchor="middle">${v}</text>`;
  const wells = pts.filter(p => p.mh).map(p => `<line x1="${sx(p.x)}" x2="${sx(p.x)}" y1="${sy(p.red)}" y2="${sy(p.inv)}" stroke="#8a8a85" stroke-width="2"/><text x="${sx(p.x)}" y="${sy(p.red) - 8}" text-anchor="middle">К${R.mhNo[p.i]}</text>`).join('');
  return `<svg class="chart" id="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Продольный профиль: рельеф и положение трубы">
    ${grid}
    <text x="${W - Rm}" y="${H - 4}" text-anchor="end">расстояние от начала, м</text>
    <path d="${band}" fill="#4a5fd0" fill-opacity=".18"/>
    <path d="${line('inv')}" fill="none" stroke="var(--c-inv)" stroke-width="2"/>
    <path d="${line('top')}" fill="none" stroke="var(--c-inv)" stroke-width="1"/>
    <path d="${line('black')}" fill="none" stroke="var(--c-black)" stroke-width="2"/>
    <path d="${line('red')}" fill="none" stroke="var(--c-red)" stroke-width="2" stroke-dasharray="6 4"/>
    ${wells}
    <line id="xh" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="#1d1d1f" stroke-opacity=".35" visibility="hidden"/>
    <rect id="hit" x="${L}" y="${T}" width="${W - L - Rm}" height="${H - T - B}" fill="transparent"/>
  </svg>`;
  /* scale data for hover */
}

function bindChart(R) {
  const svg = $('#chart'); if (!svg) return;
  const hit = svg.querySelector('#hit'), xh = svg.querySelector('#xh'), tip = $('#tip');
  const pts = R.pts, W = 960, L = 56, Rm = 16, x1 = Math.max(...pts.map(p => p.x)) || 1;
  const move = ev => {
    const r = svg.getBoundingClientRect();
    const vx = (ev.clientX - r.left) / r.width * W;
    const dx = (vx - L) / (W - L - Rm) * x1;
    let best = pts[0];
    pts.forEach(p => { if (Math.abs(p.x - dx) < Math.abs(best.x - dx)) best = p; });
    const px = L + best.x / x1 * (W - L - Rm);
    xh.setAttribute('x1', px); xh.setAttribute('x2', px); xh.setAttribute('visibility', 'visible');
    tip.innerHTML = `<b>Точка ${best.no}${best.mh ? ' · колодец ' + R.mhNo[best.i] : ''}</b><br>x = ${f(best.x)} м<br>Чёрная: ${f(best.black)}<br>Красная: ${f(best.red)}<br>Лоток: ${f(best.inv)}<br>До верха трубы: ${f(best.depthTop)} м`;
    tip.hidden = false;
    const tx = Math.min(ev.clientX + 16, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = Math.max(8, tx) + 'px'; tip.style.top = (ev.clientY + 16) + 'px';
  };
  const hide = () => { tip.hidden = true; xh.setAttribute('visibility', 'hidden'); };
  hit.addEventListener('pointermove', move);
  hit.addEventListener('pointerdown', move);
  hit.addEventListener('pointerleave', hide);
}

function renderOzr(R, P) {
  const pts = R.pts, b = R.b;
  const p0 = pts[0], part0 = R.parts[0];
  const rowsSec = pts.map(p => FB(`Профиль ${p.no}-${p.no}`,
    `Дно траншеи: H<sub>дна</sub> = H<sub>л</sub> − t − h<sub>осн</sub> − h<sub>подг</sub> = ${f(p.inv)} − ${f(P('t'))} − ${f(P('hBase'))} − ${f(P('hPrep'))} = ${f(p.zb)} м`,
    `Глубина: H = ${f(p.black)} − ${f(p.zb)} = ${f(p.H)} м → m = ${p.m}`,
    `F<sub>в</sub> = H·(b + m·H) = ${f(p.H)}·(${f(b)} + ${p.m}·${f(p.H)}) = <b>${f(p.F)} м²</b>`,
    `F<sub>гр</sub> = h<sub>ц</sub>·(b + m·h<sub>ц</sub>) − A<sub>подг</sub> − A<sub>осн</sub> − A<sub>тр</sub>/2 = ${f(R.hc, 3)}·(${f(b)} + ${p.m}·${f(R.hc, 3)}) − ${f(R.Aprep, 3)} − ${f(R.Abase, 3)} − ${f(R.Apipe / 2, 3)} = <b>${f(p.Agr)} м²</b>`,
    `F<sub>о.з</sub> = F<sub>в</sub> − h<sub>ц</sub>·(b + m·h<sub>ц</sub>) − A<sub>тр</sub>/2 = ${f(p.F)} − ${f(p.Fc, 3)} − ${f(R.Apipe / 2, 3)} = <b>${f(p.Aloc)} м²</b>`)).join('');
  const rowsPart = R.parts.map(o => FB(`Участок ${o.p.no}–${o.q.no}`,
    `V<sub>в</sub> = l·(F₁ + F₂)/2 = ${f(o.l)}·(${f(o.p.F)} + ${f(o.q.F)})/2 = <b>${f(o.V)} м³</b>`,
    `V<sub>о.з</sub> = ${f(o.l)}·(${f(o.p.Aloc)} + ${f(o.q.Aloc)})/2 = <b>${f(o.Vloc)} м³</b>; V<sub>гр</sub> = ${f(o.l)}·(${f(o.p.Agr)} + ${f(o.q.Agr)})/2 = <b>${f(o.Vgr)} м³</b>`)).join('');

  const w0 = R.wells[0];
  $('#ozr').innerHTML = `
    ${FB('Общий объём выемки — формула (1)', `V = V<sub>тр</sub> + V<sub>котл</sub> + V<sub>пр</sub>`)}
    <h3>Объём по траншее V<sub>тр</sub> — по поперечным профилям, формулы (2), (3)</h3>
    <p>Площадь выемки в профиле — трапеция: F = H·(b + m·H), где H — глубина от существующей земли до дна траншеи.</p>
    ${FB(`Пример, профиль ${p0.no}-${p0.no}`, `F<sub>в</sub> = ${f(p0.H)}·(${f(b)} + ${p0.m}·${f(p0.H)}) = <b>${f(p0.F)} м²</b>`)}
    ${FB(`Пример, участок ${part0.p.no}–${part0.q.no}`, `V = l·(F<sub>n</sub> + F<sub>n+1</sub>)/2 = ${f(part0.l)}·(${f(part0.p.F)} + ${f(part0.q.F)})/2 = <b>${f(part0.V)} м³</b>`)}
    <details><summary>Подстановка по каждому профилю (${pts.length})</summary>${rowsSec}</details>
    <details><summary>Подстановка по каждому участку (${R.parts.length})</summary>${rowsPart}</details>
    <h3>Расчёт объёмов земляных работ по поперечным профилям</h3>
    <div class="wrap"><table id="t-ozr"><thead><tr><th>Номер профиля</th><th>H, м</th><th>m</th><th>S выемки, м²</th><th>S обр. засыпки (местн.), м²</th><th>S гравийно-галечн., м²</th><th>Длина участка, м</th><th>Объём выемки, м³</th><th>Объём обр. засыпки, м³</th><th>Объём гравийно-галечн., м³</th></tr></thead><tbody>
    ${pts.map((p, i) => { const o = R.parts[i]; return `<tr><td>${p.no}-${p.no}</td><td>${f(p.H)}</td><td>${p.m}</td><td>${f(p.F, 1)}</td><td>${f(p.Aloc, 1)}</td><td>${f(p.Agr, 2)}</td><td>${o ? f(o.l) : ''}</td><td>${o ? f0(o.V) : ''}</td><td>${o ? f0(o.Vloc) : ''}</td><td>${o ? f(o.Vgr, 1) : ''}</td></tr>`; }).join('')}
    <tr class="sum"><td colspan="7">Итого</td><td>${f0(R.Vtr)}</td><td>${f0(R.VlocTr)}</td><td>${f(R.Vgr, 1)}</td></tr>
    </tbody></table></div>${copyBtn('t-ozr')}

    <h3>Уширение котлованов под колодцы V<sub>котл</sub> — формула (4)</h3>
    ${w0 ? FB(`Колодец ${w0.no} (пример)`,
      `Дно котлована: H<sub>л</sub> − h<sub>лотка</sub> − h<sub>ПД</sub> − h<sub>щ</sub> = ${f(w0.p.inv)} − ${f(P('hTray'))} − ${f(P('hPlate'))} − ${f(P('hCrush'))} = ${f(w0.pitBottom)} м`,
      `H = ${f(w0.p.black)} − ${f(w0.pitBottom)} = ${f(w0.Hk)} м; m = ${w0.mk}; a = b = ${f(P('aPit'))} м`,
      `a₁ = b₁ = a + 2Hm = ${f(P('aPit'))} + 2·${f(w0.Hk)}·${w0.mk} = ${f(w0.a1)} м`,
      `V<sub>к</sub> = H/6·[(2a + a₁)·b + (2a₁ + a)·b₁] = ${f(w0.Hk)}/6·[(2·${f(P('aPit'))} + ${f(w0.a1)})·${f(P('aPit'))} + (2·${f(w0.a1)} + ${f(P('aPit'))})·${f(w0.a1)}] = ${f(w0.Vk)} м³`,
      `Уже учтено траншеей на длине a: a·F = ${f(P('aPit'))}·${f(w0.p.F)} = ${f(w0.Vtrp)} м³`,
      `Уширение: ${f(w0.Vk)} − ${f(w0.Vtrp)} = <b>${f(w0.widen)} м³</b>`) : '<p>Колодцев нет — отметьте их в таблице трассы.</p>'}
    ${R.wells.length > 1 ? `<details><summary>Остальные колодцы</summary>${R.wells.slice(1).map(w => FB(`Колодец ${w.no}`, `H = ${f(w.p.black)} − ${f(w.pitBottom)} = ${f(w.Hk)} м; a₁ = ${f(w.a1)} м; V<sub>к</sub> = ${f(w.Vk)} м³; уширение = ${f(w.Vk)} − ${f(w.Vtrp)} = <b>${f(w.widen)} м³</b>`)).join('')}</details>` : ''}
    ${FB('Итого по котлованам', `V<sub>котл</sub> = ${R.wells.map(w => f(w.widen)).join(' + ') || '0'} = <b>${f(R.Vkotl)} м³</b>`)}

    <h3>Технологические приямки V<sub>пр</sub> (табл. 3)</h3>
    ${FB('Число приямков = число стыков труб', `n = ${R.segs.map(s => `(${s.nP} − 1)`).join(' + ')} = <b>${R.nPr} шт</b>`)}
    ${FB('Объём', `V<sub>пр</sub> = n·l·b·h = ${R.nPr}·${f(P('lPr'))}·${f(P('wPr'))}·${f(P('dPr'))} = <b>${f(R.Vpr)} м³</b>`)}

    <h3>Итог по выемке</h3>
    ${FB('Формула (1)', `V = V<sub>тр</sub> + V<sub>котл</sub> + V<sub>пр</sub> = ${f(R.Vtr)} + ${f(R.Vkotl)} + ${f(R.Vpr)} = <b>${f(R.V)} м³</b>`)}

    <h3>Грунт на вывоз — формула (5)</h3>
    ${FB('Объём, вытесняемый трубами', `V<sub>труб</sub> = A<sub>тр</sub>·L<sub>тр</sub> + A<sub>осн</sub>·L<sub>осн</sub> + A<sub>подг</sub>·L<sub>осн</sub> + V<sub>пр</sub> = ${f(R.Apipe, 4)}·${f(R.Lpipe)} + ${f(R.Abase, 4)}·${f(R.Lbase)} + ${f(R.Aprep, 4)}·${f(R.Lbase)} + ${f(R.Vpr)} = <b>${f(R.Vtrub)} м³</b>`)}
    ${FB('Объём, вытесняемый колодцами (с подсыпкой)', `V<sub>кол</sub> = Σ[a²·h<sub>щ</sub> + π·D<sub>к</sub>²/4·h] = ${R.wells.map(w => f(w.Vmh)).join(' + ') || '0'} = <b>${f(R.VmhAll)} м³</b>`)}
    ${FB('Формула (5)', `V<sub>вывоз</sub> = V<sub>труб</sub> + V<sub>колодцев</sub> = ${f(R.Vtrub)} + ${f(R.VmhAll)} = <b>${f(R.Vvyv)} м³</b>`)}

    <h3>Обратная засыпка — формула (6)</h3>
    ${FB('Всего', `V<sub>обр.зас</sub> = (V − V<sub>вывоз</sub>)·K<sub>р</sub> = (${f(R.V)} − ${f(R.Vvyv)})·${P('Kr')} = <b>${f(R.Vobr)} м³</b>`)}
    ${FB('в т. ч. гравийно-галечниковым грунтом до середины трубы (вручную)', `V<sub>гр</sub> = Σ l·(F<sub>гр,n</sub> + F<sub>гр,n+1</sub>)/2 = <b>${f(R.Vgr)} м³</b>`)}
    ${FB('в т. ч. местным грунтом (экскаватор, бульдозер)', `V<sub>мест</sub> = V<sub>обр.зас</sub> − V<sub>гр</sub> = ${f(R.Vobr)} − ${f(R.Vgr)} = <b>${f(R.Vloc)} м³</b>`)}
    ${FB('Чистовая планировка поверхности засыпки', `S = Σ l·(B<sub>n</sub> + B<sub>n+1</sub>)/2, где B = b + 2mH — ширина траншеи поверху = <b>${f0(R.Splan)} м²</b>`)}`;
}

function renderWells(R, P) {
  if (!R.wells.length) { $('#wells').innerHTML = '<p>Колодцев нет — отметьте их галочкой в таблице трассы (в местах поворота трассы).</p>'; return; }
  $('#wells').innerHTML = `
    <p>Круглые колодцы Ø1000 мм (для труб до 600 мм). Кольца подбираются начиная с высоких: КС10.9, затем КС10.6, затем КС10.3.</p>
    ${FB('Высота колец (от верха плиты днища до низа плиты перекрытия)', `h<sub>к</sub> = (H<sub>кр</sub> + h<sub>люк↑</sub> − h<sub>люка</sub> − h<sub>ПП</sub>) − (H<sub>л</sub> − h<sub>лотка</sub>)`)}
    ${R.wells.map(w => FB(`Колодец ${w.no} (точка ${w.p.no})`,
      `h<sub>к</sub> = (${f(w.p.red)} + ${f(P('hAbove'))} − ${f(P('hHatch'))} − ${f(P('hSlab'))}) − (${f(w.p.inv)} − ${f(P('hTray'))}) = ${f(w.Hr)} м → принимаем ${f(w.Hround, 1)} м (кратно 0,3)`,
      `${f(w.Hround, 1)}/0,9 = ${f(w.Hround / 0.9, 3)} → ${w.n9} × КС10.9${w.n6 ? `; остаток → ${w.n6} × КС10.6` : ''}${w.n3 ? `; остаток → ${w.n3} × КС10.3` : ''}`,
      `Проверка: ${[w.n9 ? `${w.n9}×0,9` : '', w.n6 ? `${w.n6}×0,6` : '', w.n3 ? `${w.n3}×0,3` : ''].filter(Boolean).join(' + ')} = <b>${f(w.n9 * 0.9 + w.n6 * 0.6 + w.n3 * 0.3, 1)} м</b>${w.Hround < 1.8 ? ' (меньше 1,8 м — допускается при мелком заложении по согласованию)' : ''}`)).join('')}
    <div class="wrap"><table id="t-wells"><thead><tr><th>Колодец</th><th>Точка</th><th>Отм. земли (кр.), м</th><th>Отм. лотка, м</th><th>Высота колец, м</th><th>КС10.9</th><th>КС10.6</th><th>КС10.3</th><th>ПД10</th><th>ПП10</th><th>Люк</th></tr></thead><tbody>
    ${R.wells.map(w => `<tr><td>${w.no}</td><td>${w.p.no}</td><td>${f(w.p.red)}</td><td>${f(w.p.inv)}</td><td>${f(w.Hround, 1)}</td><td>${w.n9}</td><td>${w.n6}</td><td>${w.n3}</td><td>1</td><td>1</td><td>1</td></tr>`).join('')}
    <tr class="sum"><td colspan="5">Итого</td><td>${R.rings.n9}</td><td>${R.rings.n6}</td><td>${R.rings.n3}</td><td>${R.wells.length}</td><td>${R.wells.length}</td><td>${R.wells.length}</td></tr>
    </tbody></table></div>${copyBtn('t-wells')}
    ${FB('Омоноличивание люков бетоном B15', `V = n·π/4·(d<sub>ПП</sub>² − d<sub>люка</sub>²)·h = ${R.wells.length}·π/4·(${f(P('dSlab'))}² − ${f(P('dHatch'))}²)·${f(P('hHatch'))} = <b>${f(R.Vhatch)} м³</b>`)}`;
}

function renderMat(R, P) {
  const pts = R.pts;
  $('#mat').innerHTML = `
    <h3>Трубы</h3>
    ${R.segs.map(s => FB(`Участок ${pts[s.a].no}–${pts[s.b].no}`,
      `L<sub>тр</sub> = l − ${s.cut ? 'D<sub>кол</sub>/2 на каждый колодец' : '0'} = ${f(s.len)} − ${f(s.cut)} = ${f(s.Lpipe)} м; n = ⌈${f(s.Lpipe)}/${f(P('Lp'))}⌉ = <b>${s.nP} шт</b>`)).join('')}
    ${FB('Итого', `<b>${R.nPipes} шт / ${f(R.Lpipe, 1)} п.м</b> труб ${pipeTypeOf(S.variant)} Ø${Math.round(P('Dvn') * 1000)} по ГОСТ 6482-2011`)}
    <h3>Основание и подготовка</h3>
    ${FB('Длина основания (без приямков)', `L<sub>осн</sub> = L<sub>тр</sub> − n<sub>пр</sub>·l<sub>пр</sub> = ${f(R.Lpipe)} − ${R.nPr}·${f(P('lPr'))} = <b>${f(R.Lbase)} м</b>`)}
    ${FB('Бетонная подготовка B7,5', `V = A<sub>подг</sub>·L<sub>осн</sub> = ${f(R.Aprep, 4)}·${f(R.Lbase)} = <b>${f(R.Vprep)} м³</b>`)}
    ${FB('ЖБ основание, бетон B15', `V = A<sub>осн</sub>·L<sub>осн</sub> = ${f(R.Abase, 4)}·${f(R.Lbase)} = <b>${f(R.Vbase)} м³</b>`)}
    ${FB('Арматура Ø10 А240 (продольная, принята конструктивно)', `m = n·L<sub>осн</sub>·m₁ = ${P('nLong')}·${f(R.Lbase)}·${P('kg10')} = <b>${f0(R.m10)} кг</b>`)}
    ${FB('Арматура Ø6 А240 (поперечная)', `длина стержня ≈ b<sub>осн</sub> + 2·(h<sub>осн</sub> + h<sub>α</sub>) = ${f(P('bBase'))} + 2·${f(R.hBaseTot, 3)} = ${f(R.ls6)} м`,
      `кол-во ≈ L<sub>осн</sub>/s + число захваток = ${f(R.Lbase)}/${P('step6')} + ${R.pieces} → ${R.n6} шт`,
      `m = ${R.n6}·${f(R.ls6)}·${P('kg6')} = <b>${f0(R.m6)} кг</b>`)}
    ${FB('Доска обрезная (опалубка, продольные стороны и торцы)', `S = 2·L<sub>осн</sub>·(h<sub>подг</sub> + h<sub>осн</sub> + h<sub>α</sub>) + 2·k·(b<sub>подг</sub>·h<sub>подг</sub> + b<sub>осн</sub>·(h<sub>осн</sub> + h<sub>α</sub>))`,
      `= 2·${f(R.Lbase)}·(${f(P('hPrep'))} + ${f(R.hBaseTot, 3)}) + 2·${R.pieces}·(${f(P('bPrep'))}·${f(P('hPrep'))} + ${f(P('bBase'))}·${f(R.hBaseTot, 3)}) = ${f(R.Aform, 1)} м²`,
      `V = S·δ = ${f(R.Aform, 1)}·${P('delta')} = <b>${f(R.Vform, 1)} м³</b> (k = ${R.pieces} — отрезков основания между приямками)`)}
    <h3>Гидроизоляция и щебень</h3>
    ${FB('Гидроизоляция (горячий битум за 2 раза)', `S = 2·π·D·L<sub>тр</sub> = 2·π·${f(R.D)}·${f(R.Lpipe)} = <b>${f0(R.Aiso)} м²</b>`)}
    ${FB('Подсыпка щебнем (приямки + под колодцы)', `V = V<sub>пр</sub> + n<sub>к</sub>·a²·h<sub>щ</sub> = ${f(R.Vpr)} + ${R.wells.length}·${f(P('aPit'))}²·${f(P('hCrush'))} = <b>${f(R.Vcrush)} м³</b>`)}`;
}

function totalRows(R, P) {
  return [
    ['1', 'Выемка грунта', 'м³', f0(R.V), 'Экскаватор'],
    ['2', 'Обратная засыпка местным грунтом', 'м³', f0(R.Vloc), 'Экскаватор, бульдозер'],
    ['3', 'Обратная засыпка гравийно-галечниковым грунтом', 'м³', f0(R.Vgr), 'Вручную'],
    ['4', 'Подсыпка щебнем', 'м³', f0(R.Vcrush), 'Вручную'],
    ['5', 'Бетонная подготовка B7,5', 'м³', f(R.Vprep, 1), 'Вручную'],
    ['6', 'Железобетонное основание:', '', '', 'Вручную'],
    ['', '– монолитный бетон B15', 'м³', f(R.Vbase, 1), ''],
    ['', '– арматура Ø6 А240', 'кг', f0(R.m6), ''],
    ['', '– арматура Ø10 А240', 'кг', f0(R.m10), ''],
    ['', `– доска обрезная δ = ${Math.round(P('delta') * 1000)} мм (опалубка)`, 'м³', f(R.Vform, 1), ''],
    ['7', `Монтаж железобетонных труб Ø${Math.round(P('Dvn') * 1000)}`, 'шт/п.м', `${R.nPipes}/${f(R.Lpipe, 1)}`, 'Автокран'],
    ['8', 'Гидроизоляция труб', 'м²', f0(R.Aiso), 'Вручную'],
    ['9', 'Монтаж сборных ЖБ колодцев (ГОСТ 8020-2016)', 'шт', R.wells.length, 'Автокран'],
    ['', '– плита днища ПД10', 'шт', R.wells.length, ''],
    ['', '– стеновое кольцо КС10.9', 'шт', R.rings.n9, ''],
    ...(R.rings.n6 ? [['', '– стеновое кольцо КС10.6', 'шт', R.rings.n6, '']] : []),
    ...(R.rings.n3 ? [['', '– стеновое кольцо КС10.3', 'шт', R.rings.n3, '']] : []),
    ['', '– плита перекрытия ПП10', 'шт', R.wells.length, ''],
    ['10', 'Монтаж чугунных люков (ГОСТ 3634-99)', 'шт', R.wells.length, 'Вручную'],
    ['11', 'Омоноличивание люков бетоном B15', 'м³', f(R.Vhatch, 2), 'Вручную'],
    ['12', 'Чистовая планировка поверхности обратной засыпки', 'м²', f0(R.Splan), 'Вручную'],
    ['13', 'Вывоз излишков грунта', 'м³', f0(R.Vvyv), 'Автосамосвал'],
  ];
}

function renderTotal(R, P) {
  const rows = totalRows(R, P);
  $('#total').innerHTML = `<div class="wrap"><table id="t-total"><thead><tr><th>№ п/п</th><th class="l">Наименование работ</th><th>Ед. изм.</th><th>Количество</th><th class="l">Примечание</th></tr></thead><tbody>
    ${rows.map(r => `<tr><td>${r[0]}</td><td class="l">${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td class="l">${r[4]}</td></tr>`).join('')}
    </tbody></table></div>${copyBtn('t-total')}
    <p class="muted">Перед сдачей проверьте значения, помеченные «сверьте с ГОСТ»: толщину стенки и диаметр раструба трубы, а также Kр — они влияют на все объёмы.</p>`;
}

/* ================= СОБЫТИЯ ================= */
let raf = 0;
const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { renderAll(); save(); }); };

$('#variant').addEventListener('change', e => { S.variant = +e.target.value; renderVariant(); renderParams(); schedule(); });

$('#params').addEventListener('input', e => {
  const k = e.target.dataset.p; if (!k) return;
  S.over[k] = e.target.value;
  e.target.closest('.param').classList.add('over');
  // зависимые значения по умолчанию обновляем без потери фокуса
  const P = makeP();
  document.querySelectorAll('#params input[data-p]').forEach(inp => {
    const kk = inp.dataset.p;
    if (inp !== e.target && (S.over[kk] === undefined || S.over[kk] === '')) inp.value = +P(kk).toFixed(4);
  });
  schedule();
});
$('#params').addEventListener('change', () => renderParams());
$('#params').addEventListener('click', e => {
  const k = e.target.dataset.reset; if (!k) return;
  delete S.over[k]; renderParams(); schedule();
});

$('#pts').addEventListener('input', e => {
  const tr = e.target.closest('tr'), k = e.target.dataset.k; if (!tr || !k) return;
  const i = +tr.dataset.i;
  S.points[i][k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (k === 'mh') S.invOver = {};
  S.sample = false; $('#sample-note').hidden = true;
  schedule();
});
$('#pts').addEventListener('click', e => {
  const d = e.target.dataset.del; if (d === undefined) return;
  S.points.splice(+d, 1); S.invOver = {}; S.sample = false; renderPoints(); schedule();
});
$('#add-pt').addEventListener('click', () => {
  S.points.push({ dist: '10', black: '', H1: '', H2: '', l: '', L: '', red: '', mh: false });
  S.invOver = {}; renderPoints(); schedule();
  const last = document.querySelector('#pts tbody tr:last-child [data-k=black]'); if (last) last.focus();
});
$('#clear-pts').addEventListener('click', () => {
  if (!confirm('Очистить все точки трассы?')) return;
  S.points = [0, 1].map(() => ({ dist: '', black: '', H1: '', H2: '', l: '', L: '', red: '', mh: false }));
  S.invOver = {}; S.sample = false; renderPoints(); schedule();
});
$('#sample-pts').addEventListener('click', () => {
  if (!S.sample && !confirm('Вернуть трассу, снятую со схемы варианта 7? Ваши правки в таблице пропадут.')) return;
  S.points = samplePoints(); S.invOver = {}; S.sample = true; renderPoints(); schedule();
});

$('#long').addEventListener('change', e => {
  const k = e.target.dataset.inv; if (k === undefined) return;
  S.invOver[k] = e.target.value; schedule();
});
$('#long').addEventListener('click', e => {
  const k = e.target.dataset.invreset; if (k === undefined) return;
  delete S.invOver[k]; schedule();
});

document.addEventListener('click', async e => {
  const id = e.target.dataset && e.target.dataset.copy; if (!id) return;
  const t = document.getElementById(id); if (!t) return;
  const tsv = [...t.rows].map(r => [...r.cells].map(c => {
    const s = c.innerText.trim();
    return /^-?[\d.]+(\/[\d.]+)?$/.test(s) ? s.replace(/\./g, ',') : s;
  }).join('\t')).join('\n');
  try { await navigator.clipboard.writeText(tsv); e.target.textContent = 'Скопировано ✓'; }
  catch (err) { e.target.textContent = 'Не удалось скопировать'; }
  setTimeout(() => { e.target.textContent = 'Копировать для Excel'; }, 1600);
});

renderVariant();
renderParams();
renderPoints();
renderAll();
