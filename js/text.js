// Génération des textes (colonnes C et D) et de la ligne complète de la feuille.
import {
  ALL_ZONES, ALL_PAIN_TYPES, ALL_TRIGGERS, SITTING, POSITIONS, NIGHT_MOMENTS,
  frDate, frWeekday,
} from './model.js';

const byKey = (list) => Object.fromEntries(list.map(x => [x.key, x]));
const Z = byKey(ALL_ZONES), T = byKey(ALL_PAIN_TYPES), TR = byKey(ALL_TRIGGERS),
  S = byKey(SITTING), P = byKey(POSITIONS), M = byKey(NIGHT_MOMENTS);

const num = (n) => String(n).replace('.', ',');
const has = (v) => v !== null && v !== undefined && v !== '';
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

// Zones cochées (avec côté) + zone « autre » en texte libre
export function zonesText(zones, autre = '') {
  const list = Object.entries(zones || {})
    .filter(([, side]) => side)
    .map(([k, side]) => `${Z[k] ? Z[k].short : k} ${side}`);
  if (autre && autre.trim()) list.push(autre.trim());
  return list.join(', ');
}
const listText = (keys, dict) => (keys || []).map(k => dict[k] ? lower(dict[k].label) : k).join(', ');
const positionsPhrase = (keys) => keys.map(k => P[k] ? P[k].phrase : k).join(' et ');
const positionsLabel = (keys) => keys.map(k => P[k] ? P[k].label : k).join(', ');
// Types cochés + type « autre » en texte libre
export function typesText(p) {
  const t = listText(p.types, T);
  const a = (p.typeAutre || '').trim();
  return [t, a].filter(Boolean).join(', ');
}

export function activityText(a) {
  let s = a.type || 'Activité';
  const bits = [];
  if (has(a.duree)) bits.push(`${num(a.duree)} min`);
  if (has(a.distance)) bits.push(`${num(a.distance)} km`);
  if (has(a.puissance)) bits.push(`${num(a.puissance)} W`);
  if (bits.length) s += ' ' + bits.join(', ');
  if (a.detail && a.detail.trim()) s += ` (${a.detail.trim()})`;
  return s;
}

// Colonne C : Activité(s) et durée / distance
export function textC(d) {
  const parts = d.activites.map(activityText);
  const k = d.kine;
  const kb = [];
  if (k.etirements > 0) kb.push(`${k.etirements} étirement${k.etirements > 1 ? 's' : ''}`);
  if (k.exercices > 0) kb.push(`${k.exercices} exercice${k.exercices > 1 ? 's' : ''}${k.exerciceType ? ` (${k.exerciceType})` : ''}`);
  if (kb.length) parts.push('Kiné : ' + kb.join(', '));
  if (d.assise) parts.push(`Assise : ${lower(S[d.assise].label)}`);
  return parts.join(' ; ');
}

function painBlock(label, p, extra = []) {
  const z = zonesText(p.zones, p.zoneAutre);
  const types = typesText(p);
  if (p.niveau === 0 && !z && !types) return `${label} RAS`;
  let s = label;
  if (has(p.niveau)) s += ` ${p.niveau}/10`;
  if (z) s += ` ${z}`;
  if (types) s += ` (${types})`;
  const more = extra.filter(Boolean);
  if (more.length) s += ', ' + more.join(', ');
  return s === label ? '' : s;
}

// Colonne D : Douleur / gêne notée
export function textD(d) {
  const parts = [];
  const j = d.jour;
  const trig = (j.declencheurs || []).map(k => {
    if (k === 'marche' && has(j.marcheMin)) return `marche dès ${j.marcheMin} min`;
    return TR[k] ? lower(TR[k].label) : k;
  }).join(', ');
  const jb = painBlock('Jour', j, [trig]);
  if (jb) parts.push(jb);

  for (const a of d.activites) {
    const g = [];
    if (has(a.genePendant)) g.push(`gêne ${a.genePendant}/10 pendant`);
    if (has(a.geneApres)) g.push(`${g.length ? '' : 'gêne '}${a.geneApres}/10 après`);
    if (g.length) parts.push(`${a.type} : ${g.join(', ')}`);
  }

  const n = d.nuit;
  const nx = [];
  if (n.pire.length) nx.push(`pire ${positionsPhrase(n.pire)}`);
  if (n.moins.length) nx.push(`moins ${positionsPhrase(n.moins)}`);
  if (n.moments && n.moments.length) nx.push(listText(n.moments, M));
  if (has(n.reveils)) nx.push(`${n.reveils} réveil${n.reveils > 1 ? 's' : ''}`);
  if (has(n.sommeil)) nx.push(`sommeil ${n.sommeil}/10`);
  const nb = painBlock('nuit', n, nx);
  if (nb) parts.push(nb);

  if (d.antidouleur.pris === true) parts.push('antidouleur' + (d.antidouleur.nom ? ` : ${d.antidouleur.nom}` : ''));
  if (d.note && d.note.trim()) parts.push(d.note.trim());
  return capital(parts.join(' ; '));
}

// ---------- Ligne complète (feuille Google + CSV) ----------
export const HEADERS = [
  'Date', 'Jour', 'Activité(s) et durée / distance', 'Douleur / gêne notée',
  'Activités (détail)', 'Durée totale activité (min)', 'Distance totale (km)',
  'Gêne max pendant (0-10)', 'Gêne max après (0-10)',
  'Kiné fait', 'Étirements faits', 'Objectif étirements', 'Exercices faits', 'Objectif exercices', 'Type d\'exercice',
  'Temps assis',
  'Douleur jour (0-10)', 'Zones jour', 'Types jour', 'Déclencheurs jour', 'Marche dès (min)',
  'Douleur nuit (0-10)', 'Sommeil (0-10)', 'Réveils (douleur)', 'Position la pire', 'Position la moins douloureuse',
  'Zones nuit', 'Types nuit', 'Moment nuit',
  'Antidouleur', 'Nom antidouleur', 'Note', 'Dernière modification', 'Données (ne pas modifier)',
];
export const DATA_COL_INDEX = HEADERS.length - 1;

const v = (x) => (x === null || x === undefined ? '' : x);
const maxOf = (arr) => { const f = arr.filter(has); return f.length ? Math.max(...f) : ''; };

export function dayToRow(d) {
  const acts = d.activites;
  const dureeTot = acts.reduce((s, a) => s + (Number(a.duree) || 0), 0);
  const distTot = acts.reduce((s, a) => s + (Number(a.distance) || 0), 0);
  const k = d.kine;
  const kineFait = k.etirements > 0 || k.exercices > 0;
  const { syncedAt, ...data } = d; // syncedAt est propre à chaque appareil
  return [
    frDate(d.date), capital(frWeekday(d.date)), textC(d), textD(d),
    acts.map(activityText).join(' | '), dureeTot || '', distTot ? Math.round(distTot * 100) / 100 : '',
    maxOf(acts.map(a => a.genePendant)), maxOf(acts.map(a => a.geneApres)),
    kineFait ? 'oui' : 'non', k.etirements, k.etirementsObj, k.exercices, k.exercicesObj, k.exerciceType,
    d.assise ? S[d.assise].label : '',
    v(d.jour.niveau), zonesText(d.jour.zones, d.jour.zoneAutre), typesText(d.jour), listText(d.jour.declencheurs, TR), v(d.jour.marcheMin),
    v(d.nuit.niveau), v(d.nuit.sommeil), v(d.nuit.reveils),
    positionsLabel(d.nuit.pire), positionsLabel(d.nuit.moins),
    zonesText(d.nuit.zones, d.nuit.zoneAutre), typesText(d.nuit), listText(d.nuit.moments, M),
    d.antidouleur.pris === true ? 'oui' : d.antidouleur.pris === false ? 'non' : '', d.antidouleur.nom,
    d.note, d.updatedAt || '', JSON.stringify(data),
  ];
}

function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
