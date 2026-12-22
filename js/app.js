/* Интерфейс: заставка, поиск, расписание, бронирование, мои брони */
(function () {
  'use strict';
  const D = window.Data, S = window.Scene, $ = s => document.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('plyuh.uk.' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('plyuh.uk.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
  const rub = n => n.toLocaleString('uk-UA') + '\u00a0₴';
  const plural = (n, a, b, c) => { const d = n % 10, h = n % 100; return n + '\u00a0' + (d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c); };
  const MON = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'], MONF = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'], MONN = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
  const WD = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'], WDF = ['неділя', 'понеділок', 'вівторок', 'середа', 'четвер', 'п’ятниця', 'субота'];
  const dp = s => new Date(D.utc(s)), dShort = s => dp(s).getUTCDate() + ' ' + MON[dp(s).getUTCMonth()], dFull = s => dp(s).getUTCDate() + ' ' + MONF[dp(s).getUTCMonth()], wd = s => WD[dp(s).getUTCDay()], wdf = s => WDF[dp(s).getUTCDay()];
  const dur = m => (m >= 60 ? Math.floor(m / 60) + '\u00a0год' : '') + (m % 60 ? ' ' + m % 60 + '\u00a0хв' : '');
  const city = c => D.CITY[c], X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>';
  const LAST = D.addDays(D.today(), 330);

  /* ================= состояние поиска ================= */
  const def = { from: 'KBP', to: 'DPS', d1: D.addDays(D.today(), 21), d2: D.addDays(D.today(), 35), round: true, ad: 2, ch: 0, cls: 'eco' };
  const q = Object.assign({}, def, store.get('search', {}));
  if (!city(q.from) || !city(q.to) || q.from === q.to) { q.from = def.from; q.to = def.to; }
  if (!(q.d1 >= D.today() && q.d1 <= LAST)) { q.d1 = def.d1; q.d2 = def.d2; } if (!(q.d2 >= q.d1)) q.d2 = D.addDays(q.d1, 14);
  if (!D.CLASSES[q.cls]) q.cls = 'eco';
  let leg = 0, picks = [null, null], sort = 'price', flt = {}, flights = [];
  const route = () => leg ? { from: q.to, to: q.from, date: q.d2 } : { from: q.from, to: q.to, date: q.d1 };
  const people = () => q.ad + q.ch, paxText = () => plural(people(), 'пасажир', 'пасажири', 'пасажирів');
  const party = f => q.ad * D.fare(f, q.cls) + q.ch * D.childFare(D.fare(f, q.cls));

  function form() {
    const a = city(q.from), b = city(q.to);
    $('#fFrom').textContent = a.name; $('#fFromC').textContent = a.country + ', ' + a.code; $('#fTo').textContent = b.name; $('#fToC').textContent = b.country + ', ' + b.code;
    $('#fD1').textContent = dShort(q.d1); $('#fD1C').textContent = wdf(q.d1);
    $('#fD2').textContent = q.round ? dShort(q.d2) : 'Не треба'; $('#fD2C').textContent = q.round ? wdf(q.d2) : 'в один бік'; $('[data-pop=d2]').classList.toggle('off', !q.round);
    $('#fPax').textContent = plural(people(), 'людина', 'людини', 'людей'); $('#fPaxC').textContent = D.CLASSES[q.cls].name.toLowerCase();
    $$('[name=round]').forEach(r => r.checked = (r.value === '1') === q.round); store.set('search', q);
  }
  function changed() { leg = 0; picks = [null, null]; form(); results(); }

  /* ================= всплывающие окна выбора ================= */
  const pop = $('#pop'); let opener = null, pc = null, pq = '', calAt = null;
  function openPop(btn) {
    if (opener === btn) return closePop(); closePop(); opener = btn; btn.setAttribute('aria-expanded', 'true'); const k = btn.dataset.pop;
    if (k === 'd2' && !q.round) { q.round = true; changed(); }
    if (k === 'from' || k === 'to') { pc = city(q[k]).country; pq = ''; } else calAt = (k === 'd2' ? q.d2 : q.d1).slice(0, 7);
    pop.hidden = false; pop.style.animation = ''; drawPop(true); place();
    const a = $$('[aria-pressed=true]', pop)[0]; if (k === 'from' || k === 'to') { $$('ul', pop).forEach(u => { const s = u.querySelector('[aria-pressed=true]'); if (s) u.scrollTop = s.offsetTop - u.offsetTop - 60; }); if (matchMedia('(pointer:fine)').matches) $('#pq').focus({ preventScroll: true }); } else (a || $$('button:not(:disabled)', pop)[0]).focus({ preventScroll: true });
  }
  function closePop(back) { if (!opener) return; opener.setAttribute('aria-expanded', 'false'); if (back) opener.focus({ preventScroll: true }); opener = null; pop.hidden = true; pop.innerHTML = ''; }
  function place() {
    if (!opener) return; pop.style.maxHeight = ''; const r = opener.getBoundingClientRect(), h = pop.offsetHeight, w = pop.offsetWidth, up = r.top - 14, dn = innerHeight - r.bottom - 14;
    pop.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + 'px';
    if (dn >= h || dn > up) { pop.style.top = r.bottom + 8 + 'px'; pop.style.bottom = 'auto'; pop.style.maxHeight = dn + 'px'; } else { pop.style.top = 'auto'; pop.style.bottom = innerHeight - r.top + 8 + 'px'; pop.style.maxHeight = up + 'px'; }
  }
  function drawPop(first) {
    const k = opener.dataset.pop;
    if (k === 'from' || k === 'to') {
      pop.setAttribute('aria-label', k === 'from' ? 'Звідки: країна і місто' : 'Куди: країна і місто');
      if (first) pop.innerHTML = `<div class="pick"><input id="pq" type="search" placeholder="Країна або місто" aria-label="Знайти країну або місто" autocomplete="off"><div></div></div>`;
      const nz = t => t.toLowerCase().replace(/ґ/g, 'г').replace(/['’ʼ`]/g, ''), s = nz(pq.trim()), hit = t => nz(t).includes(s);
      const cs = D.COUNTRIES.filter(c => !s || hit(c.name) || c.cities.some(t => hit(t.name) || hit(t.code))); if (cs.length && !cs.some(c => c.name === pc)) pc = cs[0].name;
      const cur = cs.find(c => c.name === pc), ts = cur ? cur.cities.filter(t => !s || hit(cur.name) || hit(t.name) || hit(t.code)) : [], other = q[k === 'from' ? 'to' : 'from'];
      const box = $('.pick>div'), sc = box.firstElementChild ? box.firstElementChild.scrollTop : 0;
      box.innerHTML = cs.length ? `<ul><li class="cap">Країна</li>${cs.map(c => `<li><button type="button" data-c="${esc(c.name)}" aria-pressed="${c.name === pc}">${esc(c.name)}</button></li>`).join('')}</ul>
        <ul><li class="cap">Місто</li>${ts.map((t, i) => { const p = t.code === other ? null : k === 'to' ? D.minPrice(q.from, t.code, q.d1) : D.minPrice(t.code, q.to, q.d1); return `<li class="slide" style="--i:${i}"><button type="button" data-t="${t.code}" aria-pressed="${t.code === q[k]}"><span>${esc(t.name)}<small>${esc(t.airport)}, ${t.code}</small></span>${p ? `<em>від ${rub(p)}</em>` : ''}</button></li>`; }).join('')}</ul>` : '<p style="padding:20px;grid-column:1/-1">Такого міста в демо немає. Спробуй інше.</p>';
      if (box.firstElementChild) box.firstElementChild.scrollTop = sc;
    } else if (k === 'pax') {
      pop.setAttribute('aria-label', 'Пасажири і клас');
      const r = (id, t, s, n, lo) => `<div class="r"><span>${t}<small>${s}</small></span><span class="stepr"><button type="button" data-n="${id}-" aria-label="Менше: ${t}" ${n <= lo ? 'disabled' : ''}>−</button><b>${n}</b><button type="button" data-n="${id}+" aria-label="Більше: ${t}" ${people() >= 6 ? 'disabled' : ''}>+</button></span></div>`;
      pop.innerHTML = `<div class="paxs">${r('ad', 'Дорослі', 'від 12 років', q.ad, 1)}${r('ch', 'Діти', '2–11 років, знижка 25%', q.ch, 0)}<div class="seg" role="group" aria-label="Клас">${Object.entries(D.CLASSES).map(([i, c]) => `<button type="button" data-k="${i}" aria-pressed="${q.cls === i}">${c.name}</button>`).join('')}</div><button type="button" class="cta" data-ok>Готово</button></div>`;
    } else {
      const back = k === 'd2'; pop.setAttribute('aria-label', back ? 'Дата назад' : 'Дата туди'); const [y, m] = calAt.split('-').map(Number), ms = [0, 1].map(i => D.iso(new Date(Date.UTC(y, m - 1 + i, 1))));
      const lo = back ? q.d1 : D.today(), grid = ms.map(f => {
        const n = dp(D.iso(new Date(Date.UTC(dp(f).getUTCFullYear(), dp(f).getUTCMonth() + 1, 0)))).getUTCDate(), sh = (dp(f).getUTCDay() + 6) % 7, ds = Array.from({ length: n }, (_, i) => D.addDays(f, i)), ok = d => d >= lo && d <= LAST;
        const ps = ds.map(d => ok(d) ? D.minPrice(back ? q.to : q.from, back ? q.from : q.to, d) : null), mn = Math.min(...ps.filter(Boolean));
        return `<div><h3>${MONN[dp(f).getUTCMonth()]} ${dp(f).getUTCFullYear()}</h3><div class="g">${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'].map(t => `<span>${t}</span>`).join('')}${ds.map((d, i) => { const sel = d === q.d1 || q.round && d === q.d2, inn = q.round && d > q.d1 && d < q.d2; return `<button type="button" data-d="${d}" ${i ? '' : `style="grid-column:${sh + 1}"`} class="${sel ? 'sel' : inn ? 'in' : ''}" aria-pressed="${sel}" aria-label="${dFull(d)}${ps[i] ? ', від ' + rub(ps[i]) : ''}" ${ok(d) ? '' : 'disabled'}>${i + 1}<small class="${ps[i] && ps[i] <= mn * 1.03 ? 'lo' : ''}">${ps[i] ? (ps[i] / 1000).toFixed(ps[i] < 1e4 ? 1 : 0).replace('.', ',') : '&nbsp;'}</small></button>`; }).join('')}</div></div>`;
      });
      pop.innerHTML = `<div class="cal"><header><p>${back ? 'Коли назад?' : 'Коли летимо?'} <span style="font-weight:500;color:var(--soft)">Ціни від, тис. ₴</span></p><div class="nav"><button type="button" data-m="-1" aria-label="Попередній місяць" ${calAt <= D.today().slice(0, 7) ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button><button type="button" data-m="1" aria-label="Наступний місяць" ${ms[1] > LAST ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button></div></header><div class="ms">${grid.join('')}</div></div>`;
    }
  }
  pop.addEventListener('input', e => { if (e.target.id === 'pq') { pq = e.target.value; drawPop(); } });
  pop.addEventListener('keydown', e => { if (e.target.id === 'pq' && e.key === 'Enter') { const t = pop.querySelector('[data-t]'); if (t) t.click(); } });
  pop.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const k = opener.dataset.pop, d = b.dataset;
    if (d.c) { pc = d.c; drawPop(); const t = pop.querySelector(`[data-c="${CSS.escape(pc)}"]`); if (t) t.focus({ preventScroll: true }); }
    else if (d.t) { const o = k === 'from' ? 'to' : 'from'; if (d.t === q[o]) q[o] = q[k]; q[k] = d.t; closePop(true); changed(); }
    else if (d.m) { const [y, m] = calAt.split('-').map(Number); calAt = D.iso(new Date(Date.UTC(y, m - 1 + +d.m, 1))).slice(0, 7); drawPop(); place(); }
    else if (d.d) {
      if (k === 'd1') { const n = Math.max(1, D.diff(q.d1, q.d2)); q.d1 = d.d; if (q.d2 <= q.d1) q.d2 = D.addDays(q.d1, n) > LAST ? LAST : D.addDays(q.d1, n); const go = q.round; closePop(true); changed(); if (go) openPop($('[data-pop=d2]')); }
      else { q.d2 = d.d; closePop(true); changed(); }
    }
    else if (d.n) { q[d.n.slice(0, 2)] += d.n[2] === '+' ? 1 : -1; const id = d.n; changed(); drawPop(); const t = pop.querySelector(`[data-n="${id}"]:not(:disabled)`) || pop.querySelector('[data-ok]'); t.focus({ preventScroll: true }); }
    else if (d.k) { q.cls = d.k; changed(); drawPop(); pop.querySelector(`[data-k=${q.cls}]`).focus({ preventScroll: true }); }
    else if ('ok' in d) closePop(true);
  });
  $$('[data-pop]').forEach(b => b.addEventListener('click', () => openPop(b)));
  $('#swap').addEventListener('click', () => { [q.from, q.to] = [q.to, q.from]; changed(); });
  $$('[name=round]').forEach(r => r.addEventListener('change', () => { q.round = r.value === '1'; closePop(); changed(); }));
  $('#find').addEventListener('submit', e => { e.preventDefault(); closePop(); leg = 0; picks = [null, null]; toList(true); });
  addEventListener('resize', () => { if (opener) place(); });

  /* ================= расписание ================= */
  const dayPart = m => m < 360 ? 0 : m < 720 ? 1 : m < 1080 ? 2 : 3, PARTS = ['Ніч, 0–6', 'Ранок, 6–12', 'День, 12–18', 'Вечір, 18–24'];
  function toList(load) {
    $('#flights').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
    if (load && !calm) { results(true); $('#list').innerHTML = '<li class="load"></li>'.repeat(4); clearTimeout(toList.t); toList.t = setTimeout(list, 620); } else results();
  }
  function results(noList) {
    clearTimeout(toList.t); const r = route(), A = city(r.from), B = city(r.to);
    flights = D.search(r.from, r.to, r.date); if (leg && picks[0]) flights = flights.filter(f => f.t0 > picks[0].t1 + 72e5);
    flt = { stops: [0, 1, 2], part: [0, 1, 2, 3], line: D.LINES.map(l => l.code), max: Infinity };
    $('#legs').innerHTML = q.round ? `<button type="button" data-leg="0" aria-pressed="${!leg}">Туди, ${dShort(q.d1)}${picks[0] ? `: ${picks[0].dep.time}, ${rub(party(picks[0]))}` : ''}</button><button type="button" data-leg="1" aria-pressed="${!!leg}" ${picks[0] ? '' : 'disabled'}>Назад, ${dShort(q.d2)}${picks[0] ? '' : ': спершу вибери рейс туди'}</button>` : '';
    $('#rTitle').innerHTML = `${esc(A.short)}<svg viewBox="0 0 30 18" aria-label="до" role="img"><path d="M2 9h25m-7-7 7 7-7 7" stroke-width="3"/></svg>${esc(B.name)}`;
    $('#rSub').textContent = `${dFull(r.date)}, ${wdf(r.date)}. ${paxText()}, ${D.CLASSES[q.cls].name.toLowerCase()}. Час місцевий.`;
    const lo = leg && picks[0] ? picks[0].arr.date : leg ? q.d1 : D.today(), ds = []; let s = D.addDays(r.date, -3); if (s < lo) s = lo; for (let i = 0; i < 7; i++) ds.push(D.addDays(s, i));
    const ps = ds.map(d => { const p = d <= LAST ? D.minPrice(r.from, r.to, d) : null; return p && Math.round(p * D.CLASSES[q.cls].k / 10) * 10; }), v = ps.filter(Boolean), mn = Math.min(...v), mx = Math.max(...v);
    $('#days').innerHTML = ds.map((d, i) => `<button type="button" data-day="${d}" class="${ps[i] === mn ? 'lo' : ''}" aria-pressed="${d === r.date}" style="--i:${i};--h:${ps[i] ? 50 + 50 * (ps[i] - mn) / Math.max(mx - mn, 1) : 44}" aria-label="${dFull(d)}: ${ps[i] ? 'від ' + rub(ps[i]) : 'рейсів немає'}${ps[i] === mn ? ', найдешевше' : ''}" ${ps[i] ? '' : 'disabled'}><b>${ps[i] ? (innerWidth < 700 ? (ps[i] / 1000).toFixed(1).replace('.', ',') + ' т.' : rub(ps[i])) : 'немає'}</b><span>${dShort(d)}, ${wd(d)}</span></button>`).join('');
    filters(); if (!noList) list();
  }
  function filters() {
    const n = fn => flights.filter(fn).length, ps = flights.map(f => D.fare(f, q.cls)), lo = Math.min(...ps), hi = Math.max(...ps);
    const ck = (g, v, t, c) => c ? `<label class="ck"><input type="checkbox" data-g="${g}" value="${v}" checked><span>${esc(t)}</span><em>${c}</em></label>` : '';
    $('#filters').innerHTML = `<summary>Фільтри</summary>` + (flights.length ? `<fieldset><legend>Пересадки</legend>${ck('stops', 0, 'Прямий', n(f => f.stops === 0))}${ck('stops', 1, 'Одна', n(f => f.stops === 1))}${ck('stops', 2, 'Дві', n(f => f.stops === 2))}</fieldset>
      <fieldset><legend>Виліт</legend>${PARTS.map((t, i) => ck('part', i, t, n(f => dayPart(f.dep.min) === i))).join('')}</fieldset>
      <fieldset><legend id="maxL">Ціна до ${rub(hi)}</legend><input type="range" id="max" min="${Math.ceil(lo / 100) * 100}" max="${Math.ceil(hi / 100) * 100}" step="100" value="${Math.ceil(hi / 100) * 100}" aria-labelledby="maxL"></fieldset>
      <fieldset><legend>Авіакомпанія</legend>${D.LINES.map(l => ck('line', l.code, l.name, n(f => f.line.code === l.code))).join('')}</fieldset><button type="button" class="link" data-reset>Скинути</button>` : '<p class="hint">Рейсів немає, фільтрувати нічого.</p>');
  }
  const SORT = { price: ['Дешевше', (a, b) => a.price - b.price, f => rub(D.fare(f, q.cls))], fast: ['Швидше', (a, b) => a.dur - b.dur || a.price - b.price, f => dur(f.dur)], dep: ['Раніше виліт', (a, b) => a.t0 - b.t0, f => f.dep.time], arr: ['Раніше приліт', (a, b) => a.t1 - b.t1, f => f.arr.time + (f.plus ? ' +' + f.plus : '')] };
  const room = (a, b) => (a.left < people()) - (b.left < people()); // рейсы, где всем не хватит мест, уходят вниз
  function list() {
    const fs = flights.filter(f => flt.stops.includes(f.stops) && flt.part.includes(dayPart(f.dep.min)) && flt.line.includes(f.line.code) && D.fare(f, q.cls) <= flt.max);
    $('#sort').innerHTML = Object.entries(SORT).map(([k, s]) => { const b = fs.slice().sort(s[1]).sort(room)[0]; return `<button type="button" data-s="${k}" aria-pressed="${k === sort}">${s[0]}<small>${b ? s[2](b) : '—'}</small></button>`; }).join('');
    fs.sort(SORT[sort][1]).sort(room);
    $('#list').innerHTML = fs.length ? fs.map(card).join('') : `<li class="none" data-ui><b>${flights.length ? 'Під фільтри нічого не підійшло' : 'На цю дату рейсів немає'}</b>${flights.length ? 'Зніми частину фільтрів, рейси на цей день є.' : 'Вибери сусідню дату в рядку з цінами.'}${flights.length ? '<br><button type="button" class="cta" data-reset>Скинути фільтри</button>' : ''}</li>`;
  }
  const stopsText = f => f.stops ? plural(f.stops, 'пересадка', 'пересадки', 'пересадок') : 'без пересадок';
  function segsHtml(f) {
    return f.segs.map((s, i) => { const A = city(s.from), B = city(s.to), a = D.local(s.dep, A.tz), b = D.local(s.arr, B.tz), n = f.segs[i + 1]; return `<div class="sg"><b>${a.time}</b> ${esc(A.short)}, ${esc(A.airport)} <b>→ ${b.time}</b> ${esc(B.short)}, ${esc(B.airport)}<small>${dShort(a.date)}, рейс ${s.no}, у дорозі ${dur((s.arr - s.dep) / 6e4)}</small></div>${n ? `<div class="sg wt">Пересадка, ${esc(B.short)}: ${dur((n.dep - s.arr) / 6e4)}</div>` : ''}`; }).join('');
  }
  function card(f, i) {
    const p = D.fare(f, q.cls), A = city(f.from), B = city(f.to), t = party(f);
    return `<li class="fl" data-ui style="--i:${i}"><div class="a"><div class="ln" style="--c:${f.line.color}"><b>${f.line.name}</b> ${f.segs.map(s => s.no).join(', ')} <span>${f.bag || q.cls !== 'eco' ? 'багаж 23 кг' : 'лише ручна поклажа'}</span></div>
      <div class="tm"><div><b>${f.dep.time}</b><small>${esc(A.short)}, ${A.code}</small></div><div class="way">${dur(f.dur)}<u>${'<i></i>'.repeat(f.stops)}</u><span class="${f.stops ? '' : 'no'}">${stopsText(f)}${f.stops ? ': ' + f.segs.slice(1).map(s => esc(city(s.from).short)).join(', ') : ''}</span></div><div><b>${f.arr.time}${f.plus ? `<sup>+${f.plus} д</sup>` : ''}</b><small>${esc(B.short)}, ${B.code}</small></div></div>
      <details><summary>Докладніше про рейс</summary>${segsHtml(f)}</details></div>
      <div class="p"><b>${rub(p)}</b><small>${people() > 1 ? `за ${paxText()}: ${rub(t)}` : 'за одного'}</small><small class="${f.left < 4 ? 'hot' : ''}">${f.left < people() ? 'місць на всіх не вистачає' : f.left < 4 ? 'залишилось ' + plural(f.left, 'місце', 'місця', 'місць') : 'місця є'}</small><button type="button" class="cta" data-take="${f.id}" ${f.left < people() ? 'disabled style="opacity:.45;cursor:default"' : ''}>${q.round && !leg ? 'Вибрати туди' : 'Вибрати'}</button></div></li>`;
  }
  $('#flights').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.s) { sort = d.s; list(); $(`[data-s=${sort}]`).focus({ preventScroll: true }); }
    else if (d.day) { if (leg) q.d2 = d.day; else { const n = Math.max(1, D.diff(q.d1, q.d2)); q.d1 = d.day; if (q.d2 <= q.d1) q.d2 = D.addDays(q.d1, n); } picks[leg] = null; form(); results(); $(`[data-day="${d.day}"]`).focus({ preventScroll: true }); }
    else if (d.leg) { leg = +d.leg; if (!leg) picks[1] = null; results(); }
    else if ('reset' in d) { filters(); flt = { stops: [0, 1, 2], part: [0, 1, 2, 3], line: D.LINES.map(l => l.code), max: Infinity }; list(); }
    else if (d.take) {
      picks[leg] = flights.find(f => f.id === d.take);
      if (q.round && !leg) { leg = 1; if (q.d2 < picks[0].arr.date) q.d2 = picks[0].arr.date; form(); toList(true); } else startBooking();
    }
  });
  $('#filters').addEventListener('input', e => {
    const t = e.target; if (t.id === 'max') { flt.max = +t.value; $('#maxL').textContent = 'Ціна до ' + rub(+t.value); }
    else { const v = $$(`[data-g=${t.dataset.g}]:checked`, $('#filters')).map(i => t.dataset.g === 'line' ? i.value : +i.value); flt[t.dataset.g] = v; } list();
  });

  /* ================= бронирование ================= */
  const book = $('#book'), STEPS = ['Пасажири', 'Місця', 'Перевірка', 'Талон']; let bk = null;
  function openDlg(d) { closePop(); d.showModal(); S.slow(true); document.documentElement.style.overflow = 'hidden'; }
  [book, $('#trips')].forEach(d => { d.addEventListener('close', () => { S.slow(false); document.documentElement.style.overflow = ''; }); d.addEventListener('click', e => { if (e.target.closest('.cl')) d.close(); }); });
  function startBooking() {
    const fl = q.round ? picks.slice() : [picks[0]], segs = fl.flatMap(f => f.segs.map(s => ({ ...s, line: f.line.name })));
    bk = { step: 0, fl, segs, cls: q.cls, total: fl.reduce((s, f) => s + party(f), 0), pax: [...Array(q.ad).fill('ad'), ...Array(q.ch).fill('ch')].map(type => ({ type, last: '', first: '', dob: '' })), seats: segs.map(() => ({})), seg: 0, cur: 0 };
    drawBook(); openDlg(book);
  }
  const T0 = { є: 'YE', ї: 'YI', й: 'Y', ю: 'YU', я: 'YA' }, TR = { "'": '', '’': '', 'ʼ': '', а: 'A', б: 'B', в: 'V', г: 'H', ґ: 'G', д: 'D', е: 'E', є: 'IE', ё: 'E', ж: 'ZH', з: 'Z', и: 'Y', і: 'I', ї: 'I', й: 'I', к: 'K', л: 'L', м: 'M', н: 'N', о: 'O', п: 'P', р: 'R', с: 'S', т: 'T', у: 'U', ф: 'F', х: 'KH', ц: 'TS', ч: 'CH', ш: 'SH', щ: 'SHCH', ъ: 'IE', ы: 'Y', ь: '', э: 'E', ю: 'IU', я: 'IA' };
  const latin = s => s.trim().toLowerCase().replace(/зг/g, 'zgh').split('').map((c, i, a) => (!i || /[\s-]/.test(a[i - 1])) && c in T0 ? T0[c] : c in TR ? TR[c] : c.toUpperCase()).join('');
  const segName = s => `${city(s.from).short} → ${city(s.to).short}`;
  function drawBook(keep) {
    const b = bk, sc = keep && book.querySelector('.db') ? book.querySelector('.db').scrollTop : 0;
    const head = `<div class="dh"><h2 id="bTitle">${b.step === 3 ? 'Бронь ' + b.ref : esc(city(b.fl[0].from).short + ' → ' + city(b.fl[0].to).short)}</h2><ol>${STEPS.map((t, i) => `<li class="${i === b.step ? 'on' : i < b.step ? 'was' : ''}" ${i === b.step ? 'aria-current="step"' : ''}>${t}</li>`).join('')}</ol><button type="button" class="cl" aria-label="Закрити">${X}</button></div>`;
    let body = '', foot = ''; const sum = `<div class="sum"><b>${rub(b.total)}</b><small>${plural(b.pax.length, 'пасажир', 'пасажири', 'пасажирів')}, ${D.CLASSES[b.cls].name.toLowerCase()}${b.fl[1] ? ', туди й назад' : ''}</small></div>`;
    if (b.step === 0) {
      body = `<p class="hint">Можна вписати будь-які імена: це демо, дані нікуди не надсилаються. Паспорт і картка не потрібні.</p>` + b.pax.map((p, i) => `<div class="px"><h3>Пасажир ${i + 1}, ${p.type === 'ad' ? 'дорослий' : 'дитина 2–11 років'}</h3><div class="row">${[['last', 'Прізвище', 'text', 'family-name'], ['first', 'Ім’я', 'text', 'given-name'], ['dob', 'Дата народження', 'date', 'bday']].map(([k, t, ty, ac]) => `<div class="in ${p.err && p.err[k] ? 'bad' : ''}"><label for="p${i}${k}">${t}</label><input id="p${i}${k}" data-i="${i}" data-f="${k}" type="${ty}" value="${esc(p[k])}" autocomplete="${i ? 'off' : ac}" maxlength="40" ${ty === 'date' ? `min="1920-01-01" max="${D.today()}"` : ''} aria-describedby="e${i}${k}"><p id="e${i}${k}">${p.err && p.err[k] || ''}</p></div>`).join('')}</div></div>`).join('');
      foot = sum + '<button type="button" class="cta" data-next>Вибрати місця</button>';
    } else if (b.step === 1) {
      const s = b.segs[b.seg], c = D.cabin(s, b.cls), mine = b.seats[b.seg], full = b.seats.every(x => Object.keys(x).length === b.pax.length);
      body = `<div class="tabs" role="group" aria-label="Рейси">${b.segs.map((x, i) => `<button type="button" data-seg="${i}" aria-pressed="${i === b.seg}">${esc(segName(x))}<small>${Object.keys(b.seats[i]).length} з ${b.pax.length} місць</small></button>`).join('')}</div>
      <div class="seats"><div><div class="who">${b.pax.map((p, i) => `<button type="button" class="w" data-cur="${i}" aria-pressed="${i === b.cur}"><span>${esc(p.first)} ${esc(p.last)}</span><b>${mine[i] || '—'}</b></button>`).join('')}<button type="button" class="sec" data-auto>Підібрати всім поруч</button></div><div class="lg"><span style="--b:#a5dcd8">вільно</span><span style="--b:#dbe5e5">зайнято</span><span style="--b:var(--hib)">вибрано</span></div><p class="hint" style="margin-top:10px">Усі місця без доплати.</p></div>
      <div class="plane ${c.wide ? 'wide' : ''}">${c.rows.map(r => { let n = 0; return `<div class="sr">${r.seats.map(g => `<div>${g.map(x => { const w = Object.keys(mine).find(k => mine[k] === x.id); return `<button type="button" class="st ${w == null ? '' : +w === b.cur ? 'me' : 'pal'}" data-seat="${x.id}" ${x.busy ? 'disabled' : ''} aria-label="Місце ${x.id}${x.busy ? ', зайнято' : w != null ? ', вибрано' : ''}">${x.id.slice(-1)}</button>`; }).join('')}</div>`).join(`<i>${r.n}</i>`)}</div>`; }).join('')}</div></div>`;
      foot = sum + `<button type="button" class="sec" data-back>Повернутися</button><button type="button" class="cta" data-next>${full ? 'До перевірки' : 'Далі, місця підберемо'}</button>`;
    } else if (b.step === 2) {
      body = `<div class="rv">${b.fl.map((f, i) => { let o = 0; for (let k = 0; k < i; k++) o += b.fl[k].segs.length; const p = D.fare(f, b.cls), ad = b.pax.filter(x => x.type === 'ad').length, ch = b.pax.length - ad; return `<div class="c"><h3>${i ? 'Назад' : 'Туди'}: ${dFull(f.date)}, ${f.dep.time} – ${f.arr.time}${f.plus ? ` (${dShort(f.arr.date)})` : ''}</h3>${segsHtml(f)}${f.segs.map((s, k) => `<div class="kv"><span>Місця, ${esc(segName(s))}</span><span>${b.pax.map((_, z) => b.seats[o + k][z]).join(', ')}</span></div>`).join('')}<div class="kv"><span>Дорослі: ${ad} × ${rub(p)}</span><span>${rub(ad * p)}</span></div>${ch ? `<div class="kv"><span>Діти: ${ch} × ${rub(D.childFare(p))}</span><span>${rub(ch * D.childFare(p))}</span></div>` : ''}</div>`; }).join('')}
        <div class="c"><h3>Хто летить</h3>${b.pax.map(p => `<div class="kv"><span>${esc(p.last)} ${esc(p.first)}</span><span>${latin(p.last)} ${latin(p.first)}</span></div>`).join('')}<div class="kv tot"><span>Разом</span><span>${rub(b.total)}</span></div></div><p class="note"><b>Платити не треба.</b> Це демонстрація: бронь збережеться в цьому браузері, справжнього квитка не буде.</p></div>`;
      foot = sum + '<button type="button" class="sec" data-back>Повернутися</button><button type="button" class="cta" data-next>Забронювати</button>';
    } else {
      body = `<div class="done"><h3>Летимо!</h3><p>${b.saved === false ? 'Браузер заборонив зберігати дані, тому бронь зникне після закриття сторінки.' : 'Бронь збережено. Знайти або скасувати її можна в «Моїх бронях».'}</p>${passes(b)}</div>`;
      foot = '<div class="sum"></div><button type="button" class="sec" data-trips>Мої броні</button><button type="button" class="cta" data-close>Готово</button>';
    }
    book.innerHTML = head + `<div class="db"><div class="${keep ? '' : 'step'}">${body}</div></div><div class="df">${foot}</div>`; if (sc) book.querySelector('.db').scrollTop = sc; tilt(book);
  }
  function auto() { // места рядом, если есть, иначе первые свободные
    bk.segs.forEach((s, i) => {
      const m = bk.seats[i], need = bk.pax.map((_, k) => k).filter(k => !m[k]); if (!need.length) return; const taken = new Set(Object.values(m)), free = x => !x.busy && !taken.has(x.id), rows = D.cabin(s, bk.cls).rows; let best = null;
      for (const r of rows) { const fr = r.seats.flat().filter(free); const g = r.seats.map(z => z.filter(free)).find(z => z.length >= need.length) || (fr.length >= need.length ? fr : null); if (g) { best = g; if (r.seats.some(z => z.filter(free).length >= need.length)) break; } }
      if (!best) best = rows.flatMap(r => r.seats.flat()).filter(free); need.forEach((k, j) => { if (best[j]) m[k] = best[j].id; });
    });
  }
  function check() {
    let bad = null; const f0 = bk.fl[0].date;
    bk.pax.forEach((p, i) => {
      const e = {}; for (const k of ['last', 'first']) { const v = p[k].trim(); if (!v) e[k] = k === 'last' ? 'Впиши прізвище' : 'Впиши ім’я'; else if (!/^\p{L}[\p{L}\p{M}'’ʼ -]*$/u.test(v)) e[k] = 'Лише літери, пробіл, дефіс і апостроф'; }
      if (!p.dob) e.dob = 'Вибери дату народження'; else { const [y, m, d] = p.dob.split('-').map(Number), [Y, Mo, Da] = f0.split('-').map(Number), age = Y - y - (Mo < m || Mo === m && Da < d ? 1 : 0); if (p.dob > D.today() || y < 1920) e.dob = 'Перевір дату'; else if (p.type === 'ad' && age < 12) e.dob = 'Дорослий квиток — від 12 років'; else if (p.type === 'ch' && (age < 2 || age > 11)) e.dob = 'Дитині має бути 2–11 років'; }
      p.err = Object.keys(e).length ? e : null; if (!bad && p.err) bad = `#p${i}${Object.keys(e)[0]}`;
    }); return bad;
  }
  book.addEventListener('input', e => { const t = e.target; if (t.dataset.f) { const p = bk.pax[t.dataset.i]; p[t.dataset.f] = t.value; if (p.err && p.err[t.dataset.f]) { delete p.err[t.dataset.f]; t.closest('.in').classList.remove('bad'); t.nextElementSibling.textContent = ''; } } });
  book.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.f) { e.preventDefault(); book.querySelector('[data-next]').click(); } });
  book.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if ('next' in d) {
      if (bk.step === 0) { const bad = check(); if (bad) { drawBook(true); book.querySelector(bad).focus(); return; } }
      if (bk.step === 1) auto(); if (bk.step === 2) save(); bk.step++; drawBook(); const f = book.querySelector('.df .cta'); if (f) f.focus({ preventScroll: true });
    } else if ('back' in d) { bk.step--; drawBook(); }
    else if (d.seg) { bk.seg = +d.seg; bk.cur = Math.max(0, bk.pax.findIndex((_, i) => !bk.seats[bk.seg][i])); drawBook(true); }
    else if (d.cur) { bk.cur = +d.cur; drawBook(true); }
    else if ('auto' in d) { auto(); drawBook(true); }
    else if (d.seat) {
      const m = bk.seats[bk.seg], o = Object.keys(m).find(k => m[k] === d.seat);
      if (o != null && +o === bk.cur) delete m[o]; else if (o != null) bk.cur = +o; else { m[bk.cur] = d.seat; const n = bk.pax.findIndex((_, i) => !m[i]); if (n > -1) bk.cur = n; }
      drawBook(true); const s = book.querySelector(`[data-seat="${d.seat}"]`); if (s) s.focus({ preventScroll: true });
    } else if ('close' in d) book.close(); else if ('trips' in d) { book.close(); openTrips(); }
  });
  let trips = store.get('trips', []); if (!Array.isArray(trips)) trips = []; trips = trips.filter(t => t && t.segs && city(t.from) && city(t.to) && t.segs.every(s => city(s.from) && city(s.to)));
  function save() {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let ref = ''; for (let i = 0; i < 6; i++) ref += A[Math.floor(Math.random() * A.length)]; bk.ref = ref;
    trips.unshift({ ref, cls: bk.cls, total: bk.total, pax: bk.pax.map(p => ({ last: p.last.trim(), first: p.first.trim() })), seats: bk.seats, segs: bk.segs, from: bk.fl[0].from, to: bk.fl[0].to, dates: bk.fl.map(f => f.date), off: false }); bk.saved = store.set('trips', trips); badge();
  }
  function badge() { const n = trips.filter(t => !t.off).length; $('#mineN').hidden = !n; $('#mineN').textContent = n; }
  function passes(b, calmly) {
    const bars = s => { const r = D.rng(D.hash(s)); let h = ''; for (let i = 0; i < 46; i++) h += `<i style="flex:${1 + Math.floor(r() * 4)}"></i><i style="background:none;flex:${1 + Math.floor(r() * 3)}"></i>`; return h; };
    return `<div class="slot"></div><div class="prn ${calmly || calm ? '' : 'print'}">${b.segs.flatMap((s, i) => b.pax.map((p, k) => {
      const A = city(s.from), B = city(s.to), a = D.local(s.dep, A.tz), z = D.local(s.arr, B.tz), bo = D.local(s.dep - 24e5, A.tz), nm = latin(p.last) + ' ' + latin(p.first);
      return `<article class="bp" aria-label="Посадковий талон: ${esc(nm)}, ${esc(segName(s))}"><div class="m"><div class="h"><span>${esc(s.line)}, рейс ${s.no}</span><em>${D.CLASSES[b.cls].name}</em></div><div class="rt"><div><b>${A.code}</b><small>${esc(A.short)}</small></div><svg viewBox="0 0 200 60" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path d="M4 50Q100 -14 196 50" stroke-dasharray="2 8"/><path class="pl" d="M-15-3-19-10h5l7 7H3L-4-15h6L13-3h5a3.500 3.500 0 0 1 0 6h-5L2 15h-6L3 3H-7l-7 7h-5l4-7z"/></svg><div><b>${B.code}</b><small>${esc(B.short)}</small></div></div><dl><div><dt>Пасажир</dt><dd>${esc(nm)}</dd></div><div><dt>Дата</dt><dd>${dFull(a.date)}</dd></div><div><dt>Виліт</dt><dd>${a.time}</dd></div><div><dt>Приліт</dt><dd>${z.time}${z.date > a.date ? ' +' + D.diff(a.date, z.date) : ''}</dd></div></dl></div><div class="s"><dl><div><dt>Місце</dt><dd class="xl">${b.seats[i][k]}</dd></div><div><dt>Посадка до</dt><dd class="xl">${bo.time}</dd></div><div><dt>Бронь</dt><dd>${b.ref}</dd></div></dl><div class="bar" aria-hidden="true">${bars(b.ref + i + k)}</div><small>Демо, для посадки не дійсний</small></div><div class="stamp">ДЕМО</div></article>`;
    })).join('')}</div>`;
  }
  function tilt(root) { if (calm || !matchMedia('(pointer:fine)').matches) return; $$('.prn', root).forEach(w => setTimeout(() => { w.classList.remove('print'); w.addEventListener('pointermove', e => { const b = e.target.closest('.bp'); if (!b) return; const r = b.getBoundingClientRect(); b.style.transform = `rotateY(${((e.clientX - r.left) / r.width - .5) * 5}deg) rotateX(${(.5 - (e.clientY - r.top) / r.height) * 5}deg)`; }); w.addEventListener('pointerout', e => { const b = e.target.closest('.bp'); if (b) b.style.transform = ''; }); }, w.classList.contains('print') ? 4200 : 0)); }

  /* ================= мои брони ================= */
  const td = $('#trips'); let ask = null, show = null;
  function openTrips() { ask = show = null; drawTrips(); openDlg(td); }
  function drawTrips() {
    const t = show && trips.find(x => x.ref === show);
    td.innerHTML = `<div class="dh"><h2 id="tTitle">${t ? 'Бронь ' + t.ref : 'Мої броні'}</h2><button type="button" class="cl" aria-label="Закрити">${X}</button></div><div class="db">${t ? passes(t, true) : trips.length ? trips.map((x, i) => `<article class="tr ${x.off ? 'no' : ''}" style="--i:${i}"><span class="tag">${x.off ? 'Скасовано' : 'Заброньовано'}</span><h3>${esc(city(x.from).short)} → ${esc(city(x.to).short)}</h3><p>${x.dates.map(dFull).join(' – ')}. ${x.pax.map(p => esc(p.first + ' ' + p.last)).join(', ')}. ${D.CLASSES[x.cls].name}, ${rub(x.total)}. Бронь ${x.ref}</p><div class="ac">${x.off ? `<button type="button" class="sec" data-del="${x.ref}">Прибрати зі списку</button>` : ask === x.ref ? `<b>Точно скасувати?</b><button type="button" class="sec warn" data-yes="${x.ref}">Так, скасувати</button><button type="button" class="sec" data-no="${x.ref}">Залишити</button>` : `<button type="button" class="sec" data-show="${x.ref}">Посадковий талон</button><button type="button" class="sec" data-ask="${x.ref}">Скасувати бронь</button>`}</div></article>`).join('') : '<div class="none"><b>Броней поки немає</b>Вибери рейс, і талон з’явиться тут.<br><button type="button" class="cta" data-find>До розкладу</button></div>'}</div>${t ? '<div class="df"><div class="sum"></div><button type="button" class="sec" data-list>До всіх броней</button></div>' : ''}`; tilt(td);
  }
  td.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, ref = d.yes || d.del;
    if (d.ask) ask = d.ask; else if (d.no) ask = null; else if (d.show) show = d.show; else if ('list' in d) show = null; else if ('find' in d) { td.close(); toList(); return; }
    else if (d.yes) { trips.find(t => t.ref === ref).off = true; ask = null; } else if (d.del) trips = trips.filter(t => t.ref !== ref); else return;
    if (ref) { store.set('trips', trips); badge(); } drawTrips(); const f = td.querySelector(d.ask ? `[data-yes="${d.ask}"]` : '.db button, .df button'); if (f) f.focus({ preventScroll: true });
  });
  $('#mine').addEventListener('click', openTrips);

  /* ================= звук: плюх собирается из синуса и шума ================= */
  let ac = null, noise = null, touched = false, sound = store.get('sound', true) !== false;
  function plop(v, pan) {
    if (!sound || !touched && navigator.userActivation && !navigator.userActivation.hasBeenActive) return; try { // до первого действия человека браузер звук не пускает
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume().catch(() => { });
      if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * .7, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      const t = ac.currentTime + .005, out = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; out.gain.value = .22 * v; if (p) { p.pan.value = pan || 0; out.connect(p); p.connect(ac.destination); } else out.connect(ac.destination);
      const tone = (at, f0, f1, len, g) => { const o = ac.createOscillator(), a = ac.createGain(); o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(f1, t + at + len); a.gain.setValueAtTime(0, t + at); a.gain.linearRampToValueAtTime(g, t + at + .008); a.gain.exponentialRampToValueAtTime(.001, t + at + len); o.connect(a); a.connect(out); o.start(t + at); o.stop(t + at + len + .02); };
      const k = .85 + Math.random() * .3; tone(0, 210 * k, 70 * k, .16, 1); tone(.06, 260 * k, 760 * k, .13, .75); tone(.17, 420 * k, 1050 * k, .08, .35); tone(.27, 520 * k, 1240 * k, .06, .2);
      const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noise; f.type = 'bandpass'; f.Q.value = .6; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(700, t + .5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.55, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .6); n.connect(f); f.connect(g); g.connect(out); n.start(t);
    } catch (e) { }
  }
  const snd = $('#snd'); snd.setAttribute('aria-pressed', sound); snd.addEventListener('click', () => { sound = !sound; snd.setAttribute('aria-pressed', sound); store.set('sound', sound); if (sound) plop(.6); });

  /* ================= вода под пальцем ================= */
  let flat = null; // запасной вариант без WebGL: картинка и круги поверх неё
  function flatWater() {
    document.body.classList.remove('live'); if (flat) return; const c = $('#flat'), g = c.getContext('2d'), rs = [], ds = []; c.hidden = false; let run = false;
    const fr = () => {
      const k = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (c.width !== w * k | 0) { c.width = w * k; c.height = h * k; } g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); const n = performance.now();
      for (const r of rs) for (let i = 0; i < 4; i++) { const a = (n - r.t) / 1000 - i * .17; if (a < 0 || a > 1.8) continue; g.strokeStyle = `rgba(255,255,255,${.75 * (1 - a / 1.8)})`; g.lineWidth = 3 * (1 - a / 2); g.beginPath(); g.ellipse(r.x, r.y, 8 + a * 130, 3 + a * 46, 0, 0, 7); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.9)'; for (const d of ds) { d.vy += .32; d.x += d.vx; d.y += d.vy; if (d.y < d.Y) { g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill(); } }
      while (rs.length && n - rs[0].t > 2600) rs.shift(); while (ds.length && ds[0].y > ds[0].Y + 40) ds.shift(); if (rs.length) requestAnimationFrame(fr); else { run = false; g.clearRect(0, 0, w, h); }
    };
    flat = (x, y) => { if (y < innerHeight * .46) return false; rs.push({ x, y, t: performance.now() }); if (!calm) for (let i = 0; i < 34; i++) ds.push({ x, y, Y: y + 4, vx: (Math.random() - .5) * 7, vy: -3 - Math.random() * 7, r: 1 + Math.random() * 3.2 }); if (!run) { run = true; requestAnimationFrame(fr); } plop(1, x / innerWidth * 1.4 - .7); return true; };
  }
  const free = e => !e.target.closest('[data-ui],#intro,dialog') && !document.querySelector('dialog[open]');
  function hit(e) { if (!document.body.classList.contains('ready') || !free(e)) return; if ((flat || S.splash)(e.clientX, e.clientY)) { $('#tip').classList.add('done'); } }
  // На телефоне ждём именно тап, а не начало прокрутки. На click полагаться нельзя: Safari на iPhone шлёт его с pointerType "mouse" или не шлёт вовсе
  let tap = null;
  document.addEventListener('pointerdown', e => {
    if (!e.isPrimary) { tap = null; return; } // второй палец: это масштаб
    tap = null; if (opener && !e.target.closest('#pop,[data-pop]')) { closePop(); return; }
    if (e.pointerType !== 'mouse') tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp }; else if (e.button === 0) hit(e);
  });
  document.addEventListener('pointerup', e => { const p = tap; if (!p || e.pointerId !== p.id) return; tap = null; if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 14 && e.timeStamp - p.t < 700) { touched = true; hit(e); } });
  document.addEventListener('pointercancel', () => { tap = null; });
  document.addEventListener('touchend', () => { if (ac && ac.state !== 'running') ac.resume().catch(() => { }); }, { passive: true }); // iPhone включает звук только отсюда
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; S.pointer(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); if (free(e) && !flat) S.trail(e.clientX, e.clientY); }, { passive: true });
  addEventListener('keydown', e => { if (e.key === 'Escape' && opener) { e.preventDefault(); closePop(true); } });
  const onScroll = () => { S.scroll(Math.min(1, scrollY / (innerHeight * .9))); $('.top').classList.toggle('on', scrollY > innerHeight * .55); if (opener && innerWidth > 700) place(); }; addEventListener('scroll', onScroll, { passive: true });

  /* ================= заставка ================= */
  const body = document.body, ui = [$('.top'), $('main'), $('footer')], lock = v => ui.forEach(n => n.inert = v);
  let i = 0; $$('h1 span').forEach(s => s.innerHTML = [...s.textContent].map(c => `<i style="--i:${i++}">${c}</i>`).join(''));
  function ready() { if (body.classList.contains('ready')) return; body.className = (flat ? '' : 'live ') + 'ready'; lock(false); document.documentElement.style.overflow = ''; }
  function play() {
    if (calm || flat || !S.alive) return ready();
    scrollTo({ top: 0, behavior: 'instant' }); S.scroll(0); body.className = 'live fly'; lock(true); document.documentElement.style.overflow = 'hidden'; S.playIntro(); $('#skip').focus({ preventScroll: true });
  }
  const skip = () => { if (S.playing) S.skipIntro(); };
  $('#intro').addEventListener('click', skip); addEventListener('wheel', skip, { passive: true }); addEventListener('touchmove', skip, { passive: true }); addEventListener('keydown', e => { if (S.playing && ['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); skip(); } });
  $('#again').addEventListener('click', play);
  const altN = $('#altN'); let altT = 0;
  const hooks = {
    intro(k, y) { const n = performance.now(); if (n - altT < 45) return; altT = n; altN.textContent = (Math.round(Math.pow(Math.max(0, Math.min(1, (y - 4.2) / 386)), 1.15) * 1040) * 10).toLocaleString('uk-UA'); },
    introEnd() { ready(); S.welcome(innerWidth * (innerWidth < 700 ? .42 : .46), innerHeight * (innerWidth < 700 ? .52 : .58)); },
    plop, lost() { flatWater(); ready(); }
  };
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; scrollTo(0, 0);
  lock(true); S.calm(calm); form(); results(); badge(); if (innerWidth <= 900) $('#filters').open = false;
  S.start($('#sea'), hooks).then(ok => { if (!ok) flatWater(); play(); });
})();
