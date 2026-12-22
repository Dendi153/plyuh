/* Страны, города и демонстрационное расписание.
   Города, аэропорты и расстояния настоящие, рейсы, авиакомпании и цены придуманы:
   они считаются из названия маршрута и даты, поэтому при каждом поиске одинаковы. */
(function () {
  'use strict';
  // код, город, аэропорт, широта, долгота, часовой пояс, крупный узел
  const RAW = {
    'Україна': [['KBP', 'Київ', 'Бориспіль', 50.34, 30.89, 'Europe/Kiev'], ['LWO', 'Львів', 'ім. Данила Галицького', 49.81, 23.96, 'Europe/Kiev'], ['ODS', 'Одеса', 'Одеса', 46.43, 30.68, 'Europe/Kiev'], ['HRK', 'Харків', 'Харків', 49.92, 36.29, 'Europe/Kiev'], ['DNK', 'Дніпро', 'Дніпро', 48.36, 35.10, 'Europe/Kiev']],
    'Індонезія': [['DPS', 'Денпасар, Балі', 'Нгурах-Рай', -8.75, 115.17, 'Asia/Makassar'], ['LOP', 'Ломбок', 'Ломбок', -8.76, 116.28, 'Asia/Makassar'], ['CGK', 'Джакарта', 'Сукарно-Хатта', -6.13, 106.66, 'Asia/Jakarta'], ['YIA', 'Джок’якарта', 'Кулон-Прого', -7.90, 110.06, 'Asia/Jakarta']],
    'Таїланд': [['HKT', 'Пхукет', 'Пхукет', 8.11, 98.31, 'Asia/Bangkok'], ['BKK', 'Бангкок', 'Суварнабхумі', 13.69, 100.75, 'Asia/Bangkok', 1], ['USM', 'Самуї', 'Самуї', 9.55, 100.06, 'Asia/Bangkok'], ['KBV', 'Крабі', 'Крабі', 8.10, 98.99, 'Asia/Bangkok']],
    'Мальдіви': [['MLE', 'Мале', 'Велана', 4.19, 73.53, 'Indian/Maldives']],
    'В’єтнам': [['CXR', 'Нячанг', 'Камрань', 11.99, 109.22, 'Asia/Ho_Chi_Minh'], ['PQC', 'Фукуок', 'Фукуок', 10.17, 103.99, 'Asia/Ho_Chi_Minh'], ['SGN', 'Хошимін', 'Таншоннят', 10.82, 106.65, 'Asia/Ho_Chi_Minh'], ['HAN', 'Ханой', 'Нойбай', 21.22, 105.81, 'Asia/Ho_Chi_Minh']],
    'Туреччина': [['IST', 'Стамбул', 'Стамбул', 41.26, 28.74, 'Europe/Istanbul', 1], ['AYT', 'Анталія', 'Анталія', 36.90, 30.80, 'Europe/Istanbul'], ['BJV', 'Бодрум', 'Мілас', 37.25, 27.66, 'Europe/Istanbul'], ['ADB', 'Ізмір', 'Аднан Мендерес', 38.29, 27.16, 'Europe/Istanbul']],
    'ОАЕ': [['DXB', 'Дубай', 'Дубай', 25.25, 55.36, 'Asia/Dubai', 1], ['AUH', 'Абу-Дабі', 'Заїд', 24.43, 54.65, 'Asia/Dubai', 1], ['SHJ', 'Шарджа', 'Шарджа', 25.33, 55.52, 'Asia/Dubai']],
    'Єгипет': [['HRG', 'Хургада', 'Хургада', 27.18, 33.80, 'Africa/Cairo'], ['SSH', 'Шарм-еш-Шейх', 'Шарм-еш-Шейх', 27.98, 34.39, 'Africa/Cairo'], ['CAI', 'Каїр', 'Каїр', 30.12, 31.41, 'Africa/Cairo']],
    'Польща': [['WAW', 'Варшава', 'ім. Шопена', 52.17, 20.97, 'Europe/Warsaw', 1], ['KRK', 'Краків', 'Баліце', 50.08, 19.78, 'Europe/Warsaw']],
    'Шрі-Ланка': [['CMB', 'Коломбо', 'Бандаранаїке', 7.18, 79.88, 'Asia/Colombo']],
    'Індія': [['GOI', 'Гоа', 'Даболім', 15.38, 73.83, 'Asia/Kolkata'], ['DEL', 'Делі', 'Індіра Ганді', 28.57, 77.10, 'Asia/Kolkata', 1], ['BOM', 'Мумбаї', 'Чхатрапаті Шіваджі', 19.09, 72.87, 'Asia/Kolkata']],
    'Китай': [['SYX', 'Санья', 'Фенікс', 18.30, 109.41, 'Asia/Shanghai'], ['PEK', 'Пекін', 'Шоуду', 40.08, 116.58, 'Asia/Shanghai', 1], ['PVG', 'Шанхай', 'Пудун', 31.14, 121.81, 'Asia/Shanghai']],
    'Японія': [['NRT', 'Токіо', 'Наріта', 35.77, 140.39, 'Asia/Tokyo'], ['KIX', 'Осака', 'Кансай', 34.43, 135.24, 'Asia/Tokyo']],
    'Сінгапур': [['SIN', 'Сінгапур', 'Чангі', 1.36, 103.99, 'Asia/Singapore', 1]],
    'Італія': [['FCO', 'Рим', 'Ф’юмічіно', 41.80, 12.25, 'Europe/Rome'], ['MXP', 'Мілан', 'Мальпенса', 45.63, 8.72, 'Europe/Rome'], ['VCE', 'Венеція', 'Марко Поло', 45.51, 12.35, 'Europe/Rome']],
    'Іспанія': [['BCN', 'Барселона', 'Ель-Прат', 41.30, 2.08, 'Europe/Madrid'], ['MAD', 'Мадрид', 'Барахас', 40.47, -3.56, 'Europe/Madrid']],
    'Франція': [['CDG', 'Париж', 'Шарль-де-Голль', 49.01, 2.55, 'Europe/Paris'], ['NCE', 'Ніцца', 'Лазурний Берег', 43.66, 7.22, 'Europe/Paris']],
    'Сербія': [['BEG', 'Белград', 'Нікола Тесла', 44.82, 20.29, 'Europe/Belgrade']],
    'Грузія': [['TBS', 'Тбілісі', 'Шота Руставелі', 41.67, 44.95, 'Asia/Tbilisi'], ['BUS', 'Батумі', 'Батумі', 41.61, 41.60, 'Asia/Tbilisi']],
    'Вірменія': [['EVN', 'Єреван', 'Звартноц', 40.15, 44.40, 'Asia/Yerevan']],
    'Казахстан': [['ALA', 'Алмати', 'Алмати', 43.35, 77.04, 'Asia/Almaty', 1], ['NQZ', 'Астана', 'Нурсултан Назарбаєв', 51.02, 71.47, 'Asia/Almaty']],
    'Куба': [['HAV', 'Гавана', 'Хосе Марті', 22.99, -82.41, 'America/Havana'], ['VRA', 'Варадеро', 'Варадеро', 23.03, -81.44, 'America/Havana']],
    'Бразилія': [['GIG', 'Ріо-де-Жанейро', 'Галеан', -22.81, -43.25, 'America/Sao_Paulo']]
  };
  const COUNTRIES = Object.keys(RAW).map(name => ({ name, cities: RAW[name].map(a => ({ code: a[0], name: a[1], short: a[1].split(',')[0], airport: a[2], la: a[3], lo: a[4], tz: a[5], hub: !!a[6], country: name })) }));
  const CITY = {}; COUNTRIES.forEach(c => c.cities.forEach(t => CITY[t.code] = t));
  const HUBS = Object.values(CITY).filter(c => c.hub);
  const LINES = [['ЛГ', 'Лагуна', '#0a9aa3'], ['МС', 'Мусон', '#3f56c4'], ['ПЛ', 'Полюс', '#0b6fae'], ['КР', 'Корал', '#e0234c'], ['ТП', 'Тропік', '#2f8a3b']].map(a => ({ code: a[0], name: a[1], color: a[2] }));
  const CLASSES = { eco: { name: 'Економ', k: 1 }, comf: { name: 'Комфорт', k: 1.65 }, biz: { name: 'Бізнес', k: 3.3 } };

  /* ---------- даты: строки вида 2027-01-12 ---------- */
  const DAY = 864e5, p2 = n => String(n).padStart(2, '0');
  const iso = d => d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
  const utc = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const addDays = (s, n) => iso(new Date(utc(s) + n * DAY));
  const diff = (a, b) => Math.round((utc(b) - utc(a)) / DAY);
  const today = () => { const n = new Date(); return n.getFullYear() + '-' + p2(n.getMonth() + 1) + '-' + p2(n.getDate()); };

  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; }
  const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  const offC = {}, fmtC = {};
  function offset(tz, ms) { // смещение пояса в минутах на этот день
    const k = tz + Math.floor(ms / DAY); if (k in offC) return offC[k];
    const f = fmtC[tz] || (fmtC[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }));
    const o = {}; f.formatToParts(new Date(ms)).forEach(p => o[p.type] = +p.value);
    return offC[k] = Math.round((Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute) - Math.floor(ms / 6e4) * 6e4) / 6e4);
  }
  const local = (ms, tz) => { const d = new Date(ms + offset(tz, ms) * 6e4); return { date: iso(d), time: p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()), min: d.getUTCHours() * 60 + d.getUTCMinutes() }; };

  function dist(a, b) {
    const r = Math.PI / 180, q = Math.sin((b.la - a.la) * r / 2) ** 2 + Math.cos(a.la * r) * Math.cos(b.la * r) * Math.sin((b.lo - a.lo) * r / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(q));
  }
  const air = km => Math.round((km / 840 * 60 + 34) / 5) * 5;

  const memo = {};
  function search(from, to, date) {
    const key = from + to + date; if (memo[key]) return memo[key];
    const A = CITY[from], B = CITY[to]; if (!A || !B || from === to) return [];
    const D = dist(A, B), r = rng(hash(key)), route = rng(hash(from + to)), wd = new Date(utc(date)).getUTCDay(), ahead = diff(today(), date), md = date.slice(5);
    let k = 1; if (wd === 5 || wd === 0) k *= 1.11; if (wd === 2 || wd === 3) k *= .93; if (md > '12-24' || md < '01-09') k *= 1.32; else if (md > '05-31' && md < '09-01') k *= 1.1;
    if (ahead < 4) k *= 1.35; else if (ahead < 10) k *= 1.16; else if (ahead > 60) k *= .94;
    k *= .92 + r() * .18;
    const base = (1540 + D * 2.4) * k, direct = D < 4200 ? 4 + Math.floor(route() * 4) : D < 11200 ? 1 + Math.floor(route() * 2.4) : 0;
    const hubs = HUBS.filter(h => h.code !== from && h.code !== to && dist(A, h) > 500 && dist(h, B) > 500 && dist(A, h) + dist(h, B) < D * 1.38 + 700);
    const via = hubs.length ? (D < 1500 ? 2 : 6 + Math.floor(route() * 4)) : 0, out = [];
    const make = (stops, i) => {
      const line = LINES[Math.floor(r() * LINES.length)], pts = [A];
      if (stops) { const h1 = hubs[Math.floor(r() * hubs.length)]; pts.push(h1); if (stops > 1) { const h2 = hubs.filter(h => h !== h1 && dist(A, h1) + dist(h1, h) + dist(h, B) < D * 1.6 + 900 && dist(h1, h) > 400)[0]; if (h2) pts.push(h2); } }
      pts.push(B);
      const dm = Math.round((20 + r() * 1400) / 5) * 5, d0 = utc(date); let t = d0 + dm * 6e4; t -= offset(A.tz, t) * 6e4; t += (d0 + dm * 6e4 - (t + offset(A.tz, t) * 6e4)); const t0 = t, segs = [];
      for (let q = 0; q < pts.length - 1; q++) {
        if (q) t += (65 + Math.round(r() * r() * 380 / 5) * 5) * 6e4;
        const L = air(dist(pts[q], pts[q + 1])), s = { from: pts[q].code, to: pts[q + 1].code, dep: t, arr: t + L * 6e4, no: line.code + ' ' + (100 + Math.floor(r() * 880)) }; segs.push(s); t = s.arr;
      }
      const n = segs.length - 1, dep = local(t0, A.tz), arr = local(t, B.tz), wait = (t - t0) / 6e4 - segs.reduce((s, x) => s + (x.arr - x.dep) / 6e4, 0);
      let pr = base * (n === 0 ? 1.2 : n === 1 ? .96 : .85) * (.9 + r() * .34) * (dep.min < 330 ? .94 : 1) * (1 - Math.min(wait, 600) / 6000);
      out.push({ id: key + i, date, from, to, line, segs, stops: n, dep, arr, plus: diff(date, arr.date), dur: Math.round((t - t0) / 6e4), t0, t1: t, price: Math.round(pr / 10) * 10, left: r() < .22 ? 1 + Math.floor(r() * 3) : 4 + Math.floor(r() * 6), bag: r() > .28 });
    };
    for (let i = 0; i < direct; i++) make(0, i); for (let i = 0; i < via; i++) make(r() < .24 && D > 5000 ? 2 : 1, direct + i);
    const now = Date.now() + 9e5; return memo[key] = out.filter(f => f.t0 > now).sort((a, b) => a.t0 - b.t0);
  }
  const minC = {};
  function minPrice(from, to, date) { const k = from + to + date; if (!(k in minC)) { const l = search(from, to, date); minC[k] = l.length ? Math.min(...l.map(f => f.price)) : null; } return minC[k]; }
  const fare = (f, cls) => Math.round(f.price * CLASSES[cls].k / 10) * 10;
  const childFare = p => Math.round(p * .75 / 10) * 10;

  /* схема салона для отрезка: узкий или широкий самолёт, занятые места */
  function cabin(seg, cls) {
    const wide = seg.arr - seg.dep > 5.5 * 36e5;
    const L = { eco: wide ? [['A', 'B', 'C'], ['D', 'E', 'F'], ['G', 'H', 'K']] : [['A', 'B', 'C'], ['D', 'E', 'F']], comf: wide ? [['A', 'B'], ['D', 'E', 'F'], ['H', 'K']] : [['A', 'B', 'C'], ['D', 'E', 'F']], biz: wide ? [['A'], ['D', 'F'], ['K']] : [['A', 'C'], ['D', 'F']] }[cls];
    const R = { biz: [1, wide ? 6 : 3], comf: wide ? [8, 12] : [5, 8], eco: wide ? [20, 38] : [10, 27] }[cls], rows = [];
    for (let n = R[0]; n <= R[1]; n++) rows.push({ n, seats: L.map(g => g.map(c => ({ id: n + c, busy: hash(seg.no + seg.dep + n + c) % 100 < 46 }))) });
    return { wide, rows };
  }

  window.Data = { COUNTRIES, CITY, LINES, CLASSES, search, minPrice, fare, childFare, cabin, addDays, diff, today, utc, iso, local, hash, rng };
})();
