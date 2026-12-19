// Résumé pour un rendez-vous : uniquement des comptes et des moyennes, sans interprétation.
import { ALL_ZONES, ALL_PAIN_TYPES, ALL_TRIGGERS, NIGHT_MOMENTS, POSITIONS, SITTING, ACTIVITY_TYPES, frDate, frDateShort } from './model.js';

const byKey = (list) => Object.fromEntries(list.map(x => [x.key, x]));
const Z = byKey(ALL_ZONES), T = byKey(ALL_PAIN_TYPES), TR = byKey(ALL_TRIGGERS),
  M = byKey(NIGHT_MOMENTS), P = byKey(POSITIONS);

const has = (v) => v !== null && v !== undefined && v !== '';
export const f1 = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

// Compte les occurrences et renvoie « a 12, b 5, c 2 » (du plus fréquent au moins fréquent)
function tally() {
  const m = new Map();
  return {
    add(k) { if (k) m.set(k, (m.get(k) || 0) + 1); },
    text(max = 10) {
      return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([k, n]) => `${k} ${n}`).join(', ');
    },
    size() { return m.size; },
  };
}
const freeText = (s) => (s || '').trim().toLowerCase();

function levelLines(days, part, unit) {
  const vals = days.map(d => d[part].niveau).filter(has);
  if (!vals.length) return [`Aucun niveau noté.`];
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const ras = vals.filter(v => v === 0).length, high = vals.filter(v => v >= 7).length;
  const out = [
    `Niveau noté : ${plural(vals.length, unit)}`,
    `Moyenne ${f1(avg)}/10 · min ${Math.min(...vals)} · max ${Math.max(...vals)}`,
    `RAS (0) : ${plural(ras, unit)} · 7 ou plus : ${plural(high, unit)}`,
  ];
  const zones = tally(), types = tally();
  for (const d of days) {
    const p = d[part];
    for (const [k, side] of Object.entries(p.zones || {})) if (side) zones.add(`${Z[k] ? Z[k].short : k} ${side}`);
    zones.add(freeText(p.zoneAutre));
    for (const k of p.types || []) types.add(T[k] ? lower(T[k].label) : k);
    types.add(freeText(p.typeAutre));
  }
  if (zones.size()) out.push(`Zones (nombre de ${unit}s) : ${zones.text(12)}`);
  if (types.size()) out.push(`Types : ${types.text()}`);
  return out;
}

// days : journées saisies de la période, triées par date croissante
export function buildSummary({ start, end, days, nbDays, markers = [] }) {
  const L = [];
  L.push(`Résumé du ${frDate(start)} au ${frDate(end)}`);
  L.push(`${days.length} jour${days.length > 1 ? 's' : ''} renseigné${days.length > 1 ? 's' : ''} sur ${nbDays}`);
  const inRange = markers.filter(m => m.date >= start && m.date <= end).sort((a, b) => a.date.localeCompare(b.date));
  if (inRange.length) L.push('Repères : ' + inRange.map(m => `${frDate(m.date)} ${m.label}`).join(' ; '));
  if (!days.length) return L.join('\n');

  // Douleur de jour
  L.push('', 'DOULEUR DE JOUR', ...levelLines(days, 'jour', 'jour'));
  const trig = tally();
  for (const d of days) for (const k of d.jour.declencheurs || []) trig.add(TR[k] ? lower(TR[k].label) : k);
  if (trig.size()) L.push(`Déclencheurs : ${trig.text()}`);
  const marche = days.map(d => d.jour.marcheMin).filter(has);
  if (marche.length) L.push(`Douleur à la marche dès : moyenne ${f1(marche.reduce((a, b) => a + b, 0) / marche.length)} min (${plural(marche.length, 'jour')})`);

  // Nuit
  L.push('', 'NUIT (la nuit du J au J+1 compte pour le jour J)', ...levelLines(days, 'nuit', 'nuit'));
  const sleep = days.map(d => d.nuit.sommeil).filter(has);
  if (sleep.length) L.push(`Qualité du sommeil : moyenne ${f1(sleep.reduce((a, b) => a + b, 0) / sleep.length)}/10 (${plural(sleep.length, 'nuit')})`);
  const wake = days.map(d => d.nuit.reveils).filter(has);
  if (wake.length) L.push(`Réveils dus à la douleur : moyenne ${f1(wake.reduce((a, b) => a + b, 0) / wake.length)} par nuit (${plural(wake.length, 'nuit')})`);
  const mom = tally(), pire = tally(), moins = tally();
  for (const d of days) {
    for (const k of d.nuit.moments || []) mom.add(M[k] ? lower(M[k].label) : k);
    if (d.nuit.pire) pire.add(P[d.nuit.pire] ? lower(P[d.nuit.pire].label) : d.nuit.pire);
    if (d.nuit.moins) moins.add(P[d.nuit.moins] ? lower(P[d.nuit.moins].label) : d.nuit.moins);
  }
  if (mom.size()) L.push(`Moments : ${mom.text()}`);
  if (pire.size()) L.push(`Position la plus douloureuse : ${pire.text()}`);
  if (moins.size()) L.push(`Position la moins douloureuse : ${moins.text()}`);

  // Antidouleur
  const answered = days.filter(d => d.antidouleur.pris !== null);
  if (answered.length) {
    const taken = answered.filter(d => d.antidouleur.pris);
    const names = tally();
    for (const d of taken) names.add(freeText(d.antidouleur.nom) || 'sans nom précisé');
    L.push('', 'ANTIDOULEUR', `Pris ${plural(taken.length, 'jour')} sur ${answered.length} renseigné${answered.length > 1 ? 's' : ''}` + (taken.length ? ` : ${names.text()}` : ''));
  }

  // Kiné
  const n = days.length;
  const etOk = days.filter(d => d.kine.etirementsObj && d.kine.etirements >= d.kine.etirementsObj).length;
  const exOk = days.filter(d => d.kine.exercicesObj && d.kine.exercices >= d.kine.exercicesObj).length;
  const etAvg = days.reduce((a, d) => a + (d.kine.etirements || 0), 0) / n;
  const exAvg = days.reduce((a, d) => a + (d.kine.exercices || 0), 0) / n;
  const exTypes = tally();
  for (const d of days) if (d.kine.exercices > 0) exTypes.add(freeText(d.kine.exerciceType));
  L.push('', 'KINÉ',
    `Étirements : objectif atteint ${plural(etOk, 'jour')} sur ${n} · moyenne ${f1(etAvg)} par jour`,
    `Exercices : objectif atteint ${plural(exOk, 'jour')} sur ${n} · moyenne ${f1(exAvg)} par jour`);
  if (exTypes.size()) L.push(`Types d'exercice : ${exTypes.text()}`);

  // Activités
  const acts = new Map();
  for (const d of days) for (const a of d.activites) {
    const t = a.type || 'Autre';
    const s = acts.get(t) || { n: 0, min: 0, km: 0 };
    s.n++; if (has(a.duree)) s.min += Number(a.duree); if (has(a.distance)) s.km += Number(a.distance);
    acts.set(t, s);
  }
  L.push('', 'ACTIVITÉS');
  if (!acts.size) L.push('Aucune activité saisie.');
  const order = [...ACTIVITY_TYPES, ...[...acts.keys()].filter(k => !ACTIVITY_TYPES.includes(k))];
  for (const t of order) {
    const s = acts.get(t); if (!s) continue;
    const bits = [plural(s.n, 'séance')];
    if (s.min) bits.push(`${f1(s.min)} min`);
    if (s.km) bits.push(`${f1(s.km)} km`);
    L.push(`${t} : ${bits.join(', ')}`);
  }
  const noAct = days.filter(d => !d.activites.length).length;
  if (acts.size) L.push(`Jours sans activité : ${noAct}`);

  // Journée assise
  const sit = days.filter(d => d.assise);
  if (sit.length) L.push('', 'JOURNÉE ASSISE', SITTING.map(s => `${s.label} ${sit.filter(d => d.assise === s.key).length}`).join(' · '));

  // Notes
  const notes = days.filter(d => d.note && d.note.trim());
  if (notes.length) {
    L.push('', 'NOTES');
    for (const d of notes) L.push(`${frDateShort(d.date)} : ${d.note.trim().replace(/\s*\n\s*/g, ' ')}`);
  }
  return L.join('\n');
}
