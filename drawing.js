'use strict';
/* Чертёж листа А1 (841×594 мм) из результатов compute().
   Одна модель → два вывода: DXF (R12, ANSI_1251 — открывается в nanoCAD/AutoCAD,
   оттуда «Сохранить как» DWG) и SVG-предпросмотр на странице.
   Все размеры модели — в мм листа. */

// состояние калькулятора (let S из app.js); внутри функций имя S занято листом
const appState = () => S;

/* ---------- модель ---------- */
const LAYERS = {
  'Рамка': 7, 'Надписи': 7, 'Таблицы': 7, 'Горизонтали': 32, 'Ось_трассы': 7, 'Колодцы': 5,
  'Отметки_черные': 7, 'Отметки_красные': 1, 'Рельеф_сущ': 7, 'Рельеф_проект': 1,
  'Труба': 5, 'Траншея': 8, 'Основание': 8, 'Размеры': 3, 'Сетка': 9,
  'Границы': 8, 'Отвал': 32, 'Проезд': 8, 'Склады': 3, 'Техника': 5, 'Здания': 7,
};
const SVG_COLOR = { 1: '#d22', 3: '#2a8a3a', 5: '#2b55b8', 7: '#111', 8: '#666', 9: '#aaa', 32: '#a0602d' };

class Sheet {
  constructor() { this.e = []; }
  line(x1, y1, x2, y2, l, o = {}) { this.e.push({ t: 'line', x1, y1, x2, y2, l, ...o }); }
  pl(p, l, o = {}) { if (p.length > 1) this.e.push({ t: 'pl', p, l, closed: !!o.closed, w: o.w || 0, lt: o.lt }); }
  rect(x, y, w, h, l, o = {}) { this.pl([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], l, { ...o, closed: true }); }
  circle(x, y, r, l) { this.e.push({ t: 'circle', x, y, r, l }); }
  text(x, y, h, s, l = 'Надписи', o = {}) {
    if (s === '' || s == null) return;
    this.e.push({ t: 'text', x, y, h, s: String(s), l, al: o.al || 'l', va: o.va || 'b', rot: o.rot || 0 });
  }
  // многострочный текст по центру ячейки
  mtext(cx, cy, h, s, l, o = {}) {
    const lines = String(s).split('\n'), gap = h * 1.5, y0 = cy + (lines.length - 1) * gap / 2;
    lines.forEach((ln, i) => this.text(cx, y0 - i * gap, h, ln, l, { al: o.al || 'c', va: 'm' }));
  }
}

/* ---------- утилиты ---------- */
const txtW = (s, h) => String(s).length * h * 0.62;
const fx = (v, d = 2) => Number.isFinite(v) ? v.toFixed(d) : '';

function table(S, x, yTop, cols, header, rows, o = {}) {
  const hh = o.hh || 10, rh = o.rh || 6, th = o.th || 2, W = cols.reduce((a, b) => a + b, 0);
  const H = hh + rows.length * rh;
  S.rect(x, yTop - H, W, H, 'Таблицы');
  S.line(x, yTop - hh, x + W, yTop - hh, 'Таблицы');
  for (let r = 1; r < rows.length; r++) S.line(x, yTop - hh - r * rh, x + W, yTop - hh - r * rh, 'Таблицы');
  let cx = x;
  cols.forEach((w, c) => {
    if (c) S.line(cx, yTop, cx, yTop - H, 'Таблицы');
    S.mtext(cx + w / 2, yTop - hh / 2, th, header[c], 'Таблицы');
    rows.forEach((row, r) => {
      const v = row[c]; if (v === '' || v == null) return;
      const left = (o.left || []).includes(c);
      S.text(left ? cx + 1.5 : cx + w / 2, yTop - hh - r * rh - rh / 2, th, v, 'Таблицы', { al: left ? 'l' : 'c', va: 'm' });
    });
    cx += w;
  });
  return yTop - H;
}

function dimH(S, x1, x2, y, s, yFrom) {
  S.line(x1, y, x2, y, 'Размеры');
  [x1, x2].forEach(x => {
    S.line(x - 0.8, y - 0.8, x + 0.8, y + 0.8, 'Размеры');
    if (yFrom != null) S.line(x, yFrom, x, y + (yFrom > y ? 1 : -1), 'Размеры');
  });
  S.text((x1 + x2) / 2, y + 0.8, 2, s, 'Размеры', { al: 'c' });
}
function dimV(S, x, y1, y2, s) {
  S.line(x, y1, x, y2, 'Размеры');
  [y1, y2].forEach(y => S.line(x - 0.8, y - 0.8, x + 0.8, y + 0.8, 'Размеры'));
  S.text(x - 0.8, (y1 + y2) / 2, 2, s, 'Размеры', { al: 'c', rot: 90 });
}

/* ---------- геометрия трассы на листе ---------- */
// axis — ось в м (координаты схемы), ox/oy — положение начала координат схемы на листе, k — мм листа на 1 м
function routeOn(axis, ox, oy, k, totalCalc) {
  const ax = axis.map(([x, y]) => [ox + x * k, oy + y * k]);
  const segL = [], dir = []; let tot = 0;
  for (let i = 1; i < ax.length; i++) {
    const dx = ax[i][0] - ax[i - 1][0], dy = ax[i][1] - ax[i - 1][1], l = Math.hypot(dx, dy);
    segL.push(l); dir.push([dx / l, dy / l]); tot += l;
  }
  const sc = tot / (totalCalc || 1);
  const posAt = s => {
    s *= sc;
    for (let i = 0; i < segL.length; i++) {
      if (s <= segL[i] + 1e-6 || i === segL.length - 1) {
        const r = Math.max(0, Math.min(1, s / segL[i])), A = ax[i], B = ax[i + 1];
        let [dx, dy] = dir[i];
        if (r > 0.9999 && i < segL.length - 1) { dx += dir[i + 1][0]; dy += dir[i + 1][1]; const l = Math.hypot(dx, dy); dx /= l; dy /= l; }
        if (r < 0.0001 && i > 0) { dx += dir[i - 1][0]; dy += dir[i - 1][1]; const l = Math.hypot(dx, dy); dx /= l; dy /= l; }
        return { x: A[0] + (B[0] - A[0]) * r, y: A[1] + (B[1] - A[1]) * r, nx: -dy, ny: dx };
      }
      s -= segL[i];
    }
  };
  const yAtX = x => {
    for (let i = 1; i < ax.length; i++) if (x <= ax[i][0] + 1e-6) {
      const A = ax[i - 1], B = ax[i]; return A[1] + (B[1] - A[1]) * (x - A[0]) / (B[0] - A[0]);
    }
    return ax[ax.length - 1][1];
  };
  return { ax, posAt, yAtX };
}
// линейная интерполяция свойства точек трассы по расстоянию от начала
const atS = (pts, key, s) => {
  if (s <= pts[0].x) return pts[0][key];
  for (let i = 1; i < pts.length; i++) if (s <= pts[i].x) {
    const a = pts[i - 1], b = pts[i], r = (s - a.x) / ((b.x - a.x) || 1); return a[key] + (b[key] - a[key]) * r;
  }
  return pts[pts.length - 1][key];
};
function callout(S, x, y, xl, yl, num) {
  S.line(x, y, xl, yl, 'Надписи');
  S.circle(xl, yl, 1.7, 'Надписи');
  S.text(xl, yl, 1.8, num, 'Надписи', { al: 'c', va: 'm' });
}

/* ---------- построение листа (компоновка по образцу, прил. 4) ---------- */
function buildSheet(R) {
  const P = R.P, S = new Sheet(), pts = R.pts, n = pts.length, st = appState();
  const D = R.D, Rr = R.Rr, b = R.b, t = P('t'), Dvn = P('Dvn');
  const pipeName = `${pipeTypeOf(st.variant)} ${Math.round(Dvn * 100)}.${Math.round(P('Lp') * 10)}`;
  const Ltot = pts[n - 1].x, sc = SCHEME_V7;
  const hM = Math.max(...pts.map(p => p.B)) / 2;

  S.rect(0, 0, 841, 594, 'Рамка');
  S.rect(20, 5, 816, 584, 'Рамка', { w: 0.7 });
  S.text(428, 580, 6, 'Разработка технологической схемы прокладки подземного трубопровода участка дождевой канализации', 'Надписи', { al: 'c' });

  /* ===== План М 1:1000 ===== */
  const PX = 30, PY = 440;
  S.text(PX, PY + 108, 3, 'План участка трубопровода дождевой канализации М 1:1000');
  S.rect(PX, PY, sc.w, sc.h, 'Рамка');
  sc.contours.forEach((c, i) => {
    const p = []; for (let k = 0; k < c.length; k += 2) p.push([PX + c[k], PY + c[k + 1]]);
    S.pl(p, 'Горизонтали');
    const a = p[Math.min(4, p.length - 1)], bb = p[Math.min(6, p.length - 1)];
    let ang = Math.atan2(bb[1] - a[1], bb[0] - a[0]) * 180 / Math.PI;
    if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    S.text(a[0], a[1] + 0.6, 1.8, fx(sc.base + i * sc.step), 'Горизонтали', { rot: ang });
  });
  const plan = routeOn(sc.axis, PX, PY, 1, Ltot);
  S.pl(plan.ax, 'Ось_трассы', { w: 0.5 });
  pts.forEach((p, i) => {
    const q = plan.posAt(p.x), side = i % 2 ? -1 : 1;
    const lx = q.x + q.nx * side * 5, ly = q.y + q.ny * side * 5;
    S.line(q.x, q.y, lx, ly, 'Отметки_черные');
    S.line(lx, ly, lx + 7.5, ly, 'Отметки_черные');
    S.text(lx + 0.4, ly + 0.5, 1.5, fx(p.black), 'Отметки_черные');
    S.text(lx + 0.4, ly - 2.1, 1.5, fx(p.red), 'Отметки_красные');
    if (p.mh) { S.circle(q.x, q.y, 1.3, 'Колодцы'); S.text(q.x - q.nx * side * 4, q.y - q.ny * side * 4, 2.5, R.mhNo[p.i], 'Колодцы', { al: 'c', va: 'm' }); }
  });
  if (sc.arrow) {
    const [[x1, y1], [x2, y2]] = sc.arrow.map(([x, y]) => [PX + x, PY + y]);
    S.line(x1, y1, x2, y2, 'Ось_трассы');
    const a = Math.atan2(y2 - y1, x2 - x1);
    [0.5, -0.5].forEach(d => S.line(x2, y2, x2 - 2.5 * Math.cos(a + d), y2 - 2.5 * Math.sin(a + d), 'Ось_трассы'));
  }
  const k1 = R.keys[1], k2i = R.keys[2] ?? n - 1, mid = plan.posAt((pts[k1].x + pts[k2i].x) / 2);
  S.text(mid.x - mid.nx * 14, mid.y - mid.ny * 14, 1.8, `Л Ø${Math.round(Dvn * 1000)} ж.б., i = ${fx(R.segs[1] ? R.segs[1].i : R.segs[0].i, 3)}`, 'Ось_трассы', { al: 'c' });

  /* ===== Продольный профиль ===== */
  const TX = 25, HX = 45, X0 = TX + HX + 4;
  const rowsDef = [['Отметка лотка трубы', 12], ['Проектная отметка\nземли', 12], ['Натурная отметка\nземли', 12],
    ['Обозначение трубы\nи тип изоляции', 10], ['Основание', 6], ['Уклон\nДлина', 10], ['Расстояние, м', 8], ['Номер колодца', 6]];
  const UG = Math.floor(Math.min(...pts.map(p => p.zb)) - 0.3);
  const zTop = Math.max(...pts.map(p => Math.max(p.black, p.red)));
  const TTop = Math.max(275, 418 - (zTop - UG) * 10), TBot = TTop - rowsDef.reduce((a, r) => a + r[1], 0);
  const X = x => X0 + x, Y = z => TTop + (z - UG) * 10, XE = X(Ltot) + 4;
  S.text(TX, 430, 3, 'Продольный профиль участка трубопровода дождевой канализации');
  S.text(TX, 425, 2.2, 'Мгор 1:1000, Мверт 1:100');
  S.rect(TX, TBot, XE - TX, TTop - TBot, 'Таблицы');
  S.line(TX + HX, TBot, TX + HX, TTop, 'Таблицы');
  let y = TTop; const rr = [];
  rowsDef.forEach(([name, h]) => { rr.push([y - h, y]); S.mtext(TX + HX / 2, y - h / 2, 1.8, name, 'Таблицы'); y -= h; S.line(TX, y, XE, y, 'Таблицы'); });
  S.text(TX + 1, TTop + 1, 2.2, fx(UG));
  pts.forEach(p => {
    const x = X(p.x), key = R.keys.includes(p.i);
    S.line(x, TTop, x, Y(p.black), 'Сетка');
    [1, 2, 6].forEach(k => S.line(x, rr[k][0], x, rr[k][1], 'Таблицы'));
    S.text(x - 0.6, rr[1][0] + 1, 1.6, fx(p.red), 'Отметки_красные', { rot: 90 });
    S.text(x - 0.6, rr[2][0] + 1, 1.6, fx(p.black), 'Таблицы', { rot: 90 });
    if (key) {
      [0, 5, 7].forEach(k => S.line(x, rr[k][0], x, rr[k][1], 'Таблицы'));
      S.text(x - 0.6, rr[0][0] + 1, 1.6, fx(p.inv), 'Таблицы', { rot: 90 });
    }
    if (p.mh) S.text(x, (rr[7][0] + rr[7][1]) / 2, 2.2, R.mhNo[p.i], 'Таблицы', { al: 'c', va: 'm' });
    if (p.i) S.text((X(pts[p.i - 1].x) + x) / 2, (rr[6][0] + rr[6][1]) / 2, 1.4, fx(p.d), 'Таблицы', { al: 'c', va: 'm', rot: p.d < 8 ? 90 : 0 });
  });
  const xm0 = (X(0) + X(Ltot)) / 2;
  S.mtext(xm0, (rr[3][0] + rr[3][1]) / 2, 1.8, `ЖЕЛЕЗОБЕТОННЫЕ ТРУБЫ ${pipeName} ПО ГОСТ 6482-2011\nОБМАЗОЧНАЯ ГОРЯЧИМ БИТУМОМ ЗА 2 РАЗА`, 'Таблицы');
  S.mtext(xm0, (rr[4][0] + rr[4][1]) / 2, 1.8, 'Ж Е Л Е З О Б Е Т О Н Н О Е', 'Таблицы');
  R.segs.forEach(sg => {
    const xa = X(pts[sg.a].x), xb = X(pts[sg.b].x), [y0, y1] = rr[5], down = R.inv[sg.b] < R.inv[sg.a];
    S.line(xa, down ? y1 : y0, xb, down ? y0 : y1, 'Таблицы');
    const wide = xb - xa > 14, xc = (xa + xb) / 2 + (wide ? 0 : 1.5);
    S.text(xc, y1 - 2.4, 1.4, fx(sg.i, 3), 'Таблицы', { al: wide ? 'c' : 'l' });
    S.text(xc, y0 + 0.8, 1.4, fx(sg.len), 'Таблицы', { al: wide ? 'c' : 'l' });
  });
  const pl = (k, dz = 0) => pts.map(p => [X(p.x), Y(p[k] + dz)]);
  S.pl(pl('black'), 'Рельеф_сущ');
  S.pl(pl('red'), 'Рельеф_проект', { lt: 'DASHED' });
  S.pl(pl('inv'), 'Труба', { w: 0.35 });
  S.pl(pl('top'), 'Труба');
  S.pl(pl('zb', P('hPrep')), 'Основание');
  S.pl(pl('zb'), 'Основание');
  R.wells.forEach(w => {
    const x = X(w.p.x), hw = P('dOut') / 2, y0 = Y(w.pitBottom + P('hCrush'));
    S.rect(x - hw, y0, 2 * hw, Y(w.p.red) - y0, 'Колодцы');
    S.text(x + 2, Y(w.p.inv) + 5, 2, `Колодец ${w.no}`, 'Колодцы', { rot: 90 });
  });
  // выноски, как на образце
  const lead = (s, z, dx, dy, txt, lay) => {
    const x = X(s), yy = Y(z), x2 = x + dx, y2 = yy + dy;
    S.line(x, yy, x2, y2, lay); S.line(x2, y2, x2 + txtW(txt, 1.8) * 0.9 * Math.sign(dx || 1), y2, lay);
    S.text(dx < 0 ? x2 - txtW(txt, 1.8) * 0.9 : x2, y2 + 0.6, 1.8, txt, lay);
  };
  const sA = Ltot * 0.22, sB = Ltot * 0.42;
  lead(sA, atS(pts, 'black', sA), -8, 12, 'Существующий рельеф', 'Рельеф_сущ');
  const hollow = pts.find(p => p.red - p.black > 0.05);
  if (hollow) lead(hollow.x, hollow.red, 4, 10, 'Проектируемый рельеф', 'Рельеф_проект');
  else lead(sB, atS(pts, 'red', sB), 4, 10, 'Проектируемый рельеф', 'Рельеф_проект');
  lead(Ltot * 0.6, atS(pts, 'top', Ltot * 0.6), -6, 9, 'Шелыга трубы', 'Труба');
  lead(Ltot * 0.3, atS(pts, 'inv', Ltot * 0.3), 6, -10, 'Лоток трубы', 'Труба');
  lead(Ltot * 0.5, atS(pts, 'zb', Ltot * 0.5) + P('hPrep') + 0.1, 6, -12, 'Ж.б. основание трубопровода В15', 'Основание');
  lead(Ltot * 0.75, atS(pts, 'zb', Ltot * 0.75), 4, -10, 'Бетонная подготовка В7,5', 'Основание');

  /* ===== Фрагмент продольного профиля М 1:50 (у самого мелкого колодца) ===== */
  const W = R.wells.length ? R.wells.reduce((a, w) => w.Hk < a.Hk ? w : a, R.wells[0]) : null;
  if (W) {
    const k = 20, xm = W.p.x, FX = 158, span = 6.4;
    const zBase = W.pitBottom - P('dPr') - 0.05, FY = 115;
    const fX = s => FX + (s - xm) * k, fY = z => FY + (z - zBase) * k;
    S.text(25, 186, 3, `Фрагмент продольного профиля М 1:50 (колодец ${W.no})`);
    const samp = (key, dz = 0, from = xm - span, to = xm + span) => { const out = []; for (let s = from; s <= to + 1e-6; s += 0.25) out.push([fX(s), fY(atS(pts, key, s) + dz)]); return out; };
    const hw = P('dOut') / 2, hi = P('dMH') / 2, plateTop = W.p.inv - P('hTray'), slabBot = plateTop + W.Hround;
    S.pl(samp('red'), 'Рельеф_проект');
    // по обе стороны колодца: подготовка, основание, труба
    [[xm - span, xm - hw], [xm + hw, xm + span]].forEach(([a, c]) => {
      S.pl(samp('zb', 0, a, c), 'Основание');
      S.pl(samp('zb', P('hPrep'), a, c), 'Основание');
      S.pl(samp('inv', -t + R.hseg, a, c), 'Основание', { lt: 'DASHED' });
      S.pl(samp('inv', -t, a, c), 'Труба');
      S.pl(samp('inv', 0, a, c), 'Труба', { lt: 'DASHED' });
      S.pl(samp('inv', Dvn, a, c), 'Труба', { lt: 'DASHED' });
      S.pl(samp('inv', Dvn + t, a, c), 'Труба');
    });
    // стыки (раструбы) и приямки
    const dB = (P('Dbell') - D) / 2;
    [-1, 1].forEach(sg => {
      for (let j = 1; ; j++) {
        const s = xm + sg * (hi + j * P('Lp')); if (Math.abs(s - xm) > span - 0.3) break;
        const z0 = atS(pts, 'inv', s);
        S.rect(fX(s) - (sg > 0 ? 0 : 0.15 * k), fY(z0 - t - dB), 0.15 * k, (D + 2 * dB) * k, 'Труба');
        const zb = atS(pts, 'zb', s);
        S.rect(fX(s) - P('lPr') * k / 2, fY(zb - P('dPr')), P('lPr') * k, P('dPr') * k, 'Траншея');
        if (sg > 0) callout(S, fX(s), fY(zb - P('dPr') / 2), fX(s) + 12, fY(zb) - 8, 6);
      }
    });
    // колодец
    S.rect(fX(xm) - P('aPit') * k / 2, fY(W.pitBottom), P('aPit') * k, P('hCrush') * k, 'Траншея');
    const plW = Math.min(P('aPit') - 0.2, 1.5);
    S.rect(fX(xm) - plW * k / 2, fY(plateTop - P('hPlate')), plW * k, P('hPlate') * k, 'Колодцы');
    [-1, 1].forEach(sg => S.rect(fX(xm) + sg * hi * k - (sg < 0 ? (hw - hi) * k : 0), fY(plateTop), (hw - hi) * k, W.Hround * k, 'Колодцы'));
    S.rect(fX(xm) - P('dSlab') * k / 2, fY(slabBot), P('dSlab') * k, P('hSlab') * k, 'Колодцы');
    S.rect(fX(xm) - P('dHatch') * k / 2, fY(slabBot + P('hSlab')), P('dHatch') * k, P('hHatch') * k, 'Колодцы');
    S.line(fX(xm) - hi * k, fY(W.p.inv), fX(xm) + hi * k, fY(W.p.inv), 'Колодцы');
    for (let z = plateTop + 0.45; z < slabBot - 0.1; z += 0.3) S.line(fX(xm) - hi * k + 1, fY(z), fX(xm) - hi * k + 4, fY(z), 'Колодцы');
    dimV(S, fX(xm) + hw * k + 22, fY(plateTop), fY(slabBot), Math.round(W.Hround * 1000));
    dimV(S, fX(xm) + hw * k + 28, fY(W.p.inv), fY(W.p.red), Math.round((W.p.red - W.p.inv) * 1000));
    dimH(S, fX(xm) - hi * k, fX(xm) + hi * k, fY(slabBot + P('hSlab') + P('hHatch')) + 8, Math.round(P('dMH') * 1000));
    dimH(S, fX(xm) - P('aPit') * k / 2, fX(xm) + P('aPit') * k / 2, fY(W.pitBottom) - 5, Math.round(P('aPit') * 1000), fY(W.pitBottom));
    callout(S, fX(xm - span + 1), fY(atS(pts, 'zb', xm - span + 1) + 0.03), fX(xm - span + 1) - 4, fY(zBase) - 4, 1);
    callout(S, fX(xm - span + 1.6), fY(atS(pts, 'zb', xm - span + 1.6) + P('hPrep') + 0.08), fX(xm - span + 1.6) + 2, fY(zBase) - 4, 2);
    callout(S, fX(xm - span + 2.3), fY(atS(pts, 'inv', xm - span + 2.3) + Dvn / 2), fX(xm - span + 2.3) + 2, fY(W.p.red) + 4, 3);
    callout(S, fX(xm) - hw * k + 0.5, fY(plateTop + 0.6), fX(xm) - 14, fY(W.p.red) + 4, 4);
    callout(S, fX(xm), fY(W.pitBottom + 0.04), fX(xm) - 8, fY(zBase) - 4, 5);
    const lg = ['1 — бетонная подготовка В7,5', '2 — ж.б. основание В15', `3 — труба ${pipeName}`, '4 — колодец (ГОСТ 8020-2016), скобы ходовые', '5 — щебёночная подсыпка', '6 — приямок монтажный (засыпать щебнем)'];
    lg.forEach((s, i) => S.text(25 + (i % 3) * 82, 103.5 - Math.floor(i / 3) * 3.6, 1.5, s));
  }

  /* ===== Поперечные профили для ОЗР, М 1:200 (две строки по 11) ===== */
  const CX = 25, CW = 620 / 11, k2 = 5;
  S.text(CX, 96, 3, 'Поперечные профили для расчёта объёмов земляных работ М 1:200');
  pts.forEach((p, i) => {
    const col = i % 11, row = Math.floor(i / 11);
    const cx = CX + col * CW + CW / 2, gy = 85 - row * 42;
    const B = p.B * k2, H = p.H * k2, bb = b * k2;
    S.text(cx, gy + 3.5, 2.2, `${p.no}-${p.no}`, 'Надписи', { al: 'c' });
    S.line(cx - B / 2 - 2, gy, cx + B / 2 + 2, gy, 'Траншея');
    S.pl([[cx - B / 2, gy], [cx - bb / 2, gy - H], [cx + bb / 2, gy - H], [cx + B / 2, gy]], 'Траншея');
    const yc = gy - H + R.hc * k2, half = (b / 2 + p.m * R.hc) * k2;
    S.line(cx - half, yc, cx + half, yc, 'Основание');
    S.circle(cx, yc, Rr * k2, 'Труба');
    S.text(cx, gy + 0.6, 1.3, Math.round(p.B * 1000), 'Размеры', { al: 'c' });
    S.text(cx - 0.8, gy - H / 2 + 1.5, 1.5, fx(p.Aloc, 1), 'Надписи', { al: 'r' });
    S.text(cx + 0.8, gy - H / 2 + 1.5, 1.5, fx(p.F, 1), 'Надписи', { al: 'l' });
  });
  S.text(CX, 8, 1.6, 'Над профилем — ширина траншеи поверху, мм; слева — S обратной засыпки местным грунтом, справа — S выемки, м²');

  /* ===== А-А М 1:50 ===== */
  const sortedH = pts.map(p => p.H).sort((a, z) => a - z), Htyp = sortedH[Math.floor(n / 2)];
  const pt = pts.reduce((a, p) => Math.abs(p.H - Htyp) < Math.abs(a.H - Htyp) ? p : a, pts[0]);
  const k3 = 20, Acx = 385, Agy = 300, AH = pt.H * k3, AB = pt.B * k3, Ab = b * k3, Ay0 = Agy - AH;
  S.text(Acx, Agy + 12, 3, 'А-А  М 1:50', 'Надписи', { al: 'c' });
  S.text(Acx, Agy + 7.5, 1.6, `типовое сечение вне колодцев (профиль ${pt.no}-${pt.no}, H = ${fx(pt.H)} м)`, 'Надписи', { al: 'c' });
  S.line(Acx - AB / 2 - 4, Agy, Acx + AB / 2 + 4, Agy, 'Траншея');
  S.pl([[Acx - AB / 2, Agy], [Acx - Ab / 2, Ay0], [Acx + Ab / 2, Ay0], [Acx + AB / 2, Agy]], 'Траншея', { w: 0.35 });
  const hp = P('hPrep') * k3, bp = P('bPrep') * k3, bbs = P('bBase') * k3, hb = P('hBase') * k3, R3 = Rr * k3;
  S.rect(Acx - bp / 2, Ay0, bp, hp, 'Основание');
  const yPipeB = Ay0 + hp + hb, yc3 = yPipeB + R3, a2 = R.alpha / 2, yTopB = yc3 - R3 * Math.cos(a2), xs = R3 * Math.sin(a2);
  const arc = []; for (let j = 0; j <= 16; j++) { const ang = Math.PI * 1.5 - a2 + 2 * a2 * j / 16; arc.push([Acx + R3 * Math.cos(ang), yc3 + R3 * Math.sin(ang)]); }
  S.pl([[Acx - bbs / 2, Ay0 + hp], [Acx - bbs / 2, yTopB], [Acx - xs, yTopB], ...arc, [Acx + xs, yTopB], [Acx + bbs / 2, yTopB], [Acx + bbs / 2, Ay0 + hp]], 'Основание', { closed: true });
  S.circle(Acx, yc3, R3, 'Труба'); S.circle(Acx, yc3, Dvn / 2 * k3, 'Труба');
  const half3 = (b / 2 + pt.m * R.hc) * k3;
  S.line(Acx - half3, yc3, Acx + half3, yc3, 'Основание');
  // арматура конструктивная: точки продольных стержней
  for (let j = 0; j < P('nLong'); j++) S.circle(Acx - bbs / 2 + 1 + j * (bbs - 2) / Math.max(1, P('nLong') - 1), Ay0 + hp + 1, 0.25, 'Основание');
  dimH(S, Acx - Ab / 2, Acx + Ab / 2, Ay0 - 15, Math.round(b * 1000), Ay0);
  dimH(S, Acx - bp / 2, Acx + bp / 2, Ay0 - 10, Math.round(P('bPrep') * 1000), Ay0);
  dimH(S, Acx - bbs / 2, Acx + bbs / 2, Ay0 - 5, Math.round(P('bBase') * 1000), Ay0 + hp);
  dimV(S, Acx + AB / 2 + 4, Ay0, Agy, Math.round(pt.H * 1000));
  const dx3 = Acx + bp / 2 + 4;
  dimV(S, dx3, Ay0, Ay0 + hp, Math.round(P('hPrep') * 1000));
  dimV(S, dx3 + 5, Ay0 + hp, yPipeB, Math.round(P('hBase') * 1000));
  dimV(S, dx3 + 10, yPipeB, yPipeB + 2 * R3, Math.round(D * 1000));
  S.text(Acx - (Ab / 2 + pt.m * AH / 2) - 1.5, Ay0 + AH / 2, 2.2, `1:${pt.m}`, 'Размеры', { al: 'r' });
  S.text(Acx + (Ab / 2 + pt.m * AH / 2) + 1.5, Ay0 + AH / 2, 2.2, `1:${pt.m}`, 'Размеры');
  callout(S, Acx + R3 * 0.5, yc3 + R3 * 0.6, Acx + 10, yc3 + 14, 1);
  callout(S, Acx - bbs / 2 + 2, Ay0 + hp + 2, Acx - 24, Ay0 + 8, 2);
  callout(S, Acx - bp / 2 + 1, Ay0 + hp / 2, Acx - 30, Ay0 + 2, 3);
  callout(S, Acx - half3 + 3, yc3 - 3, Acx - 34, yc3 + 4, 4);
  callout(S, Acx - 10, (yc3 + Agy) / 2, Acx - 22, (yc3 + Agy) / 2 + 8, 5);
  [`1 — труба ${pipeName}, D = ${Math.round(D * 1000)} мм`, `2 — ж.б. основание В15 (${P('nLong')}Ø10 А240, Ø6 А240 шаг ${Math.round(P('step6') * 1000)})`,
    '3 — бетонная подготовка В7,5', '4 — гравийно-галечниковый грунт (вручную, с трамбованием)', '5 — местный грунт'].forEach((s, i) => S.text(302, 218 - i * 3.6, 1.6, s));
  S.text(302, 218 + 3.6, 1.6, `α = ${P('alpha')}°`);

  /* ===== Б-Б М 1:50 (колодец) ===== */
  if (W) {
    const k = 20, Bcx = 560, gy = 300, Hk = W.Hk, mk = W.mk, a = P('aPit');
    const bY = z => gy - (W.p.black - z) * k;
    S.text(Bcx, gy + 12, 3, `Б-Б  М 1:50 (колодец ${W.no})`, 'Надписи', { al: 'c' });
    const top = (a / 2 + Hk * mk) * k;
    S.line(Bcx - top - 4, gy, Bcx + top + 4, gy, 'Траншея');
    S.pl([[Bcx - top, gy], [Bcx - a / 2 * k, bY(W.pitBottom)], [Bcx + a / 2 * k, bY(W.pitBottom)], [Bcx + top, gy]], 'Траншея', { w: 0.35 });
    const hw = P('dOut') / 2, hi = P('dMH') / 2, plateTop = W.p.inv - P('hTray'), slabBot = plateTop + W.Hround;
    const plW = Math.min(a - 0.2, 1.5);
    S.rect(Bcx - a / 2 * k, bY(W.pitBottom), a * k, P('hCrush') * k, 'Траншея');
    S.rect(Bcx - plW / 2 * k, bY(plateTop - P('hPlate')), plW * k, P('hPlate') * k, 'Колодцы');
    [-1, 1].forEach(sg => S.rect(Bcx + sg * hi * k - (sg < 0 ? (hw - hi) * k : 0), bY(plateTop), (hw - hi) * k, W.Hround * k, 'Колодцы'));
    for (let j = 1; j * 0.9 < W.Hround - 0.05; j++) S.line(Bcx - hw * k, bY(plateTop + j * 0.9), Bcx + hw * k, bY(plateTop + j * 0.9), 'Колодцы', {});
    S.rect(Bcx - P('dSlab') / 2 * k, bY(slabBot), P('dSlab') * k, P('hSlab') * k, 'Колодцы');
    S.rect(Bcx - P('dHatch') / 2 * k, bY(slabBot + P('hSlab')), P('dHatch') * k, P('hHatch') * k, 'Колодцы');
    S.circle(Bcx, bY(W.p.inv + Dvn / 2), Dvn / 2 * k, 'Труба');
    S.circle(Bcx, bY(W.p.inv + Dvn / 2), D / 2 * k, 'Труба');
    for (let z = plateTop + 0.75; z < slabBot - 0.1; z += 0.3) S.line(Bcx - hi * k + 0.5, bY(z), Bcx - hi * k + 3, bY(z), 'Колодцы');
    dimH(S, Bcx - hw * k, Bcx + hw * k, bY(slabBot + P('hSlab') + P('hHatch')) + 6, Math.round(P('dOut') * 1000));
    dimH(S, Bcx - a / 2 * k, Bcx + a / 2 * k, bY(W.pitBottom) - 5, Math.round(a * 1000), bY(W.pitBottom));
    dimV(S, Bcx + top + 9, bY(W.pitBottom), gy, Math.round(Hk * 1000));
    dimV(S, Bcx + hw * k + 6, bY(plateTop), bY(slabBot), Math.round(W.Hround * 1000));
    S.text(Bcx - (a / 2 + Hk * mk / 2) * k - 1.5, (gy + bY(W.pitBottom)) / 2, 2.2, `1:${mk}`, 'Размеры', { al: 'r' });
    callout(S, Bcx + a / 2 * k - 2, bY(W.pitBottom + 0.05), Bcx + top - 6, bY(W.pitBottom) + 2, 1);
    callout(S, Bcx + plW / 2 * k - 2, bY(plateTop - 0.07), Bcx + top - 2, bY(plateTop) + 6, 2);
    callout(S, Bcx + hw * k - 0.8, bY(plateTop + W.Hround * 0.6), Bcx + top + 2, bY(plateTop + W.Hround * 0.6), 3);
    callout(S, Bcx - P('dSlab') / 2 * k + 2, bY(slabBot + 0.07), Bcx - top + 4, gy + 5, 4);
    callout(S, Bcx, bY(slabBot + P('hSlab') + 0.05), Bcx + 8, gy + 7, 5);
    callout(S, Bcx - hi * k + 2, bY(plateTop + 0.75), Bcx - 14, bY(plateTop + 0.4), 6);
    const ringTxt = [W.n9 ? `КС10.9 — ${W.n9}` : '', W.n6 ? `КС10.6 — ${W.n6}` : '', W.n3 ? `КС10.3 — ${W.n3}` : ''].filter(Boolean).join(', ');
    ['1 — щебёночная подсыпка', '2 — плита днища ПД10', `3 — кольца стеновые: ${ringTxt}`, '4 — плита перекрытия ПП10', '5 — люк чугунный ГОСТ 3634-99', '6 — скобы ходовые (антикоррозионный лак)']
      .forEach((s, i) => S.text(480, 218 - i * 3.6, 1.6, s));
  }

  /* ===== Ведомость колодцев и примечания ===== */
  S.text(300, 191, 2.5, 'Ведомость колодцев (ГОСТ 8020-2016)');
  const wr = R.wells.map(w => [w.no, fx(w.p.red), fx(w.p.inv), fx(w.Hround, 1), w.n9, w.n6, w.n3, 1, 1, 1]);
  wr.push(['Итого', '', '', '', R.rings.n9, R.rings.n6, R.rings.n3, R.wells.length, R.wells.length, R.wells.length]);
  table(S, 300, 188, [18, 24, 24, 22, 17, 17, 17, 15, 15, 15], ['Колодец', 'Отм.\nземли, м', 'Отм.\nлотка, м', 'Высота\nколец, м', 'КС10.9', 'КС10.6', 'КС10.3', 'ПД10', 'ПП10', 'Люк'], wr, { hh: 8, rh: 4.5, th: 1.6 });
  const notes = [
    'Примечания',
    `1. Грунт — ${soilOf(st.variant)}; откосы по табл. 2: 1:${P('m15')} (H ≤ 1,5 м), 1:${P('m3')} (H ≤ 3 м), 1:${P('m5')} (H ≤ 5 м). Kр = ${P('Kr')}.`,
    `2. Горизонтали приняты ${fx(sc.base)}–${fx(sc.base + sc.step * (sc.contours.length - 1))} м через ${sc.step} м. Глубина до верха трубы ${P('hmin')}–${P('hmax')} м, наименьший уклон ${P('imin')}.`,
    '3. Обратная засыпка до середины трубы — гравийно-галечниковым грунтом вручную с трамбованием, выше — местным грунтом послойно.',
    '4. Трубы укладывать снизу вверх по уклону раструбами вперёд; приямки после предварительного испытания засыпать щебнем.',
    '5. Звено по монтажу: машинист автокрана 6р — 1; монтажники наружных трубопроводов 5р — 1, 4р — 2, 3р — 1, 2р — 1.',
  ];
  notes.forEach((s, i) => S.text(300, 150 - i * 4.4, i ? 1.7 : 2.4, s));

  /* ===== Технологическая схема М 1:500 ===== */
  const TSx = 315, TSw = 400, colW = TSw / 9, HC = 55;
  S.text(TSx - HC, 566, 3, 'Технологическая схема прокладки участка дождевой канализации открытым способом М 1:500');
  const ops = {
    1: ['Разработка траншеи', 'Экскаватор', ''],
    2: ['Устройство основания', 'Автобетоносмеситель,\nавтобетононасос,\nвиброрейка', 'Нерудные материалы,\nопалубка, бетон,\nарматура'],
    3: ['Устройство смотровых\nколодцев', 'Автокран', 'Сборные ж.б. элементы,\nлюки чугунные, бетон'],
    4: ['Устройство\nгидроизоляции', 'Битумоварочный\nкотёл прицепной', 'Битум строительный'],
    5: ['Монтаж трубопровода,\nзаделка стыков', 'Автокран, экскаватор', 'Трубы, резиновые\nуплотнительные кольца'],
    6: ['Предварительное\nиспытание на\nплотность', 'Насос', 'Вода'],
    7: ['Засыпка пазух', 'Автосамосвал,\nэкскаватор,\nтрамбовки', 'Щебень, гравийно-\nгалечниковый грунт'],
    8: ['Обратная засыпка\nтраншеи с уплотнением,\nпланировка', 'Экскаватор, бульдозер,\nлопаты, трамбовки', 'Местный грунт'],
    9: ['Окончательное\nиспытание на\nплотность', 'Насос', 'Вода'],
  };
  // выпуск — в начале трассы (слева), укладка идёт вверх по уклону вправо: слева готовые захватки
  const zoneOf = c => 9 - c;
  const tRows = [['Захватки', 6], ['Технологическая\nоперация', 14], ['Основные машины\nи механизмы', 13], ['Основные материалы\nи изделия', 13], ['Направление потока', 6]];
  let ty = 560; const tH = tRows.reduce((a, r) => a + r[1], 0);
  S.rect(TSx - HC, ty - tH, HC + TSw, tH, 'Таблицы');
  for (let c = 0; c <= 9; c++) S.line(TSx + c * colW, ty, TSx + c * colW, ty - tH + (c > 0 && c < 9 ? 6 : 0), 'Таблицы');
  tRows.forEach(([name, h], ri) => {
    S.mtext(TSx - HC / 2, ty - h / 2, 1.6, name, 'Таблицы');
    for (let c = 0; c < 9; c++) {
      const z = zoneOf(c), v = ri === 0 ? String(z) : ri < 4 ? ops[z][ri - 1] : '';
      if (v) S.mtext(TSx + c * colW + colW / 2, ty - h / 2, ri === 0 ? 2 : 1.4, v, 'Таблицы');
    }
    ty -= h; S.line(TSx - HC, ty, TSx + TSw, ty, 'Таблицы');
  });
  const ay = ty + 3;
  S.line(TSx + 20, ay, TSx + TSw - 20, ay, 'Надписи');
  [0.6, -0.6].forEach(d => S.line(TSx + TSw - 20, ay, TSx + TSw - 23, ay + d * 1.6, 'Надписи'));
  // площадка
  const ymin = Math.min(...sc.axis.map(p => p[1])), k5 = 2;
  const ts = routeOn(sc.axis, TSx, 427 - ymin * k5, k5, Ltot);
  const stations = []; for (let s = 0; s <= Ltot + 1e-6; s += 2) stations.push(s); if (stations[stations.length - 1] < Ltot) stations.push(Ltot);
  const off = (s, d) => { const q = ts.posAt(s); return [q.x + q.nx * d * k5, q.y + q.ny * d * k5]; };
  const zoneX = c => TSx + c * colW;
  const sAtX = x => { let best = 0, bd = 1e9; stations.forEach(s => { const d = Math.abs(ts.posAt(s).x - x); if (d < bd) { bd = d; best = s; } }); return best; };
  const sDone = sAtX(zoneX(2)); // захватки 9 и 8 — траншея засыпана
  const half = s => atS(pts, 'B', s) / 2;
  const edge = (sg, from, to, lay, o) => S.pl(stations.filter(s => s >= from - 1e-6 && s <= to + 1e-6).map(s => off(s, sg * half(s))), lay, o);
  [1, -1].forEach(sg => { edge(sg, sDone, Ltot, 'Траншея'); edge(sg, 0, sDone, 'Траншея', { lt: 'DASHED' }); });
  [1, -1].forEach(sg => S.pl(stations.map(s => off(s, sg * (half(s) + 1))), 'Границы', { lt: 'DASHED' }));
  S.pl(ts.ax, 'Ось_трассы', { w: 0.35 });
  // отвал грунта (с севера), ширина по объёму выемки при откосах 1:1
  // по прямым участкам между колодцами, чтобы отвал не ломался на поворотах
  let heapLabel = null;
  for (let j = 0; j < R.keys.length - 1; j++) {
    const xa = Math.max(pts[R.keys[j]].x + 1.5, sDone), xb = pts[R.keys[j + 1]].x - 1.5;
    if (xb - xa < 3) continue;
    const ss = []; for (let s = xa; s < xb; s += 2) ss.push(s); ss.push(xb);
    const q0 = ts.posAt((xa + xb) / 2);
    const o = (s, d) => { const q = ts.posAt(s); return [q.x + q0.nx * d * k5, q.y + q0.ny * d * k5]; };
    const hIn = Math.max(...ss.map(half)) + 1.5;
    const Fav = ss.reduce((a, s) => a + atS(pts, 'F', s), 0) / ss.length;
    const wH = 2 * Math.sqrt(Fav * P('Kr'));          // ширина отвала при откосах 1:1
    const tp = Math.min(wH / 2, (xb - xa) / 3);
    S.pl([o(xa, hIn), o(xb, hIn), o(xb - tp, hIn + wH), o(xa + tp, hIn + wH)], 'Отвал', { closed: true });
    S.line(...o(xa + tp, hIn + wH / 2), ...o(xb - tp, hIn + wH / 2), 'Отвал', { lt: 'DASHED' });
    if (!heapLabel || xb - xa > heapLabel[2]) heapLabel = [...o((xa + xb) / 2, hIn + wH * 0.75), xb - xa];
  }
  if (heapLabel) S.text(heapLabel[0], heapLabel[1], 1.8, 'Отвал грунта', 'Отвал', { al: 'c', va: 'm' });
  // временный проезд (с юга)
  const road1 = stations.map(s => off(s, -(hM + 3))), road2 = stations.map(s => off(s, -(hM + 7)));
  S.pl(road1, 'Проезд'); S.pl(road2, 'Проезд');
  const rq = off(Ltot * 0.08, -(hM + 5));
  S.text(rq[0], rq[1], 1.6, 'Временный проезд b = 4 м', 'Проезд', { va: 'm' });
  for (let c = 1; c < 9; c++) {
    const x = zoneX(c), yr = ts.yAtX(x);
    S.line(x, yr - (hM + 12) * k5, x, yr + 32, 'Границы', { lt: 'DASHED' });
  }
  const mach = { 1: ['Э'], 2: ['АБС', 'АБН'], 3: ['АК'], 4: ['БК'], 5: ['АК'], 6: ['Н'], 7: ['С', 'Э'], 8: ['Б'], 9: ['Н'] };
  const stores = { 2: 'Щиты опалубки', 3: 'Сборные ж.б. элементы\nколодцев', 4: 'Участок гидроизоляции\nтруб', 5: 'Трубы', 7: 'Щебень, гравийно-\nгалечниковый грунт' };
  for (let c = 0; c < 9; c++) {
    const z = zoneOf(c), xc = zoneX(c) + colW / 2, s = sAtX(xc), q = off(s, -(hM + 5));
    mach[z].forEach((m, j) => {
      const w = Math.max(6, txtW(m, 1.6) + 2), x0 = q[0] - (mach[z].length * 10) / 2 + j * 10 + 5 - w / 2;
      S.rect(x0, q[1] - 2, w, 4, 'Техника'); S.text(x0 + w / 2, q[1], 1.6, m, 'Техника', { al: 'c', va: 'm' });
    });
    if (stores[z]) {
      const sq = off(s, -(hM + 10));
      S.rect(sq[0] - 18, sq[1] - 3.5, 36, 7, 'Склады');
      S.mtext(sq[0], sq[1], 1.4, stores[z], 'Склады');
    }
  }
  const zq = off(Ltot * 0.03, half(0) + 2);
  S.text(zq[0], zq[1] + 2, 1.4, 'Граница зоны складирования и установки техники — 1 м от бровки', 'Границы');
  // временные здания и площадки
  const bx = TSx + 2, by = 371;
  const huts = ['1', '2', '3', '3', '4', '5', '6', '7'];
  huts.forEach((h, i) => { S.rect(bx + i * 13, by, 12, 8, 'Здания'); S.text(bx + i * 13 + 6, by + 4, 2, h, 'Здания', { al: 'c', va: 'm' }); });
  S.text(bx, by + 10, 1.8, 'Временные помещения', 'Здания');
  S.rect(bx, 338, 50, 30, 'Здания'); S.mtext(bx + 25, 353, 1.6, 'Площадка для стоянки\nкрупногабаритной техники\n25 × 15 м', 'Здания');
  S.rect(bx + 56, 350, 22, 12, 'Здания'); S.mtext(bx + 67, 356, 1.6, 'Мойка колёс\nвыезжающей\nтехники', 'Здания');
  S.line(bx + 104, by + 8, bx + 104, ts.yAtX(bx + 104) - (hM + 7) * k5, 'Проезд');
  S.line(bx + 112, by + 8, bx + 112, ts.yAtX(bx + 112) - (hM + 7) * k5, 'Проезд');
  [[bx + 118, 380], [TSx + 392, 380]].forEach(([x, y0]) => { S.rect(x, y0, 6, 4, 'Здания'); S.text(x + 3, y0 + 2, 1.4, 'ПП', 'Здания', { al: 'c', va: 'm' }); });
  const leg = ['1 — контрольно-пропускной пункт', '2 — прорабская', '3 — бытовые помещения', '4 — склад мелкоштучных материалов',
    '5 — женский санитарный узел', '6 — мужской санитарный узел', '7 — помещение для оборудования автомойки', 'ПП — противопожарный пункт (щит, песок)',
    'Э — экскаватор, Б — бульдозер, АК — автокран, С — автосамосвал,', 'АБС — автобетоносмеситель, АБН — автобетононасос,', 'БК — битумный котёл, Н — насос для испытаний'];
  leg.forEach((s, i) => S.text(TSx + 130 + (i < 8 ? 0 : 0), 385 - i * 3.5, 1.5, s, 'Надписи'));

  /* ===== Машины и механизмы ===== */
  const MX = 722, MW = 112;
  S.mtext(MX + MW / 2, 571, 2, 'Основные технические характеристики\nиспользуемых машин и механизмов', 'Надписи');
  const machines = [
    ['Экскаватор Doosan DX180LC', `Объём ковша 0,64 м³. Макс. глубина копания\n5645 мм (траншея до ${fx(Math.max(...pts.map(p => p.H)), 1)} м). Мощность 96 л.с.\nРабочий вес 14 000 кг`],
    ['Бульдозер Четра Т-11', 'Общая масса 20,8 т. Ёмкость отвала 5,8 м³.\nПодъём отвала 1000 мм, заглубление 550 мм'],
    ['Автокран КС-35719-1-02', 'Грузоподъёмность 16 000 кг. Длина стрелы\nс гуськом 8000 мм. Высота подъёма 18,4 м.\nПолная масса 15 430 кг'],
    ['Автосамосвал КАМАЗ 65115', 'Грузоподъёмность 15 000 кг. Колёсная база\n3190 мм. Мощность 298 л.с. Масса 25 200 кг'],
    ['Автобетоносмеситель КамАЗ-58145', 'Объём барабана 11 м³. Грузоподъёмность\n17 000 кг. Высота выгрузки 500–2200 мм.\nОбщая масса 27 500 кг'],
    ['Автобетононасос АБН 21 (58152А)', 'Производительность 90 м³/ч. Высота подачи\n21 м. Объём воронки 0,7 м³. Масса 17 500 кг'],
    ['Котёл битумный Б-400', 'Ёмкость 400 л. Нагрев до 200 °С. Длина шланга\n5 м. Габариты 3300×1500×2300 мм'],
    ['Насосный агрегат АОМЦ 20-10', 'Насос ЦНСг. Напор 200 м. Подача 100 м³/ч.\nДавление 20 атм'],
    ['Длинномер КАМАЗ', 'Грузоподъёмность 10–20 т. Длина борта 12 м'],
  ];
  let my = 562;
  machines.forEach(([name, spec]) => {
    const lines = spec.split('\n').length, h = 6 + lines * 3;
    S.rect(MX, my - h, MW, h, 'Таблицы');
    S.text(MX + 2, my - 3.6, 1.9, name, 'Надписи');
    spec.split('\n').forEach((s, i) => S.text(MX + 2, my - 7.4 - i * 3, 1.5, s, 'Надписи'));
    my -= h + 2;
  });

  /* ===== Таблицы объёмов (справа) ===== */
  const RX = 650;
  S.text(RX, 314, 2.4, 'Расчёт объёмов земляных работ по поперечным профилям');
  const ozrRows = pts.map((p, i) => {
    const o = R.parts[i];
    return [`${p.no}-${p.no}`, fx(p.F, 1), fx(p.Aloc, 1), fx(p.Agr, 2), o ? fx(o.l) : '', o ? Math.round(o.V) : '', o ? Math.round(o.Vloc) : '', o ? fx(o.Vgr, 1) : ''];
  });
  ozrRows.push(['', '', '', '', 'Итого', Math.round(R.Vtr), Math.round(R.VlocTr), fx(R.Vgr, 1)]);
  let yy = table(S, RX, 311, [18, 22, 24, 24, 24, 24, 26, 24],
    ['Номер\nпрофиля', 'S выемки,\nм²', 'S обр.\nзасыпки, м²', 'S гравийно-\nгалечн., м²', 'Длина\nучастка, м', 'Объём\nвыемки, м³', 'Объём обр.\nзасыпки, м³', 'Объём гр.-\nгалечн., м³'],
    ozrRows, { hh: 10, rh: 4.1, th: 1.6 });
  S.text(RX, yy - 4, 2.4, 'Таблица основных объёмов работ');
  table(S, RX, yy - 6, [9, 105, 14, 24, 34], ['№№\nпп', 'Наименование работ', 'Ед. изм.', 'Количество', 'Примечание'],
    totalRows(R, P).map(row => row.map(v => String(v))), { hh: 7, rh: 4.1, th: 1.6, left: [1, 4] });

  /* ===== штамп ===== */
  const SX = 651, SY = 5;
  S.rect(SX, SY, 185, 55, 'Рамка', { w: 0.5 });
  S.line(SX + 65, SY, SX + 65, SY + 55, 'Рамка');
  for (let i = 1; i < 11; i++) S.line(SX, SY + i * 5, SX + 65, SY + i * 5, 'Рамка');
  [7, 17, 40, 55].forEach(x => S.line(SX + x, SY + 30, SX + x, SY + 55, 'Рамка'));
  [17, 40, 55].forEach(x => S.line(SX + x, SY, SX + x, SY + 30, 'Рамка'));
  ['Изм.', 'Кол.уч', 'Лист', '№ док.', 'Подп.', 'Дата'].forEach((s, i) => S.text(SX + [1, 8, 18, 27, 41, 56][i], SY + 31, 1.6, s));
  ['Разработал', 'Проверил', '', 'Н. контр.', ''].forEach((s, i) => S.text(SX + 1, SY + 26 - i * 5, 1.8, s));
  S.line(SX + 65, SY + 40, SX + 185, SY + 40, 'Рамка');
  S.line(SX + 65, SY + 25, SX + 185, SY + 25, 'Рамка');
  S.line(SX + 135, SY, SX + 135, SY + 25, 'Рамка');
  S.line(SX + 135, SY + 15, SX + 185, SY + 15, 'Рамка');
  S.line(SX + 135, SY + 20, SX + 185, SY + 20, 'Рамка');
  [150, 165].forEach(x => S.line(SX + x, SY + 15, SX + x, SY + 25, 'Рамка'));
  S.text(SX + 125, SY + 45, 5, 'КУРСОВАЯ РАБОТА', 'Надписи', { al: 'c' });
  S.mtext(SX + 125, SY + 32.5, 1.9, 'Разработка технологической схемы прокладки\nподземного трубопровода участка дождевой канализации', 'Надписи');
  S.mtext(SX + 100, SY + 12.5, 1.8, `Технология и механизация процессов\nгородского строительства.\nПлан трубопровода. Профили. Объёмы работ.\nТехнологическая схема. Машины. Вариант ${st.variant}`, 'Надписи');
  [['Стадия', 142.5], ['Лист', 157.5], ['Листов', 175]].forEach(([s, x]) => S.text(SX + x, SY + 21.2, 1.8, s, 'Надписи', { al: 'c' }));
  [['КР', 142.5], ['1', 157.5], ['1', 175]].forEach(([s, x]) => S.text(SX + x, SY + 16.2, 2, s, 'Надписи', { al: 'c' }));
  S.mtext(SX + 160, SY + 7.5, 1.9, 'СГУ, кафедра\nстроительства и сервиса', 'Надписи');
  S.text(836, 1, 2, 'Формат А1', 'Надписи', { al: 'r' });
  return S;
}

/* ---------- DXF R12 ---------- */
function cp1251(str) {
  const out = [];
  for (const ch of str) {
    const c = ch.codePointAt(0);
    if (c < 128) out.push(c);
    else if (c >= 0x410 && c <= 0x44f) out.push(c - 0x410 + 0xc0);
    else {
      const m = { 0x401: 0xa8, 0x451: 0xb8, 0x2116: 0xb9, 0xab: 0xab, 0xbb: 0xbb, 0x2013: 0x96, 0x2014: 0x97, 0xb1: 0xb1 }[c];
      if (m) out.push(m);
      else for (const b of `\\U+${c.toString(16).toUpperCase().padStart(4, '0')}`) out.push(b.charCodeAt(0));
    }
  }
  return out;
}
const dxfText = s => s.replace(/Ø/g, '%%c').replace(/°/g, '%%d').replace(/≤/g, '<=').replace(/α/g, '\\U+03B1');
const nf = v => (Math.round(v * 10000) / 10000).toString();

function toDXF(S) {
  const L = [];
  const g = (code, v) => { L.push(String(code)); L.push(String(v)); };
  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$DWGCODEPAGE'); g(3, 'ANSI_1251');
  g(9, '$INSBASE'); g(10, 0); g(20, 0); g(30, 0);
  g(9, '$EXTMIN'); g(10, 0); g(20, 0); g(30, 0);
  g(9, '$EXTMAX'); g(10, 841); g(20, 594); g(30, 0);
  g(9, '$LIMMIN'); g(10, 0); g(20, 0);
  g(9, '$LIMMAX'); g(10, 841); g(20, 594);
  g(9, '$LTSCALE'); g(40, 1);
  g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 2);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
  g(0, 'LTYPE'); g(2, 'DASHED'); g(70, 0); g(3, '__ __ __'); g(72, 65); g(73, 2); g(40, 4); g(49, 3); g(49, -1);
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, Object.keys(LAYERS).length + 1);
  g(0, 'LAYER'); g(2, '0'); g(70, 0); g(62, 7); g(6, 'CONTINUOUS');
  Object.entries(LAYERS).forEach(([name, col]) => { g(0, 'LAYER'); g(2, name); g(70, 0); g(62, col); g(6, 'CONTINUOUS'); });
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'STYLE'); g(70, 1);
  g(0, 'STYLE'); g(2, 'STANDARD'); g(70, 0); g(40, 0); g(41, 0.85); g(50, 0); g(71, 0); g(42, 2.5); g(3, 'arial.ttf'); g(4, '');
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'BLOCKS'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
  for (const e of S.e) {
    if (e.t === 'line') { g(0, 'LINE'); g(8, e.l); if (e.lt) g(6, e.lt); g(10, nf(e.x1)); g(20, nf(e.y1)); g(30, 0); g(11, nf(e.x2)); g(21, nf(e.y2)); g(31, 0); }
    else if (e.t === 'circle') { g(0, 'CIRCLE'); g(8, e.l); g(10, nf(e.x)); g(20, nf(e.y)); g(30, 0); g(40, nf(e.r)); }
    else if (e.t === 'pl') {
      g(0, 'POLYLINE'); g(8, e.l); if (e.lt) g(6, e.lt); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, e.closed ? 1 : 0);
      if (e.w) { g(40, e.w); g(41, e.w); }
      for (const [x, y] of e.p) { g(0, 'VERTEX'); g(8, e.l); g(10, nf(x)); g(20, nf(y)); g(30, 0); }
      g(0, 'SEQEND'); g(8, e.l);
    } else if (e.t === 'text') {
      const h = { l: 0, c: 1, r: 2 }[e.al], v = { b: 0, m: 2 }[e.va];
      g(0, 'TEXT'); g(8, e.l); g(10, nf(e.x)); g(20, nf(e.y)); g(30, 0); g(40, nf(e.h)); g(1, dxfText(e.s));
      if (e.rot) g(50, nf(e.rot));
      g(41, 0.85); g(7, 'STANDARD');
      if (h || v) { g(72, h); g(11, nf(e.x)); g(21, nf(e.y)); g(31, 0); g(73, v); }
    }
  }
  g(0, 'ENDSEC'); g(0, 'EOF');
  const bytes = []; L.forEach(s => { bytes.push(...cp1251(s), 13, 10); });
  return new Uint8Array(bytes);
}

/* ---------- SVG-предпросмотр ---------- */
function toSVG(S) {
  const Y = y => (594 - y).toFixed(2), Xf = x => x.toFixed(2);
  const col = l => SVG_COLOR[LAYERS[l]] || '#111';
  const out = [`<svg class="sheet" viewBox="0 0 841 594" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Предпросмотр чертежа А1"><rect width="841" height="594" fill="#fff"/>`];
  for (const e of S.e) {
    const c = col(e.l);
    if (e.t === 'line') out.push(`<line x1="${Xf(e.x1)}" y1="${Y(e.y1)}" x2="${Xf(e.x2)}" y2="${Y(e.y2)}" stroke="${c}" stroke-width="0.18"${e.lt ? ' stroke-dasharray="1.5 0.8"' : ''}/>`);
    else if (e.t === 'circle') out.push(`<circle cx="${Xf(e.x)}" cy="${Y(e.y)}" r="${e.r.toFixed(2)}" fill="none" stroke="${c}" stroke-width="0.18"/>`);
    else if (e.t === 'pl') out.push(`<${e.closed ? 'polygon' : 'polyline'} points="${e.p.map(([x, y]) => Xf(x) + ',' + Y(y)).join(' ')}" fill="none" stroke="${c}" stroke-width="${Math.max(0.18, e.w || 0)}"${e.lt ? ' stroke-dasharray="1.5 0.8"' : ''}/>`);
    else if (e.t === 'text') {
      const anchor = { l: 'start', c: 'middle', r: 'end' }[e.al], base = e.va === 'm' ? 'central' : 'alphabetic';
      out.push(`<text x="${Xf(e.x)}" y="${Y(e.y)}" font-size="${(e.h / 0.72).toFixed(2)}" fill="${c}" text-anchor="${anchor}" dominant-baseline="${base}" font-family="Arial, sans-serif"${e.rot ? ` transform="rotate(${(-e.rot).toFixed(2)} ${Xf(e.x)} ${Y(e.y)})"` : ''}>${esc(e.s)}</text>`);
    }
  }
  out.push('</svg>');
  return out.join('');
}

/* ---------- страница ---------- */
let drawTimer = 0, lastSheet = null;
function renderDrawing() {
  const R = compute(), box = document.getElementById('sheet');
  const btn = document.getElementById('dl-dxf');
  if (R.err.length) { box.innerHTML = '<div class="warn">Сначала заполните трассу — чертёж строится из расчёта.</div>'; btn.disabled = true; lastSheet = null; return; }
  lastSheet = buildSheet(R);
  box.innerHTML = toSVG(lastSheet);
  btn.disabled = false;
}
window.scheduleDrawing = () => { clearTimeout(drawTimer); drawTimer = setTimeout(renderDrawing, 400); };
document.getElementById('dl-dxf').addEventListener('click', () => {
  if (!lastSheet) renderDrawing();
  if (!lastSheet) return;
  const blob = new Blob([toDXF(lastSheet)], { type: 'application/dxf' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `kursovaya-variant${appState().variant}.dxf`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
renderDrawing();
