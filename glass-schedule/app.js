/* ============ Glass · расписание — приложение ============ */
'use strict';

/* ---------- константы ---------- */
const DAYS_KEY  = ['mon','tue','wed','thu','fri','sat','sun'];
const DAYS_SH   = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const DAYS_FULL = ['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'];
const WD0       = ['вс','пн','вт','ср','чт','пт','сб'];
const MONTHS    = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const LS_KEY    = 'glass-schedule-v1';

const KIND_LABEL = { lesson: 'Урок', break: 'Перемена', lunch: 'Обед' };

const STYLE_NAMES = {
  frost: 'Классика', milky: 'Молочное', dark: 'Тёмное',
  neon: 'Неон', aurora: 'Аврора', clear: 'Ясное',
};

const WALLPAPERS = {
  aurora:   { name: 'Аврора',   c: ['#04121a','#0a1f2d','#00e5a0','#2563ff','#7c3aed'] },
  sunset:   { name: 'Закат',    c: ['#1c0a1e','#2b0f14','#ff9f1c','#ff4d6d','#ff2e97'] },
  ocean:    { name: 'Океан',    c: ['#02101f','#04263d','#00d4ff','#0066ff','#00ffa3'] },
  lavender: { name: 'Лаванда',  c: ['#120b26','#1d1038','#a78bfa','#ec4899','#60a5fa'] },
  forest:   { name: 'Лес',      c: ['#05130c','#0a2416','#22c55e','#14b8a6','#a3e635'] },
  mono:     { name: 'Графит',   c: ['#0a0c10','#151a22','#64748b','#334155','#94a3b8'] },
  candy:    { name: 'Конфеты',  c: ['#1a0b2e','#0f1630','#f472b6','#38bdf8','#fbbf24'] },
  void:     { name: 'Пустота',  c: ['#050508','#0b0714','#7c3aed','#312e81','#4c1d95'] },
};

const ICONS = {
  status:  '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  today:   '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/><circle cx="12" cy="15.5" r="1.6" fill="currentColor" stroke="none"/>',
  tomorrow:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/><path d="M9.5 15.5h5m-2-2 2 2-2 2"/>',
  bells:   '<path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 19a2 2 0 0 0 4 0"/>',
  timer:   '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 10v3.5l2.5 1.5M9.5 2.5h5"/>',
  week:    '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9.5h18M9 9.5v11.5M15 9.5v11.5"/>',
};

const TYPES = {
  status:   { title: 'Сейчас',   desc: 'Текущий урок или перемена' },
  today:    { title: 'Сегодня',  desc: 'Уроки на сегодня' },
  tomorrow: { title: 'Завтра',   desc: 'Уроки на завтра' },
  bells:    { title: 'Звонки',   desc: 'Расписание звонков' },
  timer:    { title: 'До звонка',desc: 'Отсчёт до звонка' },
  week:     { title: 'Неделя',   desc: 'Вся неделя целиком' },
};

const svgIco = (path, size = 22) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

/* ---------- данные по умолчанию ---------- */
function defaultLessons() {
  return [
    { subject: 'Русский язык',  start: '08:30', end: '09:15', room: '201',    teacher: '' },
    { subject: 'Математика',    start: '09:25', end: '10:10', room: '304',    teacher: '' },
    { subject: 'Физика',        start: '10:25', end: '11:10', room: '215',    teacher: '' },
    { subject: 'Информатика',   start: '11:20', end: '12:05', room: '112',    teacher: '' },
    { subject: 'История',       start: '12:35', end: '13:20', room: '108',    teacher: '' },
    { subject: 'Физкультура',   start: '13:30', end: '14:15', room: 'Спортзал', teacher: '' },
  ];
}
function defaultBells() {
  return [
    { label: '1 урок',   start: '08:30', end: '09:15', kind: 'lesson' },
    { label: 'Перемена', start: '09:15', end: '09:25', kind: 'break'  },
    { label: '2 урок',   start: '09:25', end: '10:10', kind: 'lesson' },
    { label: 'Перемена', start: '10:10', end: '10:25', kind: 'break'  },
    { label: '3 урок',   start: '10:25', end: '11:10', kind: 'lesson' },
    { label: 'Перемена', start: '11:10', end: '11:20', kind: 'break'  },
    { label: '4 урок',   start: '11:20', end: '12:05', kind: 'lesson' },
    { label: 'Обед',     start: '12:05', end: '12:35', kind: 'lunch'  },
    { label: '5 урок',   start: '12:35', end: '13:20', kind: 'lesson' },
    { label: 'Перемена', start: '13:20', end: '13:30', kind: 'break'  },
    { label: '6 урок',   start: '13:30', end: '14:15', kind: 'lesson' },
  ];
}
function DEFAULT() {
  const schedule = {};
  DAYS_KEY.forEach((k, i) => { schedule[k] = i < 5 ? defaultLessons() : []; });
  return {
    wallpaper: 'aurora',
    defaultStyle: 'frost',
    defaultSize: 'm',
    widgets: [
      { id: 'w1', type: 'status', style: 'frost', size: 'm' },
      { id: 'w2', type: 'today',  style: 'aurora', size: 'm' },
      { id: 'w3', type: 'bells',  style: 'dark',  size: 'm' },
    ],
    schedule,
    bells: defaultBells(),
  };
}

/* ---------- состояние ---------- */
let S = load();
function load() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return DEFAULT();
    const p = JSON.parse(raw);
    const d = DEFAULT();
    const schedule = {};
    DAYS_KEY.forEach(k => { schedule[k] = Array.isArray(p.schedule?.[k]) ? p.schedule[k] : []; });
    return {
      wallpaper: WALLPAPERS[p.wallpaper] ? p.wallpaper : d.wallpaper,
      defaultStyle: STYLE_NAMES[p.defaultStyle] ? p.defaultStyle : d.defaultStyle,
      defaultSize: ['s','m','l'].includes(p.defaultSize) ? p.defaultSize : d.defaultSize,
      widgets: Array.isArray(p.widgets) ? p.widgets.filter(w => w && TYPES[w.type]) : d.widgets,
      schedule,
      bells: Array.isArray(p.bells) ? p.bells : d.bells,
    };
  } catch { return DEFAULT(); }
}
function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch {} }

/* ---------- утилиты времени ---------- */
const pad = n => String(n).padStart(2, '0');
const toMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const fmtMin = m => `${pad(Math.floor(m / 60))}:${pad(Math.round(m % 60))}`;
const todayIdx = () => (new Date().getDay() + 6) % 7;
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };

function segmentsFor(di) {
  const src = S.bells.length
    ? S.bells.map(b => ({ label: b.label, start: b.start, end: b.end, kind: b.kind || 'lesson' }))
    : (S.schedule[DAYS_KEY[di]] || []).map(l => ({ label: l.subject, start: l.start, end: l.end, kind: 'lesson' }));
  return src.slice().sort((a, b) => toMin(a.start) - toMin(b.start));
}

function dayState(di) {
  const lessons = S.schedule[DAYS_KEY[di]] || [];
  const segs = segmentsFor(di);
  const now = nowMin();
  const cur = segs.find(s => now >= toMin(s.start) && now < toMin(s.end)) || null;
  const next = segs.find(s => toMin(s.start) > now) || null;
  const first = segs[0] || null;
  const last = segs[segs.length - 1] || null;
  const lessonIdx = cur ? lessons.findIndex(l => now >= toMin(l.start) && now < toMin(l.end)) : -1;
  return { lessons, segs, now, cur, next, first, last, lessonIdx };
}

/* ---------- DOM ---------- */
const $ = s => document.querySelector(s);
const phone = $('#phone');
const widgetsEl = $('#widgets');
const tNow = $('#t-now');
const tDate = $('#t-date');

/* ---------- часы ---------- */
function updateClock() {
  const d = new Date();
  tNow.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  tDate.textContent = `${WD0[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/* ---------- рендер виджетов ---------- */
const SCROLL_TYPES = new Set(['week']);
let openPop = null;

function renderWidgets() {
  widgetsEl.innerHTML = '';
  if (!S.widgets.length) {
    widgetsEl.innerHTML = `<div class="hint"><span class="big">✨</span><b>Пока пусто</b><span>Нажмите <b style="display:inline">+</b>, чтобы добавить виджет с расписанием уроков, звонков и не только</span></div>`;
    return;
  }
  S.widgets.forEach(w => widgetsEl.appendChild(buildWidget(w)));
}

function buildWidget(w) {
  const el = document.createElement('section');
  el.className = `widget style-${w.style} size-${w.size}`;
  el.dataset.id = w.id;
  el.dataset.type = w.type;
  el.innerHTML = `
    <header class="w-head">
      <span class="grip" title="Перетащить">${svgIco('<circle cx="9" cy="6" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.4" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.4" fill="currentColor" stroke="none"/>', 16)}</span>
      <span class="w-title">${TYPES[w.type].title}</span>
      <button class="w-menu-btn" title="Стиль и размер">⋯</button>
    </header>
    <div class="w-body${SCROLL_TYPES.has(w.type) ? ' scrolls' : ''}"></div>
    <div class="w-pop" hidden>
      <div class="pop-label">Стиль стекла</div>
      <div class="swatch-row">${Object.keys(STYLE_NAMES).map(s =>
        `<button class="swatch sw-${s} ${s === w.style ? 'on' : ''}" data-style="${s}" title="${STYLE_NAMES[s]}"></button>`).join('')}</div>
      <div class="pop-label">Размер</div>
      <div class="seg-row">${['s','m','l'].map(sz =>
        `<button class="seg ${sz === w.size ? 'on' : ''}" data-size="${sz}">${sz === 's' ? 'S · мал.' : sz === 'm' ? 'M · ср.' : 'L · бол.'}</button>`).join('')}</div>
      <button class="pop-del">Удалить виджет</button>
    </div>`;
  refreshBody(el, w);
  return el;
}

function refreshBody(el, w) {
  const body = el.querySelector('.w-body');
  const html = renderBody(w);
  if (el.__lastHtml === html) return;
  const sc = body.scrollTop;
  body.innerHTML = html;
  body.scrollTop = sc;
  el.__lastHtml = html;
}

function updateWidgetNode(w) {
  const old = widgetsEl.querySelector(`.widget[data-id="${w.id}"]`);
  if (!old) return;
  const fresh = buildWidget(w);
  old.replaceWith(fresh);
  return fresh;
}

/* ---------- содержимое виджетов ---------- */
function renderBody(w) {
  switch (w.type) {
    case 'status':   return rStatus();
    case 'today':    return rLessons(todayIdx(), 'Сегодня');
    case 'tomorrow': return rLessons((todayIdx() + 1) % 7, 'Завтра');
    case 'bells':    return rBells();
    case 'timer':    return rTimer();
    case 'week':     return rWeek();
  }
  return '';
}

function rStatus() {
  const di = todayIdx();
  const st = dayState(di);
  if (!st.lessons.length)
    return `<div class="empty"><span class="big">🎉</span>${di >= 5 ? 'Выходной' : 'Сегодня уроков нет'}</div>`;

  let badge, title, sub, prog = 0;
  if (st.cur) {
    const c = st.cur;
    const remain = Math.max(0, toMin(c.end) - st.now);
    prog = Math.min(100, Math.max(0, ((st.now - toMin(c.start)) / (toMin(c.end) - toMin(c.start))) * 100));
    if (c.kind === 'lesson') {
      const l = st.lessonIdx >= 0 ? st.lessons[st.lessonIdx] : null;
      badge = `<span class="dot"></span>Идёт ${st.lessonIdx >= 0 ? st.lessonIdx + 1 : ''} урок`;
      title = l ? l.subject : c.label;
      const parts = [];
      parts.push(`до ${c.end}`);
      if (l?.room) parts.push(`каб. ${l.room}`);
      if (l?.teacher) parts.push(l.teacher);
      sub = parts.join(' · ');
      badge = `<span class="dot"></span>Идёт урок · осталось ${fmtLeft(remain * 60)}`;
    } else {
      badge = `<span class="dot"></span>${c.kind === 'lunch' ? 'Обеденный перерыв' : 'Перемена'}`;
      title = c.kind === 'lunch' ? 'Обед' : 'Перемена';
      sub = `${c.label} · до звонка ${c.end}`;
      badge = `<span class="dot"></span>Перемена · осталось ${fmtLeft(remain * 60)}`;
    }
  } else if (st.first && st.now < toMin(st.first.start)) {
    badge = 'До начала';
    title = 'Уроки ещё не начались';
    sub = `первый звонок в ${st.first.start}`;
  } else {
    badge = 'Готово';
    title = 'Уроки закончились';
    sub = st.last ? `последний звонок в ${st.last.end}` : '';
    prog = 100;
  }
  return `
    <div class="now-wrap">
      <span class="now-badge">${badge}</span>
      <div class="now-title">${esc(title)}</div>
      <div class="now-sub">${esc(sub)}</div>
      <div class="bar"><i style="width:${prog.toFixed(1)}%"></i></div>
    </div>`;
}

function rLessons(di, label) {
  const lessons = S.schedule[DAYS_KEY[di]] || [];
  const isToday = di === todayIdx();
  const now = nowMin();
  if (!lessons.length) {
    return `<div class="empty"><span class="big">${di >= 5 ? '🌤️' : '📅'}</span>${label}: уроков нет<br>Свободный день</div>`;
  }
  const rows = lessons.map((l, i) => {
    const s = toMin(l.start), e = toMin(l.end);
    const cls = now >= e ? 'past' : (now >= s && now < e ? 'now' : '');
    const sub = [l.room ? `каб. ${l.room}` : '', l.teacher || ''].filter(Boolean).join(' · ');
    return `<div class="row ${cls}">
      <div class="r-time">${l.start}<small>${l.end}</small></div>
      <div class="r-main"><b>${esc(l.subject)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>
      <div class="r-num">${i + 1}</div>
    </div>`;
  }).join('');
  return `
    <div class="day-title ${isToday ? 'today' : ''}"><span>${DAYS_FULL[di]}</span><span>${isToday ? 'сегодня' : ''}</span></div>
    <div class="rows">${rows}</div>`;
}

function rBells() {
  if (!S.bells.length) return `<div class="empty"><span class="big">🔔</span>Звонки не настроены</div>`;
  const now = nowMin();
  let n = 0;
  const rows = S.bells.slice().sort((a, b) => toMin(a.start) - toMin(b.start)).map(b => {
    const s = toMin(b.start), e = toMin(b.end);
    const isLesson = (b.kind || 'lesson') === 'lesson';
    if (isLesson) n++;
    const cls = [now >= e ? 'past' : '', now >= s && now < e ? 'now' : '', isLesson ? '' : 'brk'].filter(Boolean).join(' ');
    return `<div class="row ${cls}">
      <div class="r-time">${b.start}<small>${b.end}</small></div>
      <div class="r-main"><b>${esc(b.label)}</b></div>
      ${isLesson ? `<div class="r-num">${n}</div>` : `<div class="r-num brk">—</div>`}
      ${now >= s && now < e ? '<span class="r-tag">сейчас</span>' : ''}
    </div>`;
  }).join('');
  return `<div class="rows">${rows}</div>`;
}

function rTimer() {
  const di = todayIdx();
  const st = dayState(di);
  if (!st.segs.length || !st.lessons.length)
    return `<div class="empty"><span class="big">⏳</span>${di >= 5 ? 'Выходной — звонков нет' : 'Сегодня звонков нет'}</div>`;

  let head, sub, remain, prog = 0;
  if (st.cur) {
    const c = st.cur;
    remain = toMin(c.end) - st.now;
    prog = ((st.now - toMin(c.start)) / (toMin(c.end) - toMin(c.start))) * 100;
    head = c.kind === 'lesson' ? 'До конца урока' : (c.kind === 'lunch' ? 'До конца обеда' : 'До звонка');
    sub = c.kind === 'lesson' ? `${st.lessonIdx >= 0 ? st.lessonIdx + 1 : ''} урок · ${c.label}` : c.label;
  } else if (st.next) {
    remain = toMin(st.next.start) - st.now;
    head = st.now < toMin(st.segs[0].start) ? 'До первого урока' : 'До начала урока';
    sub = `${st.next.label} · в ${st.next.start}`;
    prog = 100;
  } else {
    return `<div class="empty"><span class="big">🌙</span>Уроки закончились</div>`;
  }
  const total = st.cur ? toMin(st.cur.end) - toMin(st.cur.start) : 1;
  return `
    <div class="now-wrap">
      <div class="now-sub" style="text-align:center">${head}</div>
      <div class="now-time" style="text-align:center">${fmtLeft(remain * 60)}</div>
      <div class="now-sub" style="text-align:center">${esc(sub)}</div>
      <div class="bar"><i style="width:${Math.min(100, Math.max(0, prog / total * total)).toFixed(1)}%"></i></div>
    </div>`;
}

function rWeek() {
  const di = todayIdx();
  let out = '';
  for (let i = 0; i < 6; i++) {
    const lessons = S.schedule[DAYS_KEY[i]] || [];
    out += `<div class="day-title ${i === di ? 'today' : ''}"><span>${DAYS_FULL[i]}</span><span>${i === di ? 'сегодня' : lessons.length ? lessons.length + ' ур.' : '—'}</span></div>`;
    if (!lessons.length) {
      out += `<div class="row"><div class="r-main"><b style="opacity:.6">Свободный день</b></div></div>`;
      continue;
    }
    out += lessons.map(l => `
      <div class="row ${i === di && nowMin() >= toMin(l.end) ? 'past' : ''} ${i === di && nowMin() >= toMin(l.start) && nowMin() < toMin(l.end) ? 'now' : ''}">
        <div class="r-time">${l.start}</div>
        <div class="r-main"><b>${esc(l.subject)}</b>${l.room ? `<span>каб. ${esc(l.room)}</span>` : ''}</div>
      </div>`).join('');
  }
  return out;
}

function fmtLeft(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
function esc(t) {
  return String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/* ---------- тик ---------- */
function tick() {
  updateClock();
  if (drag) return;
  for (const el of widgetsEl.children) {
    if (!el.dataset?.id) continue;
    const w = S.widgets.find(x => x.id === el.dataset.id);
    if (w) refreshBody(el, w);
  }
}
setInterval(tick, 1000);
updateClock();

/* ---------- меню виджета ---------- */
function closePop() {
  if (openPop) {
    openPop.hidden = true;
    openPop.closest('.widget')?.classList.remove('menu-open');
    openPop = null;
  }
}
document.addEventListener('pointerdown', e => {
  if (!openPop) return;
  if (openPop.contains(e.target) || e.target.closest?.('.w-menu-btn')) return;
  closePop();
}, true);

widgetsEl.addEventListener('click', e => {
  if (e.target.closest('.hint')) { openSheet('sheet-add'); return; }

  const menuBtn = e.target.closest('.w-menu-btn');
  if (menuBtn) {
    const pop = menuBtn.closest('.widget').querySelector('.w-pop');
    const wasOpen = openPop === pop;
    closePop();
    if (!wasOpen) {
      pop.hidden = false;
      pop.closest('.widget').classList.add('menu-open');
      openPop = pop;
    }
    return;
  }
  if (!openPop) return;
  const wEl = openPop.closest('.widget');
  const w = S.widgets.find(x => x.id === wEl.dataset.id);
  if (!w) return;

  const sw = e.target.closest('.swatch');
  if (sw) {
    w.style = sw.dataset.style;
    save(); closePop(); updateWidgetNode(w);
    toast(`Стиль: ${STYLE_NAMES[w.style]}`);
    return;
  }
  const seg = e.target.closest('.seg');
  if (seg) {
    w.size = seg.dataset.size;
    save(); closePop(); updateWidgetNode(w);
    return;
  }
  if (e.target.closest('.pop-del')) {
    S.widgets = S.widgets.filter(x => x.id !== w.id);
    save(); closePop(); renderWidgets();
    toast('Виджет удалён');
  }
});

/* ---------- перетаскивание ---------- */
let drag = null;

widgetsEl.addEventListener('pointerdown', e => {
  const grip = e.target.closest('.grip');
  if (!grip) return;
  const wEl = grip.closest('.widget');
  if (!wEl) return;
  e.preventDefault();
  closePop();
  const r = wEl.getBoundingClientRect();
  drag = { el: wEl, offY: e.clientY - r.top };
  Object.assign(wEl.style, {
    position: 'fixed', left: r.left + 'px', width: r.width + 'px',
    top: r.top + 'px', margin: '0', pointerEvents: 'none',
  });
  wEl.classList.add('dragging');
  document.body.style.userSelect = 'none';
  grip.setPointerCapture?.(e.pointerId);
  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragEnd, { once: true });
  window.addEventListener('pointercancel', onDragEnd, { once: true });
});

function onDragMove(e) {
  if (!drag) return;
  e.preventDefault();
  drag.el.style.top = (e.clientY - drag.offY) + 'px';

  const others = [...widgetsEl.querySelectorAll('.widget:not(.dragging)')];
  const mid = e.clientY;
  if (!others.length) return;
  const firstR = others[0].getBoundingClientRect();
  const lastR = others[others.length - 1].getBoundingClientRect();
  if (mid < firstR.top + firstR.height / 2) { others[0].before(drag.el); return; }
  if (mid > lastR.top + lastR.height / 2) { others[others.length - 1].after(drag.el); return; }
  for (const el of others) {
    const r = el.getBoundingClientRect();
    if (mid >= r.top && mid <= r.bottom) {
      if (mid > r.top + r.height / 2) el.after(drag.el);
      else el.before(drag.el);
      break;
    }
  }
}

function onDragEnd() {
  if (!drag) return;
  const el = drag.el;
  el.classList.remove('dragging');
  el.removeAttribute('style');
  drag = null;
  document.body.style.userSelect = '';
  window.removeEventListener('pointermove', onDragMove);
  const order = [...widgetsEl.querySelectorAll('.widget')].map(n => n.dataset.id);
  S.widgets.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  save();
}

/* ---------- шторки ---------- */
function openSheet(id) {
  document.querySelectorAll('.sheet').forEach(s => { s.hidden = s.id !== id; });
  if (id === 'sheet-settings') renderActiveTab();
  if (id === 'sheet-add') renderTypeGrid();
}
function closeSheets() {
  document.querySelectorAll('.sheet').forEach(s => { s.hidden = true; });
}
document.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) closeSheets();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeSheets(); closePop(); }
});

$('#fab').addEventListener('click', () => openSheet('sheet-add'));
$('#btn-settings').addEventListener('click', () => openSheet('sheet-settings'));

/* ---------- добавление виджета ---------- */
function renderTypeGrid() {
  $('#type-grid').innerHTML = Object.entries(TYPES).map(([key, t]) => `
    <button class="type-card" data-type="${key}">
      <span class="t-ico">${svgIco(ICONS[key], 22)}</span>
      <b>${t.title}</b><span>${t.desc}</span>
    </button>`).join('');
}
$('#type-grid').addEventListener('click', e => {
  const card = e.target.closest('.type-card');
  if (!card) return;
  const w = {
    id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type: card.dataset.type,
    style: S.defaultStyle,
    size: S.defaultSize,
  };
  S.widgets.push(w);
  save();
  closeSheets();
  renderWidgets();
  widgetsEl.scrollTo({ top: widgetsEl.scrollHeight, behavior: 'smooth' });
  toast(`Виджет «${TYPES[w.type].title}» добавлен`);
});

/* ---------- настройки ---------- */
const ed = { day: todayIdx(), lesson: null, bell: null };
let activeTab = 'lessons';

$('#tabs').addEventListener('click', e => {
  const tab = e.target.closest('.tab');
  if (!tab) return;
  activeTab = tab.dataset.tab;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
  document.querySelectorAll('.tab-body').forEach(b => { b.hidden = b.id !== 'tab-' + activeTab; });
  renderActiveTab();
});
function renderActiveTab() {
  ({ lessons: renderLessonsTab, bells: renderBellsTab, look: renderLookTab, data: renderDataTab })[activeTab]();
}

/* -- вкладка «Уроки» -- */
function renderLessonsTab() {
  const box = $('#tab-lessons');
  const lessons = S.schedule[DAYS_KEY[ed.day]] || [];
  let html = `<div class="chips">${DAYS_SH.map((d, i) =>
    `<button class="chip ${i === ed.day ? 'on' : ''}" data-day="${i}">${d}</button>`).join('')}</div>`;

  if (ed.lesson) {
    const l = ed.lesson.data;
    html += `
      <div class="form" id="lesson-form">
        <div class="form-grid">
          <div class="field full"><label>Предмет</label><input id="lf-subject" type="text" value="${esc(l.subject)}" placeholder="Математика" autocomplete="off"></div>
          <div class="field"><label>Начало</label><input id="lf-start" type="time" value="${l.start}"></div>
          <div class="field"><label>Конец</label><input id="lf-end" type="time" value="${l.end}"></div>
          <div class="field"><label>Кабинет</label><input id="lf-room" type="text" value="${esc(l.room || '')}" placeholder="304" autocomplete="off"></div>
          <div class="field"><label>Учитель</label><input id="lf-teacher" type="text" value="${esc(l.teacher || '')}" placeholder="Иванова И.И." autocomplete="off"></div>
        </div>
        <div class="btn-row">
          <button class="btn" id="lf-cancel">Отмена</button>
          <button class="btn primary" id="lf-save">Сохранить</button>
        </div>
      </div>`;
  }

  html += lessons.length ? lessons.map((l, i) => `
    <div class="ed-row">
      <div class="r-time">${l.start}<small>${l.end}</small></div>
      <div class="r-main"><b>${esc(l.subject)}</b><span>${[l.room ? 'каб. ' + esc(l.room) : '', esc(l.teacher || '')].filter(Boolean).join(' · ') || '&nbsp;'}</span></div>
      <button class="ed-act" data-edit="${i}" title="Изменить">✏️</button>
      <button class="ed-act del" data-del="${i}" title="Удалить">🗑</button>
    </div>`).join('')
    : `<div class="card-note">На этот день уроков нет. Добавьте первый — или скопируйте расписание с другого дня.</div>`;

  html += `<div class="btn-row">
      <button class="btn primary" id="lf-add">+ Добавить урок</button>
      <button class="btn" id="lf-copy">Копировать на будни</button>
    </div>`;
  box.innerHTML = html;

  box.querySelectorAll('.chip').forEach(c => c.onclick = () => { ed.day = +c.dataset.day; ed.lesson = null; renderLessonsTab(); });
  box.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
    const i = +b.dataset.edit;
    ed.lesson = { idx: i, data: { ...lessons[i] } };
    renderLessonsTab();
  });
  box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    lessons.splice(+b.dataset.del, 1);
    save(); renderLessonsTab(); renderWidgets();
    toast('Урок удалён');
  });
  const add = $('#lf-add');
  if (add) add.onclick = () => {
    const last = lessons[lessons.length - 1];
    ed.lesson = { idx: null, data: { subject: '', start: last ? last.end : '08:30', end: last ? fmtMin(toMin(last.end) + 45) : '09:15', room: '', teacher: '' } };
    renderLessonsTab();
    $('#lf-subject')?.focus();
  };
  const copy = $('#lf-copy');
  if (copy) copy.onclick = () => {
    for (let i = 0; i < 5; i++) S.schedule[DAYS_KEY[i]] = lessons.map(l => ({ ...l }));
    save(); toast('Скопировано на Пн–Пт');
  };
  const cancel = $('#lf-cancel');
  if (cancel) cancel.onclick = () => { ed.lesson = null; renderLessonsTab(); };
  const saveBtn = $('#lf-save');
  if (saveBtn) saveBtn.onclick = () => {
    const data = {
      subject: $('#lf-subject').value.trim(),
      start: $('#lf-start').value,
      end: $('#lf-end').value,
      room: $('#lf-room').value.trim(),
      teacher: $('#lf-teacher').value.trim(),
    };
    if (!data.subject) return toast('Укажите предмет');
    if (!data.start || !data.end || toMin(data.end) <= toMin(data.start)) return toast('Конец должен быть позже начала');
    if (ed.lesson.idx === null) lessons.push(data);
    else lessons[ed.lesson.idx] = data;
    lessons.sort((a, b) => toMin(a.start) - toMin(b.start));
    ed.lesson = null;
    save(); renderLessonsTab(); renderWidgets();
    toast('Сохранено');
  };
}

/* -- вкладка «Звонки» -- */
function renderBellsTab() {
  const box = $('#tab-bells');
  const bells = S.bells;
  let html = '';

  if (ed.bell) {
    const b = ed.bell.data;
    html += `
      <div class="form" id="bell-form">
        <div class="form-grid">
          <div class="field full"><label>Название</label><input id="bf-label" type="text" value="${esc(b.label)}" placeholder="1 урок / Перемена" autocomplete="off"></div>
          <div class="field"><label>Начало</label><input id="bf-start" type="time" value="${b.start}"></div>
          <div class="field"><label>Конец</label><input id="bf-end" type="time" value="${b.end}"></div>
          <div class="field full"><label>Тип</label>
            <select id="bf-kind">
              <option value="lesson" ${(b.kind || 'lesson') === 'lesson' ? 'selected' : ''}>Урок</option>
              <option value="break" ${b.kind === 'break' ? 'selected' : ''}>Перемена</option>
              <option value="lunch" ${b.kind === 'lunch' ? 'selected' : ''}>Обед</option>
            </select>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn" id="bf-cancel">Отмена</button>
          <button class="btn primary" id="bf-save">Сохранить</button>
        </div>
      </div>`;
  }

  html += bells.length ? bells.map((b, i) => `
    <div class="ed-row">
      <div class="r-time">${b.start}<small>${b.end}</small></div>
      <div class="r-main"><b>${esc(b.label)}</b><span>${KIND_LABEL[b.kind || 'lesson']}</span></div>
      <button class="ed-act" data-bedit="${i}" title="Изменить">✏️</button>
      <button class="ed-act del" data-bdel="${i}" title="Удалить">🗑</button>
    </div>`).join('')
    : `<div class="card-note">Звонки не настроены — расписание будет считаться по урокам.</div>`;

  html += `<div class="btn-row">
      <button class="btn primary" id="bf-add">+ Добавить звонок</button>
      <button class="btn danger" id="bf-reset">Пример</button>
    </div>`;
  box.innerHTML = html;

  box.querySelectorAll('[data-bedit]').forEach(b => b.onclick = () => {
    const i = +b.dataset.bedit;
    ed.bell = { idx: i, data: { ...bells[i] } };
    renderBellsTab();
  });
  box.querySelectorAll('[data-bdel]').forEach(b => b.onclick = () => {
    bells.splice(+b.dataset.bdel, 1);
    save(); renderBellsTab(); renderWidgets();
    toast('Звонок удалён');
  });
  $('#bf-add').onclick = () => {
    const last = bells[bells.length - 1];
    ed.bell = { idx: null, data: { label: '', start: last ? last.end : '08:30', end: last ? fmtMin(toMin(last.end) + 45) : '09:15', kind: 'lesson' } };
    renderBellsTab();
    $('#bf-label')?.focus();
  };
  $('#bf-reset').onclick = () => {
    if (!confirm('Заменить текущие звонки примером?')) return;
    S.bells = defaultBells();
    ed.bell = null;
    save(); renderBellsTab(); renderWidgets();
    toast('Пример восстановлен');
  };
  const cancel = $('#bf-cancel');
  if (cancel) cancel.onclick = () => { ed.bell = null; renderBellsTab(); };
  const saveBtn = $('#bf-save');
  if (saveBtn) saveBtn.onclick = () => {
    const data = {
      label: $('#bf-label').value.trim(),
      start: $('#bf-start').value,
      end: $('#bf-end').value,
      kind: $('#bf-kind').value,
    };
    if (!data.label) return toast('Укажите название');
    if (!data.start || !data.end || toMin(data.end) <= toMin(data.start)) return toast('Конец должен быть позже начала');
    if (ed.bell.idx === null) bells.push(data);
    else bells[ed.bell.idx] = data;
    bells.sort((a, b) => toMin(a.start) - toMin(b.start));
    ed.bell = null;
    save(); renderBellsTab(); renderWidgets();
    toast('Сохранено');
  };
}

/* -- вкладка «Вид» -- */
function renderLookTab() {
  const box = $('#tab-look');
  const wpHtml = Object.entries(WALLPAPERS).map(([key, w]) => {
    const [c0, c1, c2, c3, c4] = w.c;
    const bg = `radial-gradient(circle at 28% 22%, ${c2}cc, transparent 55%), radial-gradient(circle at 76% 78%, ${c3}cc, transparent 55%), radial-gradient(circle at 55% 45%, ${c4}88, transparent 60%), linear-gradient(160deg, ${c0}, ${c1})`;
    return `<button class="wp-item ${S.wallpaper === key ? 'on' : ''}" data-wp="${key}" title="${w.name}">
      <span class="wp-preview" style="background:${bg}"></span><span>${w.name}</span></button>`;
  }).join('');

  const styleHtml = Object.keys(STYLE_NAMES).map(s => `
    <button class="style-card style-${s} ${S.defaultStyle === s ? 'on' : ''}" data-style="${s}" style="--g-card: var(--g-bg)">
      <span class="dotrow"><i style="background:var(--acc)"></i><i style="background:rgba(255,255,255,.8)"></i><i style="background:rgba(0,0,0,.5)"></i></span>
      ${STYLE_NAMES[s]}
    </button>`).join('');

  box.innerHTML = `
    <div class="sec-title">Обои</div>
    <div class="wp-grid">${wpHtml}</div>
    <div class="sec-title">Стиль стекла по умолчанию</div>
    <div class="style-grid">${styleHtml}</div>
    <div class="btn-row"><button class="btn" id="apply-all">Применить стиль ко всем виджетам</button></div>
    <div class="sec-title">Размер по умолчанию</div>
    <div class="seg-row">${['s','m','l'].map(sz =>
      `<button class="seg ${S.defaultSize === sz ? 'on' : ''}" data-dsize="${sz}">${sz === 's' ? 'S · мал.' : sz === 'm' ? 'M · ср.' : 'L · бол.'}</button>`).join('')}</div>
    <div class="sec-title">Быстрая смена стиля</div>
    <div class="card-note">У каждого виджета есть кнопка <b>⋯</b> в правом верхнем углу — там свой стиль стекла, размер и удаление. Ручка <b>⠿</b> слева сверху — перетаскивание.</div>`;

  box.querySelectorAll('.wp-item').forEach(b => b.onclick = () => {
    S.wallpaper = b.dataset.wp;
    phone.dataset.wp = S.wallpaper;
    save(); renderLookTab();
  });
  box.querySelectorAll('.style-card').forEach(b => b.onclick = () => {
    S.defaultStyle = b.dataset.style;
    save(); renderLookTab();
    toast(`Стиль по умолчанию: ${STYLE_NAMES[S.defaultStyle]}`);
  });
  $('#apply-all').onclick = () => {
    S.widgets.forEach(w => w.style = S.defaultStyle);
    save(); renderWidgets();
    toast('Стиль применён ко всем');
  };
  box.querySelectorAll('[data-dsize]').forEach(b => b.onclick = () => {
    S.defaultSize = b.dataset.dsize;
    save(); renderLookTab();
  });
}

/* -- вкладка «Данные» -- */
function renderDataTab() {
  const box = $('#tab-data');
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  box.innerHTML = `
    <div class="sec-title">Установка на телефон</div>
    <div class="card-note">${isIOS
      ? 'Откройте эту страницу в <b>Safari</b> → кнопка «Поделиться» → <b>На экран «Домой»</b>. Приложение появится рядом с другими и будет работать офлайн.'
      : 'Нажмите кнопку <b>⬇</b> на главном экране (или «Установить приложение» в меню браузера) — Glass появится на телефоне как отдельное приложение.'}</div>

    <div class="sec-title">Экспорт</div>
    <div class="btn-row">
      <button class="btn" id="exp-file">Скачать JSON</button>
      <button class="btn" id="exp-clip">Скопировать</button>
    </div>

    <div class="sec-title">Импорт</div>
    <div class="field"><textarea id="imp-text" placeholder='Вставьте JSON сюда…'></textarea></div>
    <div class="btn-row"><button class="btn primary" id="imp-go">Импортировать</button></div>

    <div class="sec-title">Сброс</div>
    <div class="btn-row"><button class="btn danger" id="reset-go">Сбросить всё к примеру</button></div>
    <div style="height:14px"></div>`;

  const dump = () => JSON.stringify(S, null, 2);
  $('#exp-file').onclick = () => {
    const blob = new Blob([dump()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'glass-schedule.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast('Файл сохранён');
  };
  $('#exp-clip').onclick = async () => {
    try { await navigator.clipboard.writeText(dump()); toast('JSON скопирован'); }
    catch { toast('Не удалось скопировать'); }
  };
  $('#imp-go').onclick = () => {
    try {
      const p = JSON.parse($('#imp-text').value);
      if (!p || typeof p !== 'object' || !p.schedule || !Array.isArray(p.bells)) throw new Error();
      localStorage.setItem(LS_KEY, JSON.stringify(p));
      S = load();
      phone.dataset.wp = S.wallpaper;
      ed.lesson = ed.bell = null;
      renderWidgets(); renderDataTab();
      toast('Данные импортированы');
    } catch { toast('Похоже, это не тот JSON'); }
  };
  $('#reset-go').onclick = () => {
    if (!confirm('Сбросить все расписания и виджеты?')) return;
    S = DEFAULT();
    save();
    phone.dataset.wp = S.wallpaper;
    ed.lesson = ed.bell = null; ed.day = 0;
    renderWidgets();
    toast('Сброшено к примеру');
  };
}

/* ---------- тост ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  t.style.animation = 'none';
  void t.offsetWidth;
  t.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

/* ---------- установка на телефон ---------- */
let deferredPrompt = null;
const btnInstall = $('#btn-install');
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  btnInstall.hidden = false;
});
btnInstall.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  btnInstall.hidden = true;
});
window.addEventListener('appinstalled', () => { btnInstall.hidden = true; });

/* ---------- старт ---------- */
phone.dataset.wp = S.wallpaper;
renderWidgets();
// Внутри Android-оболочки (WebView) сервис-воркер не нужен: все файлы и так
// лежат в APK и работают офлайн, а перехват запросов там ненадёжен.
const isAndroidWebView = /;\s*wv\)/.test(navigator.userAgent);
if ('serviceWorker' in navigator && !isAndroidWebView) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
