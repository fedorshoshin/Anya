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

/* ---------- построение листа ---------- */
function buildSheet(R) {
  const P = R.P, S = new Sheet(), pts = R.pts, n = pts.length;
  const D = R.D, Rr = R.Rr, b = R.b, t = P('t');
  const typ = pipeTypeOf(appState().variant);
  const pipeName = `${typ} ${Math.round(P('Dvn') * 100)}.${Math.round(P('Lp') * 10)}`;

  // рамка
  S.rect(0, 0, 841, 594, 'Рамка');
  S.rect(20, 5, 816, 584, 'Рамка', { w: 0.7 });
  S.text(428, 578, 6, 'Разработка технологической схемы прокладки подземного трубопровода участка дождевой канализации', 'Надписи', { al: 'c' });

  /* ===== 1. План М 1:1000 (1 м = 1 мм) ===== */
  const PX = 30, PY = 440, sc = SCHEME_V7;
  S.text(PX, PY + sc.h + 8, 3.5, 'План участка трубопровода дождевой канализации М 1:1000');
  S.rect(PX, PY, sc.w, sc.h, 'Рамка');
  sc.contours.forEach((c, i) => {
    const p = []; for (let k = 0; k < c.length; k += 2) p.push([PX + c[k], PY + c[k + 1]]);
    S.pl(p, 'Горизонтали');
    const z = fx(sc.base + i * sc.step);
    const a = p[Math.min(4, p.length - 1)], bb = p[Math.min(6, p.length - 1)];
    let ang = Math.atan2(bb[1] - a[1], bb[0] - a[0]) * 180 / Math.PI;
    if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    S.text(a[0], a[1] + 0.6, 1.8, z, 'Горизонтали', { rot: ang });
  });
  const ax = sc.axis.map(([x, y]) => [PX + x, PY + y]);
  S.pl(ax, 'Ось_трассы', { w: 0.5 });
  const segL = []; let tot = 0;
  for (let i = 1; i < ax.length; i++) { const l = Math.hypot(ax[i][0] - ax[i - 1][0], ax[i][1] - ax[i - 1][1]); segL.push(l); tot += l; }
  const scaleAlong = tot / (pts[n - 1].x || 1); // подгонка, если трасса в калькуляторе изменена
  const posAt = s => {
    s *= scaleAlong;
    for (let i = 0; i < segL.length; i++) {
      if (s <= segL[i] + 1e-6 || i === segL.length - 1) {
        const r = Math.min(1, s / segL[i]), A = ax[i], B = ax[i + 1];
        const dx = (B[0] - A[0]) / segL[i], dy = (B[1] - A[1]) / segL[i];
        return { x: A[0] + (B[0] - A[0]) * r, y: A[1] + (B[1] - A[1]) * r, nx: -dy, ny: dx };
      }
      s -= segL[i];
    }
  };
  pts.forEach(p => {
    const q = posAt(p.x);
    S.line(q.x - q.nx * 1.5, q.y - q.ny * 1.5, q.x + q.nx * 1.5, q.y + q.ny * 1.5, 'Ось_трассы');
    let ang = Math.atan2(q.ny, q.nx) * 180 / Math.PI, flip = false;
    if (ang > 90 || ang < -90) { ang += 180; flip = true; }
    const put = (off, s, lay) => {
      const x = q.x + q.nx * off, y = q.y + q.ny * off, outward = (off > 0) !== flip;
      S.text(x, y, 1.6, s, lay, { rot: ang, al: outward ? 'l' : 'r', va: 'm' });
    };
    put(2.5, fx(p.black), 'Отметки_черные');
    put(-2.5, fx(p.red), 'Отметки_красные');
    if (p.mh) {
      S.circle(q.x, q.y, 1.2, 'Колодцы');
      S.text(q.x + 2, q.y + 2, 2.5, R.mhNo[p.i], 'Колодцы');
    }
  });
  if (sc.arrow) {
    const [[x1, y1], [x2, y2]] = sc.arrow.map(([x, y]) => [PX + x, PY + y]);
    S.line(x1, y1, x2, y2, 'Ось_трассы');
    const a = Math.atan2(y2 - y1, x2 - x1);
    [0.5, -0.5].forEach(d => S.line(x2, y2, x2 - 2.5 * Math.cos(a + d), y2 - 2.5 * Math.sin(a + d), 'Ось_трассы'));
  }
  S.text(PX, PY - 5, 2, `Ось трассы — ${pipeName}, Ø${Math.round(P('Dvn') * 1000)} ж.б. Чёрным — натурные отметки, красным — проектные. Горизонтали через ${sc.step} м.`);

  /* ===== 2. Продольный профиль (гор. 1:1000 — 1 мм/м, верт. 1:100 — 10 мм/м) ===== */
  const TX = 25, HX = 50, X0 = TX + HX + 5;            // колонка заголовков таблицы и начало профиля
  const rowsDef = [
    ['Отметка лотка трубы', 16], ['Проектная отметка\nземли', 16], ['Натурная отметка\nземли', 16],
    ['Обозначение трубы\nи тип изоляции', 12], ['Основание', 8], ['Уклон\nДлина', 12], ['Расстояние, м', 10], ['Номер колодца', 8],
  ];
  const TBot = 80, TTop = TBot + rowsDef.reduce((a, r) => a + r[1], 0);
  const UG = Math.floor(Math.min(...pts.map(p => p.zb))) - 1;
  const X = x => X0 + x, Y = z => TTop + (z - UG) * 10;
  const XE = X(pts[n - 1].x) + 5;
  const zTop = Math.max(...pts.map(p => Math.max(p.black, p.red)));
  S.text(TX, Y(zTop) + 18, 3.5, 'Продольный профиль участка трубопровода дождевой канализации');
  S.text(TX, Y(zTop) + 12, 2.5, 'Мгор 1:1000, Мверт 1:100');
  // таблица
  S.rect(TX, TBot, XE - TX, TTop - TBot, 'Таблицы');
  S.line(TX + HX, TBot, TX + HX, TTop, 'Таблицы');
  let y = TTop; const rowY = {};
  rowsDef.forEach(([name, h]) => {
    rowY[name] = [y - h, y];
    S.mtext(TX + HX / 2, y - h / 2, 2, name, 'Таблицы');
    y -= h; S.line(TX, y, XE, y, 'Таблицы');
  });
  const r = k => rowY[rowsDef[k][0]];
  S.text(TX + 1, TTop + 1, 2.5, `УГ ${fx(UG)}`);
  // вертикали, значения
  pts.forEach(p => {
    const x = X(p.x), key = R.keys.includes(p.i);
    S.line(x, TTop, x, Y(p.black), 'Сетка');
    [1, 2].forEach(k => S.line(x, r(k)[0], x, r(k)[1], 'Таблицы'));
    S.line(x, r(6)[0], x, r(6)[1], 'Таблицы');
    S.text(x - 0.6, r(1)[0] + 1.5, 1.8, fx(p.red), 'Отметки_красные', { rot: 90 });
    S.text(x - 0.6, r(2)[0] + 1.5, 1.8, fx(p.black), 'Таблицы', { rot: 90 });
    if (key) {
      S.line(x, r(0)[0], x, r(0)[1], 'Таблицы');
      S.text(x - 0.6, r(0)[0] + 1.5, 1.8, fx(p.inv), 'Таблицы', { rot: 90 });
      [5, 7].forEach(k => S.line(x, r(k)[0], x, r(k)[1], 'Таблицы'));
    }
    if (p.mh) S.text(x, (r(7)[0] + r(7)[1]) / 2, 2.5, R.mhNo[p.i], 'Таблицы', { al: 'c', va: 'm' });
    if (p.i) {
      const xm = (X(pts[p.i - 1].x) + x) / 2;
      S.text(xm, (r(6)[0] + r(6)[1]) / 2, 1.6, fx(p.d), 'Таблицы', { al: 'c', va: 'm', rot: p.d < 8 ? 90 : 0 });
    }
  });
  const xm0 = (X(0) + X(pts[n - 1].x)) / 2;
  S.mtext(xm0, (r(3)[0] + r(3)[1]) / 2, 2, `ЖЕЛЕЗОБЕТОННЫЕ ТРУБЫ ${pipeName} ПО ГОСТ 6482-2011\nОБМАЗОЧНАЯ ГОРЯЧИМ БИТУМОМ ЗА 2 РАЗА`, 'Таблицы');
  S.mtext(xm0, (r(4)[0] + r(4)[1]) / 2, 2, 'ЖЕЛЕЗОБЕТОННОЕ', 'Таблицы');
  R.segs.forEach(sg => {
    const xa = X(pts[sg.a].x), xb = X(pts[sg.b].x), [y0, y1] = r(5);
    const down = R.inv[sg.b] < R.inv[sg.a];
    S.line(xa, down ? y1 : y0, xb, down ? y0 : y1, 'Таблицы');
    const xc = (xa + xb) / 2, wide = xb - xa > 14;
    S.text(xc + (wide ? 0 : 2), y1 - 2.6, 1.6, fx(sg.i, 3), 'Таблицы', { al: wide ? 'c' : 'l' });
    S.text(xc + (wide ? 0 : 2), y0 + 1, 1.6, fx(sg.len), 'Таблицы', { al: wide ? 'c' : 'l' });
  });
  // линии профиля
  const line = k => pts.map(p => [X(p.x), Y(p[k])]);
  S.pl(line('black'), 'Рельеф_сущ');
  S.pl(line('red'), 'Рельеф_проект', { lt: 'DASHED' });
  S.pl(line('inv'), 'Труба', { w: 0.35 });
  S.pl(line('top'), 'Труба');
  S.pl(pts.map(p => [X(p.x), Y(p.zb + P('hPrep'))]), 'Основание');
  S.pl(pts.map(p => [X(p.x), Y(p.zb)]), 'Основание');
  R.wells.forEach(w => {
    const x = X(w.p.x), hw = P('dOut') / 2;
    S.rect(x - hw, Y(w.pitBottom + P('hCrush')), 2 * hw, Y(w.p.red) - Y(w.pitBottom + P('hCrush')), 'Колодцы');
    S.text(x + 2, Y(w.p.inv) + 6, 2.2, `Колодец ${w.no}`, 'Колодцы', { rot: 90 });
  });
  S.text(X(pts[0].x) + 2, Y(pts[0].inv) - 6, 1.8, 'Лоток трубы, шелыга, ЖБ основание В15, бетонная подготовка В7,5', 'Труба');

  /* ===== 3. Поперечные профили для ОЗР, М 1:200 (5 мм/м) ===== */
  const CX = 300, CW = 66, CH = 38, CTop = 548, k2 = 5;
  S.text(CX, CTop + 6, 3.5, 'Поперечные профили для расчёта объёмов земляных работ М 1:200');
  pts.forEach((p, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const cx = CX + col * CW + CW / 2, gy = CTop - row * CH - 9;
    const B = p.B * k2, H = p.H * k2, bb = b * k2;
    S.text(cx, gy + 4, 2.5, `${p.no}-${p.no}`, 'Надписи', { al: 'c' });
    S.line(cx - B / 2 - 3, gy, cx + B / 2 + 3, gy, 'Траншея');
    S.pl([[cx - B / 2, gy], [cx - bb / 2, gy - H], [cx + bb / 2, gy - H], [cx + B / 2, gy]], 'Траншея');
    const yc = gy - H + R.hc * k2, half = (b / 2 + p.m * R.hc) * k2;
    S.line(cx - half, yc, cx + half, yc, 'Основание');
    S.circle(cx, yc, Rr * k2, 'Труба');
    S.text(cx, gy + 0.6, 1.4, Math.round(p.B * 1000), 'Размеры', { al: 'c' });
    S.text(cx - 1, gy - H / 2 + 1.5, 1.6, fx(p.Aloc, 1), 'Надписи', { al: 'r' });
    S.text(cx + 1, gy - H / 2 + 1.5, 1.6, fx(p.F, 1), 'Надписи', { al: 'l' });
  });
  S.text(CX, CTop - 6 * CH + 2, 1.8, 'Над траншеей — ширина поверху, мм; слева — S обр. засыпки местным грунтом, справа — S выемки, м²');

  /* ===== 4. Типовое сечение А-А, М 1:50 (20 мм/м) ===== */
  const sortedH = pts.map(p => p.H).sort((a, z) => a - z), Htyp = sortedH[Math.floor(n / 2)];
  const pt = pts.reduce((a, p) => Math.abs(p.H - Htyp) < Math.abs(a.H - Htyp) ? p : a, pts[0]);
  const k3 = 20, Acx = 430, Agy = 300, AH = pt.H * k3, AB = pt.B * k3, Ab = b * k3, Ay0 = Agy - AH;
  S.text(Acx, Agy + 8, 3.5, 'А-А  М 1:50', 'Надписи', { al: 'c' });
  S.text(Acx, Agy + 3, 1.8, `типовое сечение вне колодцев, профиль ${pt.no}-${pt.no} (H = ${fx(pt.H)} м)`, 'Надписи', { al: 'c' });
  S.line(Acx - AB / 2 - 8, Agy, Acx + AB / 2 + 8, Agy, 'Траншея');
  S.pl([[Acx - AB / 2, Agy], [Acx - Ab / 2, Ay0], [Acx + Ab / 2, Ay0], [Acx + AB / 2, Agy]], 'Траншея', { w: 0.35 });
  const hp = P('hPrep') * k3, bp = P('bPrep') * k3, bbs = P('bBase') * k3, hb = P('hBase') * k3, R3 = Rr * k3;
  S.rect(Acx - bp / 2, Ay0, bp, hp, 'Основание');
  const yPipeB = Ay0 + hp + hb, yc3 = yPipeB + R3, a2 = R.alpha / 2, yTopB = yc3 - R3 * Math.cos(a2), xs = R3 * Math.sin(a2);
  const arc = []; for (let k = 0; k <= 16; k++) { const ang = Math.PI * 1.5 - a2 + (2 * a2) * k / 16; arc.push([Acx + R3 * Math.cos(ang), yc3 + R3 * Math.sin(ang)]); }
  S.pl([[Acx - bbs / 2, Ay0 + hp], [Acx - bbs / 2, yTopB], [Acx - xs, yTopB], ...arc, [Acx + xs, yTopB], [Acx + bbs / 2, yTopB], [Acx + bbs / 2, Ay0 + hp]], 'Основание', { closed: true });
  S.circle(Acx, yc3, R3, 'Труба');
  S.circle(Acx, yc3, P('Dvn') / 2 * k3, 'Труба');
  const half3 = (b / 2 + pt.m * R.hc) * k3;
  S.line(Acx - half3, yc3, Acx + half3, yc3, 'Основание');
  // размеры
  dimH(S, Acx - Ab / 2, Acx + Ab / 2, Ay0 - 15, Math.round(b * 1000), Ay0);
  dimH(S, Acx - bp / 2, Acx + bp / 2, Ay0 - 10, Math.round(P('bPrep') * 1000), Ay0);
  dimH(S, Acx - bbs / 2, Acx + bbs / 2, Ay0 - 5, Math.round(P('bBase') * 1000), Ay0 + hp);
  dimV(S, Acx + AB / 2 + 6, Ay0, Agy, Math.round(pt.H * 1000));
  const dx3 = Acx + bp / 2 + 5;
  dimV(S, dx3, Ay0, Ay0 + hp, Math.round(P('hPrep') * 1000));
  dimV(S, dx3 + 6, Ay0 + hp, yPipeB, Math.round(P('hBase') * 1000));
  dimV(S, dx3 + 12, yPipeB, yPipeB + 2 * R3, Math.round(D * 1000));
  S.text(Acx - (Ab / 2 + pt.m * AH / 2) - 2, Ay0 + AH / 2, 2.5, `1:${pt.m}`, 'Размеры', { al: 'r' });
  S.text(Acx + (Ab / 2 + pt.m * AH / 2) + 2, Ay0 + AH / 2, 2.5, `1:${pt.m}`, 'Размеры');
  const lab = (x1, y1, x2, s) => { S.line(x1, y1, x2, y1 + 0, 'Надписи'); S.text(x2 - 1, y1 + 0.8, 2, s, 'Надписи', { al: 'r' }); };
  const xl = Acx - AB / 2 - 6;
  lab(Acx, yc3 + R3 * 0.6, xl, `Труба ж.б. ${pipeName}, D = ${Math.round(D * 1000)} мм`);
  lab(Acx - bbs / 2 + 1, Ay0 + hp + 2, xl, 'Ж.б. основание В15');
  lab(Acx - bp / 2 + 1, Ay0 + hp / 2, xl, 'Бетонная подготовка В7,5');
  lab(Acx - half3 + 2, yc3 - 4, xl, 'Гравийно-галечниковый грунт');
  lab(Acx - half3 + 4, (yc3 + Agy) / 2, xl, 'Местный грунт');
  S.text(Acx, Ay0 - 24, 1.8, `α = ${P('alpha')}°; армирование конструктивное: ${P('nLong')}Ø10 А240, Ø6 А240 шаг ${Math.round(P('step6') * 1000)}`, 'Надписи', { al: 'c' });

  /* ===== 5. Таблицы ===== */
  const RX = 570;
  S.text(RX, 580 - 8, 3, 'Расчёт объёмов земляных работ по поперечным профилям');
  const ozrRows = pts.map((p, i) => {
    const o = R.parts[i];
    return [`${p.no}-${p.no}`, fx(p.H), fx(p.F, 1), fx(p.Aloc, 1), fx(p.Agr, 2), o ? fx(o.l) : '', o ? Math.round(o.V) : '', o ? Math.round(o.Vloc) : '', o ? fx(o.Vgr, 1) : ''];
  });
  ozrRows.push(['', '', '', '', '', 'Итого', Math.round(R.Vtr), Math.round(R.VlocTr), fx(R.Vgr, 1)]);
  let yy = table(S, RX, 566, [20, 16, 26, 28, 24, 24, 26, 28, 26],
    ['Номер\nпрофиля', 'H, м', 'S выемки,\nм²', 'S обр.\nзасыпки, м²', 'S гравийно-\nгалечн., м²', 'Длина\nучастка, м', 'Объём\nвыемки, м³', 'Объём обр.\nзасыпки, м³', 'Объём\nгравийно-\nгалечн., м³'],
    ozrRows, { hh: 14, rh: 5.5, th: 1.8 });
  yy -= 10;
  S.text(RX, yy + 2, 3, 'Таблица основных объёмов работ');
  const tr = totalRows(R, P).map(row => row.map(v => String(v).replace(/^– /, '  – ')));
  yy = table(S, RX, yy - 2, [10, 120, 16, 26, 46], ['№№\nпп', 'Наименование работ', 'Ед. изм.', 'Количество', 'Примечание'], tr, { hh: 9, rh: 5.5, th: 1.8, left: [1, 4] });
  yy -= 10;
  S.text(RX, yy + 2, 3, 'Ведомость колодцев (ГОСТ 8020-2016)');
  const wr = R.wells.map(w => [w.no, fx(w.p.red), fx(w.p.inv), fx(w.Hround, 1), w.n9, w.n6, w.n3, 1, 1, 1]);
  wr.push(['Итого', '', '', '', R.rings.n9, R.rings.n6, R.rings.n3, R.wells.length, R.wells.length, R.wells.length]);
  table(S, RX, yy - 2, [18, 26, 26, 24, 18, 18, 18, 16, 16, 18], ['Колодец', 'Отм.\nземли, м', 'Отм.\nлотка, м', 'Высота\nколец, м', 'КС10.9', 'КС10.6', 'КС10.3', 'ПД10', 'ПП10', 'Люк'], wr, { hh: 9, rh: 5.5, th: 1.8 });

  /* ===== примечания ===== */
  const notes = [
    'Примечания',
    `1. Грунт — ${soilOf(appState().variant)}; крутизна откосов по табл. 2: 1:${P('m15')} (H ≤ 1,5 м), 1:${P('m3')} (H ≤ 3 м), 1:${P('m5')} (H ≤ 5 м).`,
    `2. Отметки горизонталей приняты ${fx(sc.base)}–${fx(sc.base + sc.step * (sc.contours.length - 1))} м, шаг ${sc.step} м.`,
    `3. Глубина до верха трубы ${P('hmin')}–${P('hmax')} м, наименьший уклон ${P('imin')} (СП 32.13330.2018).`,
    `4. Коэффициент разрыхления Kр = ${P('Kr')}. Обратная засыпка до середины трубы — гравийно-галечниковым`,
    '    грунтом вручную с трамбованием, выше — местным грунтом послойно.',
    '5. Приямки после предварительного испытания засыпать щебнем.',
  ];
  notes.forEach((s, i) => S.text(300, 180 - i * 5, i ? 2 : 2.5, s));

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
  S.mtext(SX + 125, SY + 32.5, 2, 'Разработка технологической схемы прокладки\nподземного трубопровода участка дождевой канализации', 'Надписи');
  S.mtext(SX + 100, SY + 12.5, 2, `Технология и механизация процессов\nгородского строительства.\nПлан, профили, объёмы работ\nВариант ${appState().variant}`, 'Надписи');
  [['Стадия', 142.5], ['Лист', 157.5], ['Листов', 175]].forEach(([s, x]) => S.text(SX + x, SY + 21.2, 1.8, s, 'Надписи', { al: 'c' }));
  [['КР', 142.5], ['1', 157.5], ['1', 175]].forEach(([s, x]) => S.text(SX + x, SY + 16.2, 2, s, 'Надписи', { al: 'c' }));
  S.mtext(SX + 160, SY + 7.5, 2, 'СГУ, кафедра\nстроительства и сервиса', 'Надписи');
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
    if (e.t === 'line') { g(0, 'LINE'); g(8, e.l); g(10, nf(e.x1)); g(20, nf(e.y1)); g(30, 0); g(11, nf(e.x2)); g(21, nf(e.y2)); g(31, 0); }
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
    if (e.t === 'line') out.push(`<line x1="${Xf(e.x1)}" y1="${Y(e.y1)}" x2="${Xf(e.x2)}" y2="${Y(e.y2)}" stroke="${c}" stroke-width="0.18"/>`);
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
