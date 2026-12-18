// Écran de saisie d'une journée (design A : sections repliables).
import {
  ACTIVITY_TYPES, POWER_TYPES, ZONES, PAIN_TYPES, TRIGGERS, SITTING, POSITIONS, NIGHT_MOMENTS, SIDE_CYCLE,
  emptyDay, emptyActivity, todayISO, addDays, frDateShort, frWeekday, nightFilled,
} from '../model.js';
import { getDay, putDay, getSettings, saveSettings, getAllDays } from '../db.js';
import { notifyChange } from '../sync.js';
import { activityText, zonesText } from '../text.js';
import { h, icon, section, chips, zoneChips, scale, counter, numInput } from '../ui.js';

let saveTimer = null;
let pendingSave = null;

// Enregistre immédiatement ce qui est en attente (changement d'écran, mise en arrière-plan).
export async function flushSave() {
  if (!pendingSave) return;
  clearTimeout(saveTimer);
  const d = pendingSave;
  pendingSave = null;
  await putDay(d);
  await notifyChange();
}

export async function renderToday(root, { date, open } = {}) {
  const today = todayISO();
  date = date || today;
  const settings = await getSettings();
  const day = (await getDay(date)) || emptyDay(date, settings);
  const isToday = date === today;

  const savedTag = h('span.saved', day.updatedAt ? 'Enregistré' : '');
  const summaries = [];
  const refreshSummaries = () => summaries.forEach(fn => fn());

  function changed() {
    day.updatedAt = new Date().toISOString();
    pendingSave = day;
    savedTag.textContent = '…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => { await flushSave(); savedTag.textContent = 'Enregistré'; }, 350);
    refreshSummaries();
  }

  // ---------- En-tête : navigation entre les jours ----------
  const go = (iso) => { location.hash = iso === today ? '#jour' : '#jour/' + iso; };
  const datePick = h('input.date-pick', { type: 'date', value: date, max: today, 'aria-label': 'Choisir une date' });
  datePick.addEventListener('change', () => { if (datePick.value) go(datePick.value); });
  const header = h('div.day-head',
    h('button.icon-btn', { type: 'button', 'aria-label': 'Jour précédent', onclick: () => go(addDays(date, -1)) }, icon('left')),
    h('label.day-title',
      h('span.day-name', isToday ? "Aujourd'hui" : cap(frWeekday(date))),
      h('span.day-date', `${cap(frWeekday(date)).slice(0, 3)}. ${frDateShort(date)}`, icon('calendar')),
      datePick),
    h('button.icon-btn', { type: 'button', 'aria-label': 'Jour suivant', disabled: date >= today, onclick: () => go(addDays(date, 1)) }, icon('right')),
  );

  root.replaceChildren(header, savedTag);

  // ---------- Bandeau « Compléter la nuit d'hier » ----------
  if (isToday) {
    const y = addDays(today, -1);
    const yd = await getDay(y);
    if (!yd || !nightFilled(yd)) {
      root.append(h('button.banner', { type: 'button', onclick: () => { location.hash = `#jour/${y}?ouvrir=nuit`; } },
        icon('moon'), `Compléter la nuit d'hier (${frDateShort(y)} → ${frDateShort(today)})`));
    }
  }

  // ---------- 1. Kiné ----------
  const k = day.kine;
  const sKine = section({ title: 'Kiné', open: true });
  const typeList = h('datalist', { id: 'ex-types' });
  getAllDays().then(all => {
    const types = [...new Set(all.map(d => d.kine.exerciceType).filter(Boolean))];
    typeList.replaceChildren(...types.map(t => h('option', { value: t })));
  });
  const typeInput = h('input', { type: 'text', value: k.exerciceType, placeholder: "Type d'exercice", 'aria-label': "Type d'exercice", list: 'ex-types', autocomplete: 'off' });
  typeInput.setAttribute('list', 'ex-types');
  typeInput.addEventListener('input', () => {
    k.exerciceType = typeInput.value.trim();
    saveSettings({ lastExerciseType: k.exerciceType });
    changed();
  });
  sKine.body.append(
    counter({ label: 'Étirements', value: k.etirements, goal: k.etirementsObj,
      onChange: n => { k.etirements = n; changed(); },
      onGoal: n => { k.etirementsObj = n; saveSettings({ stretchGoal: n }); changed(); } }).el,
    counter({ label: 'Exercices', value: k.exercices, goal: k.exercicesObj,
      onChange: n => { k.exercices = n; changed(); },
      onGoal: n => { k.exercicesObj = n; saveSettings({ exerciseGoal: n }); changed(); } }).el,
    h('div.field', typeInput, typeList),
  );
  summaries.push(() => sKine.setSummary(`${k.etirements}/${k.etirementsObj} · ${k.exercices}/${k.exercicesObj}`));

  // ---------- 2. Activités ----------
  const sAct = section({ title: 'Activités' });
  const actList = h('div.act-list');
  const addRow = h('div.add-act');
  function renderActs() {
    actList.replaceChildren(...day.activites.map((a, i) => activityCard(a, i)));
  }
  function activityCard(a, i) {
    const powerField = h('div.field-inline', numInput({ value: a.puissance, placeholder: 'Puissance', suffix: 'W', step: '1', onChange: n => { a.puissance = n; changed(); } }));
    const togglePower = () => { powerField.hidden = !POWER_TYPES.includes(a.type); };
    const typeSel = h('select', { 'aria-label': "Type d'activité" }, ACTIVITY_TYPES.map(t => h('option', { value: t, selected: t === a.type }, t)));
    typeSel.addEventListener('change', () => { a.type = typeSel.value; togglePower(); changed(); });
    togglePower();
    const detail = h('input', { type: 'text', value: a.detail, placeholder: 'Détail (ex. 10 x 1 min / 1 min)', 'aria-label': 'Détail' });
    detail.addEventListener('input', () => { a.detail = detail.value; changed(); });
    return h('div.card',
      h('div.card-head', typeSel,
        h('button.icon-btn.danger', { type: 'button', 'aria-label': "Supprimer l'activité", onclick: () => {
          if (confirm('Supprimer cette activité ?')) { day.activites.splice(i, 1); renderActs(); changed(); }
        } }, icon('trash'))),
      h('div.grid3',
        numInput({ value: a.duree, placeholder: 'Durée', suffix: 'min', step: '1', onChange: n => { a.duree = n; changed(); } }),
        numInput({ value: a.distance, placeholder: 'Distance', suffix: 'km', onChange: n => { a.distance = n; changed(); } }),
        powerField),
      detail,
      h('div.sub-label', 'Gêne pendant'), scale(a.genePendant, v => { a.genePendant = v; changed(); }, { label: 'Gêne pendant' }).el,
      h('div.sub-label', 'Gêne après'), scale(a.geneApres, v => { a.geneApres = v; changed(); }, { label: 'Gêne après' }).el,
    );
  }
  // Ajout rapide : une puce par type
  addRow.append(h('div.sub-label', 'Ajouter une activité'),
    h('div.chips', ACTIVITY_TYPES.map(t => h('button.chip', { type: 'button', onclick: () => {
      day.activites.push(emptyActivity(t)); renderActs(); changed();
      const cards = actList.querySelectorAll('.card');
      const last = cards[cards.length - 1];
      if (last) { last.scrollIntoView({ behavior: 'smooth', block: 'center' }); const f = last.querySelector('.grid3 input'); if (f) f.focus(); }
    } }, '+ ' + t))));
  renderActs();
  sAct.body.append(actList, addRow);
  summaries.push(() => sAct.setSummary(day.activites.length ? day.activites.map(activityText).join(' ; ') : 'aucune'));

  // ---------- 3. Position ----------
  const sPos = section({ title: 'Journée assise' });
  sPos.body.append(h('div.hint', 'Bureau, voiture…'),
    chips(SITTING, { value: day.assise, cls: 'seg', onChange: v => { day.assise = v; changed(); } }));
  summaries.push(() => sPos.setSummary(day.assise ? SITTING.find(s => s.key === day.assise).label.toLowerCase() : '—'));

  // ---------- 4. Douleur de jour ----------
  const j = day.jour;
  const sJour = section({ title: 'Douleur de jour' });
  const jScale = scale(j.niveau, v => { j.niveau = v; changed(); }, { label: 'Niveau de douleur de jour' });
  const rasJour = h('button.ras', { type: 'button', onclick: () => { j.niveau = 0; jScale.set(0); changed(); } }, icon('check'), 'RAS – aucune douleur');
  const marche = h('div.field-inline', { hidden: !j.declencheurs.includes('marche') },
    h('span', 'Marche : douleur dès'), numInput({ value: j.marcheMin, placeholder: 'X', suffix: 'min', step: '1', onChange: n => { j.marcheMin = n; changed(); } }));
  sJour.body.append(
    rasJour,
    h('div.sub-label', 'Niveau global'), jScale.el,
    h('div.sub-label', 'Zones', h('span.hint', ' (appuis : D → G → D+G → aucun)')),
    zoneChips(ZONES, j.zones, SIDE_CYCLE, z => { j.zones = z; changed(); }),
    h('div.sub-label', 'Types'),
    chips(PAIN_TYPES, { value: j.types, multiple: true, onChange: v => { j.types = v; changed(); } }),
    h('div.sub-label', 'Déclencheur'),
    chips(TRIGGERS, { value: j.declencheurs, multiple: true, onChange: v => { j.declencheurs = v; marche.hidden = !v.includes('marche'); changed(); } }),
    marche,
  );
  summaries.push(() => sJour.setSummary(painSummary(j)));

  // ---------- 5. Douleur de nuit ----------
  const n = day.nuit;
  const sNuit = section({ title: `Nuit du ${frDateShort(date)} au ${frDateShort(addDays(date, 1))}`, id: 'sec-nuit' });
  const nScale = scale(n.niveau, v => { n.niveau = v; changed(); }, { label: 'Niveau de douleur de nuit' });
  const rasNuit = h('button.ras', { type: 'button', onclick: () => { n.niveau = 0; nScale.set(0); changed(); } }, icon('check'), 'Nuit RAS');
  const wake = counter({ label: 'Réveils dus à la douleur', value: n.reveils ?? 0, goal: 1, onChange: c => { n.reveils = c; changed(); }, onGoal: () => {} });
  wake.el.classList.add('no-goal');
  sNuit.body.append(
    rasNuit,
    h('div.sub-label', 'Niveau de douleur'), nScale.el,
    h('div.sub-label', 'Qualité du sommeil (0 = très mauvais, 10 = excellent)'),
    scale(n.sommeil, v => { n.sommeil = v; changed(); }, { label: 'Qualité du sommeil' }).el,
    wake.el,
    h('div.sub-label', 'Position la plus douloureuse'),
    chips(POSITIONS, { value: n.pire, cls: 'seg4', onChange: v => { n.pire = v; changed(); } }),
    h('div.sub-label', 'Position la moins douloureuse'),
    chips(POSITIONS, { value: n.moins, cls: 'seg4', onChange: v => { n.moins = v; changed(); } }),
    h('div.sub-label', 'Zones'),
    zoneChips(ZONES, n.zones, SIDE_CYCLE, z => { n.zones = z; changed(); }),
    h('div.sub-label', 'Types'),
    chips(PAIN_TYPES, { value: n.types, multiple: true, onChange: v => { n.types = v; changed(); } }),
    h('div.sub-label', 'Moment'),
    chips(NIGHT_MOMENTS, { value: n.moments, multiple: true, onChange: v => { n.moments = v; changed(); } }),
  );
  summaries.push(() => {
    const bits = [];
    if (n.niveau !== null) bits.push(n.niveau === 0 ? 'RAS' : `${n.niveau}/10`);
    if (n.sommeil !== null) bits.push(`sommeil ${n.sommeil}/10`);
    sNuit.setSummary(bits.join(' · ') || 'à compléter');
  });

  // ---------- 6. Autres ----------
  const sAut = section({ title: 'Autres' });
  const medName = h('input', { type: 'text', value: day.antidouleur.nom, placeholder: 'Nom (facultatif)', 'aria-label': "Nom de l'antidouleur", hidden: day.antidouleur.pris !== true });
  medName.addEventListener('input', () => { day.antidouleur.nom = medName.value; changed(); });
  const note = h('textarea', { rows: 3, placeholder: 'Note libre', 'aria-label': 'Note libre' }, day.note);
  note.value = day.note;
  note.addEventListener('input', () => { day.note = note.value; changed(); });
  sAut.body.append(
    h('div.sub-label', 'Antidouleur pris'),
    chips([{ key: 'oui', label: 'Oui' }, { key: 'non', label: 'Non' }], {
      value: day.antidouleur.pris === true ? 'oui' : day.antidouleur.pris === false ? 'non' : null, cls: 'seg',
      onChange: v => { day.antidouleur.pris = v === 'oui' ? true : v === 'non' ? false : null; medName.hidden = v !== 'oui'; changed(); },
    }),
    medName,
    h('div.sub-label', 'Note'), note,
  );
  summaries.push(() => {
    const bits = [];
    if (day.antidouleur.pris) bits.push('antidouleur');
    if (day.note.trim()) bits.push('note');
    sAut.setSummary(bits.join(' · ') || '—');
  });

  root.append(sKine.el, sAct.el, sPos.el, sJour.el, sNuit.el, sAut.el);
  refreshSummaries();

  if (open === 'nuit') {
    sNuit.open();
    sKine.el.open = false;
    requestAnimationFrame(() => sNuit.el.scrollIntoView({ block: 'start' }));
  }
}

function painSummary(p) {
  if (p.niveau === null && !Object.keys(p.zones).length) return '—';
  if (p.niveau === 0 && !Object.keys(p.zones).length) return 'RAS';
  const z = zonesText(p.zones);
  return [p.niveau !== null ? `${p.niveau}/10` : '', z].filter(Boolean).join(' · ');
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
