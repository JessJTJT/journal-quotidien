// Structure d'une journée et listes de choix.
// Aucune donnée réelle ici : uniquement des libellés.

export const ACTIVITY_TYPES = ['Freeletics', 'Marche', 'Vélo', 'Course à pied', 'Natation', 'Autre'];
export const POWER_TYPES = ['Vélo', 'Home trainer'];

// key : identifiant stable ; label : libellé affiché ; short : libellé dans le texte généré
// Liste affichée (dans l'ordre voulu). « Autre » se saisit en texte libre à part.
export const ZONES = [
  { key: 'piriforme', label: 'Piriforme', short: 'piriforme' },
  { key: 'bas_dos', label: 'Bas du dos', short: 'bas du dos' },
  { key: 'bassin', label: 'Bassin', short: 'bassin' },
  { key: 'jambe_ext', label: 'Jambe externe', short: 'jambe externe' },
  { key: 'jambe_int', label: 'Jambe intérieure', short: 'jambe intérieure' },
  { key: 'cuisse_ext', label: 'Cuisse externe', short: 'cuisse externe' },
  { key: 'genou_ext_bas', label: 'Genou ext. bas', short: 'genou externe bas' },
  { key: 'genou_ext_milieu', label: 'Genou ext. milieu', short: 'genou externe milieu' },
  { key: 'genou_ext_haut', label: 'Genou ext. haut', short: 'genou externe haut' },
];
// Anciennes zones : plus proposées, mais encore lisibles dans les journées déjà saisies.
const LEGACY_ZONES = [
  { key: 'genou_ext_avant', label: 'Genou ext. avant', short: 'genou externe avant' },
  { key: 'cuisse', label: 'Cuisse', short: 'cuisse' },
  { key: 'tibia', label: 'Tibia', short: 'tibia' },
  { key: 'cheville', label: 'Cheville', short: 'cheville' },
  { key: 'fesse', label: 'Fesse', short: 'fesse' },
  { key: 'ventre', label: 'Ventre', short: 'ventre' },
  { key: 'autre', label: 'Autre', short: 'autre zone' },
];
export const ALL_ZONES = [...ZONES, ...LEGACY_ZONES];

export const PAIN_TYPES = [
  { key: 'gene', label: 'Gêne' },
  { key: 'douleur', label: 'Douleur' },
  { key: 'fourmillements', label: 'Fourmillements' },
  { key: 'jambe_coupee', label: 'Jambe coupée' },
];
export const ALL_PAIN_TYPES = [...PAIN_TYPES,
  { key: 'tiraillement', label: 'Tiraillement' },
  { key: 'courant', label: 'Sensation de courant' },
  { key: 'faiblesse', label: 'Faiblesse' },
];

export const TRIGGERS = [
  { key: 'pendant_effort', label: "Pendant l'effort" },
  { key: 'apres_effort', label: "Après l'effort" },
  { key: 'assise', label: 'Assise prolongée' },
  { key: 'marche', label: 'Marche' },
  { key: 'debout', label: 'Debout' },
  { key: 'allongee', label: 'Allongée' },
];
export const ALL_TRIGGERS = [...TRIGGERS, { key: 'reveil', label: 'Au réveil' }];

export const SITTING = [
  { key: 'peu', label: 'Peu' },
  { key: 'moyen', label: 'Moyen' },
  { key: 'beaucoup', label: 'Beaucoup' },
];

export const POSITIONS = [
  { key: 'dos', label: 'Dos', phrase: 'sur le dos' },
  { key: 'cote_g', label: 'Côté gauche', phrase: 'sur le côté gauche' },
  { key: 'cote_d', label: 'Côté droit', phrase: 'sur le côté droit' },
  { key: 'ventre', label: 'Ventre', phrase: 'sur le ventre' },
];

export const NIGHT_MOMENTS = [
  { key: 'coucher', label: 'Coucher' },
  { key: 'milieu', label: 'Milieu de nuit' },
  { key: 'fin', label: 'Fin de nuit' },
];

// ---------- Code couleur : 0 vert foncé, 1 vert clair, 2 jaune, 3 orange, 4 rouge ----------
const noVal = (v) => v === null || v === undefined || v === '';
// Douleur / gêne : plus c'est haut, plus c'est rouge.
export function painLevel(v) {
  return noVal(v) ? null : v <= 0 ? 0 : v <= 2 ? 1 : v <= 4 ? 2 : v <= 6 ? 3 : 4;
}
// Qualité du sommeil : code inversé, rouge à 0 et vert à partir de 8.
export function sleepLevel(v) {
  return noVal(v) ? null : v >= 9 ? 0 : v >= 8 ? 1 : v >= 6 ? 2 : v >= 3 ? 3 : 4;
}
export const PAIN_LEGEND = ['RAS', '1-2', '3-4', '5-6', '7-10'];

// Cycle d'un appui sur une zone : absente -> D -> G -> D+G -> absente
export const SIDE_CYCLE = [null, 'D', 'G', 'D+G'];

export const DEFAULT_SETTINGS = {
  stretchGoal: 10,
  exerciseGoal: 3,
  lastExerciseType: '',
  markers: [
    { date: '2026-11-06', label: 'Infiltration' },
  ],
};

export function emptyActivity(type = 'Vélo') {
  return { type, duree: null, distance: null, puissance: null, detail: '', genePendant: null, geneApres: null };
}

export function emptyDay(date, settings = DEFAULT_SETTINGS) {
  return {
    date,               // AAAA-MM-JJ (clé unique)
    updatedAt: null,    // horodatage ISO de la dernière modification
    syncedAt: null,     // horodatage ISO de la dernière synchro réussie
    kine: {
      etirements: 0,
      etirementsObj: settings.stretchGoal,
      exercices: 0,
      exercicesObj: settings.exerciseGoal,
      exerciceType: settings.lastExerciseType || '',
    },
    activites: [],
    assise: null,
    jour: { niveau: null, zones: {}, zoneAutre: '', types: [], typeAutre: '', declencheurs: [], marcheMin: null },
    nuit: { niveau: null, sommeil: null, reveils: null, pire: [], moins: [], zones: {}, zoneAutre: '', types: [], typeAutre: '', moments: [] },
    antidouleur: { pris: null, nom: '' },
    note: '',
  };
}

// Positions : liste (choix multiple). Les anciennes journées contiennent une seule valeur ou null.
const toList = (x) => Array.isArray(x) ? x : x ? [x] : [];

// Complète un objet partiel (ancienne version, import) avec les champs manquants.
export function normalizeDay(d, settings) {
  const base = emptyDay(d.date, settings);
  return {
    ...base, ...d,
    kine: { ...base.kine, ...(d.kine || {}) },
    jour: { ...base.jour, ...(d.jour || {}) },
    nuit: { ...base.nuit, ...(d.nuit || {}), pire: toList(d.nuit && d.nuit.pire), moins: toList(d.nuit && d.nuit.moins) },
    antidouleur: { ...base.antidouleur, ...(d.antidouleur || {}) },
    activites: Array.isArray(d.activites) ? d.activites.map(a => ({ ...emptyActivity(a.type), ...a })) : [],
  };
}

// Une journée est-elle « vide » (rien de saisi) ?
export function isEmptyDay(d) {
  return !d.updatedAt;
}

export function nightFilled(d) {
  const n = d.nuit;
  return n.niveau !== null || n.sommeil !== null || n.reveils !== null || n.pire.length > 0 || n.moins.length > 0;
}

// ---------- Dates ----------
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const JOURS_COURTS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

export function todayISO() {
  return toISO(new Date());
}
export function toISO(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const j = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${j}`;
}
export function fromISO(iso) {
  const [y, m, j] = iso.split('-').map(Number);
  return new Date(y, m - 1, j, 12); // midi : évite les soucis d'heure d'été
}
export function addDays(iso, n) {
  const dt = fromISO(iso);
  dt.setDate(dt.getDate() + n);
  return toISO(dt);
}
export function frDate(iso) {           // 18/12/2026
  const [y, m, j] = iso.split('-');
  return `${j}/${m}/${y}`;
}
export function frDateShort(iso) {      // 18/12
  const [, m, j] = iso.split('-');
  return `${j}/${m}`;
}
export function frWeekday(iso) {        // vendredi
  return JOURS[fromISO(iso).getDay()];
}
export function frWeekdayShort(iso) {   // ven.
  return JOURS_COURTS[fromISO(iso).getDay()];
}
// « Nuit du ven au sam » pour la nuit qui suit le jour iso
export function nightLabel(iso) {
  const short = (d) => JOURS_COURTS[fromISO(d).getDay()].replace('.', '');
  return `Nuit du ${short(iso)} au ${short(addDays(iso, 1))}`;
}
export function parseFrDate(s) {        // 18/12/2026 -> 2026-12-18
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s).trim());
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}
