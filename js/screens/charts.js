// Courbes (10/30/60 jours ou tout) et résumé pour un rendez-vous.
// Graphiques dessinés en SVG, sans librairie externe : tout fonctionne hors ligne.
import { getAllDays, getSettings, getKV, setKV } from '../db.js';
import { todayISO, addDays, fromISO, frDateShort, frDate, frWeekdayShort, painLevel } from '../model.js';
import { buildSummary } from '../summary.js';
import { h, icon, toast, painLegend } from '../ui.js';

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) el.setAttribute(k, v);
  for (const c of kids) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}

const SERIES = [
  { key: 'jour', label: 'Douleur jour', color: '#14a085', dash: null, get: d => d.jour.niveau },
  { key: 'nuit', label: 'Douleur nuit', color: '#6a4ce2', dash: '1 4', get: d => d.nuit.niveau },
  { key: 'sommeil', label: 'Qualité du sommeil', color: '#257de0', dash: '10 5', get: d => d.nuit.sommeil },
];
const PERIODS = [[10, '10 jours'], [30, '30 jours'], [60, '60 jours'], [0, 'Tout']];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const has = (v) => v !== null && v !== undefined && v !== '';
const levelCls = (v) => !has(v) ? 'none' : 'l' + painLevel(v);
const levelText = (v) => !has(v) ? 'non noté' : v === 0 ? 'RAS' : v + ' sur 10';
const openDay = (date) => { location.hash = '#jour/' + date; };

function datesBetween(start, end) {
  const out = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}
function mondayOf(iso) {
  const wd = (fromISO(iso).getDay() + 6) % 7; // lundi = 0
  return addDays(iso, -wd);
}
async function loadData() {
  const days = (await getAllDays()).filter(d => d.updatedAt);
  return { days, byDate: new Map(days.map(d => [d.date, d])), settings: await getSettings() };
}

// Ligne d'info sous un graphique : apparaît quand on touche un jour.
function pickBar() {
  const el = h('div.pick', { hidden: true });
  return {
    el,
    show(date, text) {
      el.hidden = false;
      el.replaceChildren(h('span', h('b', `${frWeekdayShort(date)} ${frDateShort(date)}`), ' · ', text),
        h('button.link', { type: 'button', onclick: () => openDay(date) }, 'Ouvrir ', icon('right')));
    },
  };
}

// ---------- Courbes 0-10 ----------
export function lineChart(dates, byDate, series, markers, { interactive = true, width = 340, height = 170 } = {}) {
  const L = 22, R = 8, T = 16, B = 20;
  const n = dates.length;
  const X = (i) => L + (n === 1 ? (width - L - R) / 2 : i * (width - L - R) / (n - 1));
  const Y = (v) => T + (10 - v) * (height - T - B) / 10;
  const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart', role: 'img',
    'aria-label': 'Courbes de 0 à 10 : ' + series.map(x => x.label).join(', ') });
  for (const v of [0, 5, 10]) {
    svg.append(s('line', { x1: L, x2: width - R, y1: Y(v), y2: Y(v), stroke: v === 0 ? '#c9d6d2' : '#edf2f0' }),
      s('text', { x: L - 6, y: Y(v) + 3, 'text-anchor': 'end', class: 'ax' }, v));
  }
  const ticks = n > 1 ? [0, Math.round((n - 1) / 2), n - 1] : [0];
  ticks.forEach((i, k) => svg.append(s('text', { x: X(i), y: height - 5, class: 'ax',
    'text-anchor': k === 0 && n > 1 ? 'start' : k === ticks.length - 1 && n > 1 ? 'end' : 'middle' }, frDateShort(dates[i]))));
  // Repères (infiltration…) : ligne verticale en tirets
  markers.forEach((m) => {
    const i = dates.indexOf(m.date);
    if (i < 0) return;
    const x = X(i), right = x > width * 0.6;
    svg.append(s('line', { x1: x, x2: x, y1: T - 6, y2: Y(0), stroke: '#878787', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }),
      s('text', { x: right ? x - 3 : x + 3, y: T - 6, class: 'ax', 'text-anchor': right ? 'end' : 'start' }, `${m.label} ${frDateShort(m.date)}`));
  });
  // Séries : un jour non rempli coupe la ligne (il ne compte pas comme 0)
  for (const se of series) {
    const vals = dates.map(d => byDate.get(d)).map(d => d ? se.get(d) : null);
    let path = '', move = true;
    vals.forEach((v, i) => {
      if (!has(v)) { move = true; return; }
      path += `${move ? 'M' : 'L'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; move = false;
    });
    svg.append(s('path', { d: path, fill: 'none', stroke: se.color, 'stroke-width': 2, 'stroke-linejoin': 'round',
      'stroke-linecap': 'round', 'stroke-dasharray': se.dash }));
    vals.forEach((v, i) => {
      if (!has(v)) return;
      const isolated = !has(vals[i - 1]) && !has(vals[i + 1]);
      if (n <= 31 || isolated) svg.append(s('circle', { cx: X(i), cy: Y(v), r: 2.6, fill: se.color }));
    });
  }
  if (!interactive) return svg;

  const cursor = s('line', { y1: T - 4, y2: Y(0), stroke: '#1c2b27', 'stroke-width': 1, opacity: 0 });
  svg.append(cursor);
  const pick = pickBar();
  const choose = (e) => {
    const r = svg.getBoundingClientRect();
    const x = (e.clientX - r.left) * width / r.width;
    const i = Math.max(0, Math.min(n - 1, Math.round(n === 1 ? 0 : (x - L) * (n - 1) / (width - L - R))));
    cursor.setAttribute('x1', X(i)); cursor.setAttribute('x2', X(i)); cursor.setAttribute('opacity', 0.35);
    const d = byDate.get(dates[i]);
    const txt = d ? series.map(se => `${se.label.replace('Douleur ', '').replace('Qualité du ', '')} ${has(se.get(d)) ? se.get(d) : '–'}`).join(' · ') : 'non rempli';
    pick.show(dates[i], txt);
  };
  svg.addEventListener('click', choose);
  svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') choose(e); });
  return h('div', svg, pick.el);
}

// ---------- Kiné : une case par jour ----------
function kineChart(dates, byDate) {
  const W = 340, L = 34, rowH = 16, gap = 6, n = dates.length;
  const cw = (W - L) / n;
  const svg = s('svg', { viewBox: `0 0 ${W} ${rowH * 2 + gap}`, class: 'chart', role: 'img', 'aria-label': 'Objectifs kiné atteints par jour' });
  const rows = [['Étir.', 'etirements', 'etirementsObj'], ['Exer.', 'exercices', 'exercicesObj']];
  rows.forEach(([lab, k, obj], r) => {
    const y = r * (rowH + gap);
    svg.append(s('text', { x: 0, y: y + 12, class: 'ax' }, lab));
    dates.forEach((date, i) => {
      const d = byDate.get(date);
      let fill = '#ffffff', stroke = '#e3ece9';
      if (d) {
        const v = d.kine[k] || 0, goal = d.kine[obj] || 0;
        fill = goal && v >= goal ? '#2f9e5b' : v > 0 ? '#bfe6cf' : '#edf2f0'; stroke = 'none';
      }
      svg.append(s('rect', { x: L + i * cw + (cw > 4 ? 0.8 : 0.2), y, width: Math.max(cw - (cw > 4 ? 1.6 : 0.4), 0.6), height: rowH,
        rx: cw > 6 ? 2 : 0, fill, stroke }));
    });
  });
  const pick = pickBar();
  svg.addEventListener('click', (e) => {
    const r = svg.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) * W / r.width - L) / cw);
    if (i < 0 || i >= n) return;
    const d = byDate.get(dates[i]);
    pick.show(dates[i], d ? `Étirements ${d.kine.etirements}/${d.kine.etirementsObj} · Exercices ${d.kine.exercices}/${d.kine.exercicesObj}` : 'non rempli');
  });
  const legend = h('div.lg',
    h('span', h('i.sq', { style: 'background:#2f9e5b' }), 'Objectif atteint'),
    h('span', h('i.sq', { style: 'background:#bfe6cf' }), 'En partie'),
    h('span', h('i.sq', { style: 'background:#edf2f0' }), 'Aucun'),
    h('span', h('i.sq', { style: 'background:#fff;outline:1px solid #e3ece9' }), 'Non rempli'));
  return h('div', svg, legend, pick.el);
}

// ---------- Calendrier : case coupée en deux, jour à gauche et nuit à droite ----------
function calendar(start, end, byDate) {
  const wrap = h('div.cal');
  const months = [];
  let cur = start.slice(0, 7);
  while (cur <= end.slice(0, 7)) {
    months.push(cur);
    const [y, m] = cur.split('-').map(Number);
    cur = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  for (const ym of months.reverse()) { // le mois le plus récent en haut
    const [y, m] = ym.split('-').map(Number);
    const first = `${ym}-01`;
    const nbDays = new Date(y, m, 0).getDate();
    const grid = h('div.cal-grid', ...['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => h('span.cal-wd', x)));
    const offset = (fromISO(first).getDay() + 6) % 7;
    for (let i = 0; i < offset; i++) grid.append(h('span'));
    for (let j = 1; j <= nbDays; j++) {
      const date = `${ym}-${String(j).padStart(2, '0')}`;
      if (date > end) { grid.append(h('span.cal-day.future', j)); continue; }
      const d = byDate.get(date);
      const jour = d ? d.jour.niveau : null, nuit = d ? d.nuit.niveau : null;
      const out = date < start ? ' out' : '';
      grid.append(h('a.cal-day.split' + out, { href: '#jour/' + date,
        'aria-label': `${frDate(date)} : ${d ? `jour ${levelText(jour)}, nuit ${levelText(nuit)}` : 'non rempli'}` },
        h('i.half.' + levelCls(jour)), h('i.half.' + levelCls(nuit)), h('b.cal-num', j)));
    }
    wrap.append(h('div.cal-month', h('div.cal-title', `${MOIS[m - 1]} ${y}`), grid));
  }
  return wrap;
}

// ---------- Activités par semaine ----------
function weeklyActivities(start, end, byDate) {
  const weeks = [];
  for (let w = mondayOf(start); w <= end; w = addDays(w, 7)) {
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const d = byDate.get(addDays(w, i));
      if (d && addDays(w, i) >= start && addDays(w, i) <= end) n += d.activites.length;
    }
    weeks.push({ w, n });
  }
  const W = 340, H = 100, B = 16, T = 14, max = Math.max(4, ...weeks.map(x => x.n));
  const slot = W / weeks.length, bw = Math.min(24, slot * 0.7);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': "Nombre d'activités par semaine" });
  svg.append(s('line', { x1: 0, x2: W, y1: H - B, y2: H - B, stroke: '#c9d6d2' }));
  const every = Math.ceil(weeks.length / 8);
  weeks.forEach(({ w, n }, i) => {
    const x = i * slot + (slot - bw) / 2, bh = n * (H - B - T) / max;
    if (n) svg.append(s('path', { d: `M${x} ${H - B}V${H - B - bh + 3}q0 -3 3 -3h${bw - 6}q3 0 3 3V${H - B}z`, fill: '#14a085' },
      s('title', `Semaine du ${frDateShort(w)} : ${n}`)));
    if (n && bw >= 8) svg.append(s('text', { x: x + bw / 2, y: H - B - bh - 3, 'text-anchor': 'middle', class: 'ax val' }, n));
    if (i % every === 0) svg.append(s('text', { x: x + bw / 2, y: H - 3, 'text-anchor': 'middle', class: 'ax' }, frDateShort(w)));
  });
  return svg;
}

// ---------- Écran Courbes ----------
export async function renderCharts(root, { arg } = {}) {
  if (arg === 'resume') return renderSummary(root);
  const { days, byDate, settings } = await loadData();
  const prefs = { period: 30, hidden: [], ...((await getKV('chartPrefs')) || {}) };
  if (!PERIODS.some(([p]) => p === prefs.period)) prefs.period = 30; // ancienne période (90 j)
  const savePrefs = () => setKV('chartPrefs', prefs);
  const end = todayISO();
  const body = h('div');

  root.replaceChildren(
    h('div.page-head', h('h1', 'Courbes')),
    h('a.btn.primary-btn.wide', { href: '#courbes/resume' }, 'Résumé pour mon rendez-vous'),
    body);

  if (!days.length) {
    body.append(h('p.empty', "Aucune journée enregistrée pour l'instant. Les courbes apparaîtront dès les premières saisies."));
    return;
  }

  const draw = () => {
    const first = days[days.length - 1].date;
    const start = prefs.period ? addDays(end, -(prefs.period - 1)) : (first < end ? first : end);
    const dates = datesBetween(start, end);
    const filled = dates.filter(d => byDate.has(d)).length;

    const periodChips = h('div.chips.seg4', ...PERIODS.map(([p, lab]) =>
      h('button.chip' + (prefs.period === p ? '.on' : ''), { type: 'button', onclick: () => { prefs.period = p; savePrefs(); draw(); } }, lab)));
    const toggles = h('div.chips.toggles', ...SERIES.map(se => {
      const on = !prefs.hidden.includes(se.key);
      return h('button.chip.tog' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': on ? 'true' : 'false',
        style: on ? `background:${se.color};border-color:${se.color}` : '',
        onclick: () => {
          prefs.hidden = on ? [...prefs.hidden, se.key] : prefs.hidden.filter(k => k !== se.key);
          savePrefs(); draw();
        } },
      h('i.ln', { style: `border-top:2px ${se.dash ? (se.dash.startsWith('1 ') ? 'dotted' : 'dashed') : 'solid'} currentColor` }), se.label);
    }));
    const shown = SERIES.filter(se => !prefs.hidden.includes(se.key));

    body.replaceChildren(
      periodChips,
      h('p.muted.small', `Du ${frDate(start)} au ${frDate(end)} · ${filled} jour${filled > 1 ? 's' : ''} rempli${filled > 1 ? 's' : ''} sur ${dates.length}`),
      h('section.chart-sec', h('h2', 'Douleur et sommeil'),
        h('p.muted.small', 'Touchez une courbe pour masquer ou afficher. 0 = RAS ; sommeil : 10 = excellent.'),
        toggles,
        shown.length ? lineChart(dates, byDate, shown, settings.markers || []) : h('p.empty', 'Aucune courbe affichée.')),
      h('section.chart-sec', h('h2', 'Kiné : objectif atteint ?'), kineChart(dates, byDate)),
      h('section.chart-sec', h('h2', 'Calendrier de la douleur'),
        h('p.cal-key.muted.small', h('span.cal-day.split', h('i.half.l1'), h('i.half.l3')),
          'À gauche : le jour. À droite : la nuit qui suit.'),
        painLegend(h('span.badge.none', 'non noté')),
        calendar(start, end, byDate)),
      h('section.chart-sec', h('h2', 'Activités par semaine'), weeklyActivities(start, end, byDate)),
      h('p.muted.small.center', 'Touchez un jour pour voir le détail et ouvrir la journée.'),
    );
  };
  draw();
}

// ---------- Résumé pour un rendez-vous ----------
async function renderSummary(root) {
  const { days, byDate, settings } = await loadData();
  const end0 = todayISO();
  const markers = (settings.markers || []).filter(m => m.date <= end0).sort((a, b) => b.date.localeCompare(a.date));
  const last = markers[0];
  const st = { mode: last ? 'marker' : 30, start: null, end: end0 };
  const first = days.length ? days[days.length - 1].date : end0;

  const out = h('div');
  const from = h('input', { type: 'date', max: end0, 'aria-label': 'Date de début' });
  const to = h('input', { type: 'date', max: end0, value: end0, 'aria-label': 'Date de fin' });
  from.value = addDays(end0, -29);
  const custom = h('div.dates.no-print', { hidden: true }, h('label', 'Du', from), h('label', 'Au', to));
  [from, to].forEach(i => i.addEventListener('change', () => draw()));

  const options = [
    ...(last ? [['marker', `Depuis le ${frDateShort(last.date)} (${last.label})`]] : []),
    [30, '30 j'], [90, '90 j'], ['dates', 'Dates…'],
  ];
  const chipsEl = h('div.chips.no-print');
  const drawChips = () => chipsEl.replaceChildren(...options.map(([k, lab]) =>
    h('button.chip' + (st.mode === k ? '.on' : ''), { type: 'button', onclick: () => { st.mode = k; drawChips(); draw(); } }, lab)));

  let text = '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast('Résumé copié'); }
    catch {
      const ta = h('textarea', { value: text, style: 'position:absolute;left:-9999px' });
      document.body.append(ta); ta.select();
      try { document.execCommand('copy'); toast('Résumé copié'); } catch { toast('Copie impossible : sélectionnez le texte à la main'); }
      ta.remove();
    }
  };

  root.replaceChildren(
    h('div.page-head.no-print', h('a.btn', { href: '#courbes' }, icon('left'), 'Courbes')),
    h('h1', 'Résumé pour mon rendez-vous'),
    chipsEl, custom,
    out,
    h('div.sum-actions.no-print',
      h('button.btn', { type: 'button', onclick: copy }, 'Copier le texte'),
      h('button.btn.primary-btn', { type: 'button', onclick: () => window.print() }, 'Imprimer / PDF')),
    h('p.muted.small.no-print', 'Uniquement des chiffres tirés de vos saisies, sans interprétation.'),
  );

  function draw() {
    let start, end = end0;
    if (st.mode === 'marker') start = last.date;
    else if (st.mode === 'dates') {
      start = from.value || first; end = to.value || end0;
      if (start > end) [start, end] = [end, start];
    } else start = addDays(end0, -(st.mode - 1));
    custom.hidden = st.mode !== 'dates';
    const dates = datesBetween(start, end);
    const inRange = dates.map(d => byDate.get(d)).filter(Boolean);
    text = buildSummary({ start, end, days: inRange, nbDays: dates.length, markers: settings.markers || [] });
    out.replaceChildren(
      h('div.sum-chart',
        h('div.lg', h('span', h('i.ln', { style: 'border-top:2px solid #14a085' }), 'Douleur jour'),
          h('span', h('i.ln', { style: 'border-top:2px dotted #6a4ce2' }), 'Douleur nuit')),
        lineChart(dates, byDate, SERIES.slice(0, 2), settings.markers || [], { interactive: false, height: 150 })),
      h('pre.sum-text', text));
  }
  drawChips();
  draw();
}
