// Petits composants d'interface réutilisables (sans framework).

import { painLevel, PAIN_LEGEND } from './model.js';

// h('div.classe', { attributs, onclick }, enfants...)
export function h(tag, attrs, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, val] of Object.entries(attrs || {})) {
    if (val === null || val === undefined || val === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), val);
    else if (k === 'class') el.className += ' ' + val;
    else if (k === 'style') el.style.cssText = val;
    else if (k in el && k !== 'list') el[k] = val;
    else el.setAttribute(k, val === true ? '' : val);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function icon(name) {
  return h('span.ico', { 'aria-hidden': 'true', innerHTML: ICONS[name] || '' });
}

// Icônes SVG minimales (traits), intégrées pour fonctionner hors ligne.
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = {
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>'),
  list: svg('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'),
  chart: svg('<path d="M4 19h16"/><path d="M4 15l4-5 4 3 6-7"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  left: svg('<path d="M15 6l-6 6 6 6"/>'),
  right: svg('<path d="M9 6l6 6-6 6"/>'),
  down: svg('<path d="M6 9l6 6 6-6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"/>'),
  moon: svg('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>'),
  check: svg('<path d="M5 12l5 5L20 7"/>'),
  cloud: svg('<path d="M7 18a4.6 4.4 0 0 1 0-9 5 4.5 0 0 1 9.8 1.5H18a3.8 3.8 0 0 1 0 7.5z"/>'),
  alert: svg('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
  calendar: svg('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16"/>'),
};

// Section repliable : en-tête cliquable + résumé à droite
// setDone(true) : la section est complétée -> coche verte devant le titre.
export function section({ title, open = false, summary = '', id }) {
  const sum = h('span.sec-sum', summary);
  const mark = h('span.sec-mark', { 'aria-hidden': 'true' }, icon('check'));
  const body = h('div.sec-body');
  const det = h('details.sec', { open, id }, h('summary', mark, h('span.sec-title', title), sum, icon('down')), body);
  return {
    el: det, body,
    setSummary: (t) => { sum.textContent = t; },
    setDone: (done) => { det.classList.toggle('done', !!done); },
    open: () => { det.open = true; },
  };
}

// Groupe de puces (choix simple ou multiple)
export function chips(options, { value, multiple = false, onChange, cls = '' }) {
  let current = multiple ? new Set(value || []) : value;
  const wrap = h('div.chips' + (cls ? '.' + cls : ''));
  const btns = options.map(o => {
    const b = h('button.chip', { type: 'button', 'aria-pressed': 'false' }, o.label);
    b.addEventListener('click', () => {
      if (multiple) {
        current.has(o.key) ? current.delete(o.key) : current.add(o.key);
        onChange([...current]);
      } else {
        current = current === o.key ? null : o.key; // re-appui = désélection
        onChange(current);
      }
      paint();
    });
    return [o.key, b];
  });
  btns.forEach(([, b]) => wrap.append(b));
  function paint() {
    for (const [k, b] of btns) {
      const on = multiple ? current.has(k) : current === k;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  paint();
  return wrap;
}

// Puces de zones avec côté : appui = absente -> D -> G -> D+G -> absente
export function zoneChips(zones, value, cycle, onChange) {
  const cur = { ...(value || {}) };
  const wrap = h('div.chips');
  for (const z of zones) {
    const side = h('span.side');
    const b = h('button.chip', { type: 'button' }, z.label, side);
    const paint = () => {
      const s = cur[z.key] || null;
      b.classList.toggle('on', !!s);
      side.textContent = s ? ' ' + s : '';
      b.setAttribute('aria-label', z.label + (s ? ', côté ' + s : ', non cochée'));
    };
    b.addEventListener('click', () => {
      const i = cycle.indexOf(cur[z.key] || null);
      const next = cycle[(i + 1) % cycle.length];
      if (next) cur[z.key] = next; else delete cur[z.key];
      paint();
      onChange({ ...cur });
    });
    paint();
    wrap.append(b);
  }
  return wrap;
}

// Échelle 0-10 en barre horizontale : appui ou glissé du doigt sur la barre.
// Un appui sur la valeur déjà choisie l'efface.
// levelOf : code couleur (douleur par défaut, sleepLevel pour le sommeil).
export function scale(value, onChange, { label, levelOf = painLevel } = {}) {
  let cur = value;
  const cells = [];
  const bar = h('div.gauge', {
    role: 'slider', tabindex: 0, 'aria-label': label || 'Niveau de 0 à 10',
    'aria-valuemin': 0, 'aria-valuemax': 10,
  });
  for (let i = 0; i <= 10; i++) {
    const c = h('span.g-cell', { 'data-l': i }, String(i));
    cells.push(c);
    bar.append(c);
  }
  const wrap = h('div.scale2', bar);

  const indexAt = (x) => {
    const r = bar.getBoundingClientRect();
    return Math.max(0, Math.min(10, Math.floor((x - r.left) / r.width * 11)));
  };
  // Appui = choisir la case (ré-appui sur la même = effacer) ; glissé horizontal = faire défiler la valeur.
  // Un glissé vertical (défilement de la page) ne change rien.
  let down = null, moved = false;
  bar.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, before: cur };
    moved = false;
  });
  bar.addEventListener('pointermove', (e) => {
    if (!down) return;
    if (!moved && Math.abs(e.clientX - down.x) > 8) {
      moved = true;
      try { bar.setPointerCapture(e.pointerId); } catch { /* rien */ }
    }
    if (moved) { const i = indexAt(e.clientX); if (i !== cur) set(i, false); }
  });
  bar.addEventListener('pointerup', (e) => {
    if (!down) return;
    if (!moved) { const i = indexAt(e.clientX); cur = down.before === i ? null : i; }
    down = null;
    paint();
    onChange(cur);
  });
  bar.addEventListener('pointercancel', () => {
    if (!down) return;
    cur = down.before; down = null; paint();
  });
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { set(Math.min(10, (cur ?? -1) + 1), true); e.preventDefault(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { set(Math.max(0, (cur ?? 1) - 1), true); e.preventDefault(); }
  });
  function set(i, notify) { cur = i; paint(); if (notify) onChange(cur); }
  function paint() {
    cells.forEach((c, i) => {
      c.classList.toggle('fill', cur !== null && i <= cur);
      c.classList.toggle('cur', cur === i);
    });
    bar.dataset.level = levelOf(cur) ?? '';
    bar.setAttribute('aria-valuenow', cur ?? '');
  }
  paint();
  return { el: wrap, set: (v) => { cur = v; paint(); } };
}

// Légende du code couleur de la douleur
export function painLegend(...extra) {
  return h('div.legend', ...PAIN_LEGEND.map((t, i) => h('span.badge.l' + i, t)), ...extra);
}

// Compteur compact : libellé, nombre / objectif, − et +1, barre d'avancement fine.
// noGoal : simple compteur sans objectif ni barre.
export function counter({ label, value, goal, onChange, onGoal, noGoal = false }) {
  let cur = value, g = goal;
  const count = h('b.cnt-val');
  const goalBtn = noGoal ? null : h('button.cnt-goal', { type: 'button', 'aria-label': `Objectif ${label}, modifier` });
  if (goalBtn) goalBtn.addEventListener('click', () => {
    const r = prompt(`Objectif « ${label} » par jour :`, String(g));
    const n = parseInt(r, 10);
    if (n > 0 && n < 100) { g = n; paint(); onGoal(n); }
  });
  const fill = h('i');
  const bar = noGoal ? null : h('div.bar', fill);
  const minus = h('button.round', { type: 'button', 'aria-label': `Retirer 1 (${label})` }, icon('minus'));
  const plus = h('button.round.primary', { type: 'button', 'aria-label': `Ajouter 1 (${label})` }, '+1');
  minus.addEventListener('click', () => { if (cur > 0) { cur--; paint(); onChange(cur); } });
  plus.addEventListener('click', () => { cur++; paint(); onChange(cur); if (navigator.vibrate) navigator.vibrate(15); });
  function paint() {
    count.textContent = cur;
    if (goalBtn) goalBtn.textContent = '/ ' + g;
    if (bar) {
      fill.style.width = Math.min(100, Math.round(cur / g * 100)) + '%';
      bar.classList.toggle('done', cur >= g);
    }
  }
  paint();
  const el = h('div.counter' + (noGoal ? '.no-goal' : ''),
    h('div.cnt-line',
      h('span.cnt-label', label),
      h('span.cnt-num', count, goalBtn),
      minus, plus),
    bar);
  return { el };
}

// Champ numérique (null si vide)
export function numInput({ value, onChange, placeholder = '', step = 'any', suffix = '', label }) {
  const inp = h('input', { type: 'number', inputmode: step === 'any' ? 'decimal' : 'numeric', step, min: 0, placeholder, value: value ?? '', 'aria-label': label || placeholder });
  inp.addEventListener('input', () => {
    const t = inp.value.trim();
    const n = t === '' ? null : Number(t.replace(',', '.'));
    onChange(Number.isFinite(n) ? n : null);
  });
  return suffix ? h('label.num-field', inp, h('span.suffix', suffix)) : inp;
}

export function toast(msg, ms = 2200) {
  let t = document.getElementById('toast');
  if (!t) { t = h('div', { role: 'status' }); t.id = 'toast'; document.body.append(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove('show'), ms);
}
