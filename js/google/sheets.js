// Accès à la feuille Google Sheets (API REST, appels directs avec fetch).
// Avec le droit drive.file, l'appli ne voit QUE la feuille qu'elle a créée.
import { SHEET_TITLE, TAB_TITLE } from '../../config.js';
import { HEADERS, DATA_COL_INDEX } from '../text.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';

export class AuthError extends Error {}
export class NotFoundError extends Error {}

async function api(token, url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  if (res.status === 401) throw new AuthError('Connexion Google expirée');
  if (res.status === 404) throw new NotFoundError('Feuille introuvable');
  if (!res.ok) {
    let msg = 'Erreur Google ' + res.status;
    try { const j = await res.json(); if (j.error && j.error.message) msg += ' : ' + j.error.message; } catch { /* rien */ }
    if (res.status === 403 && /insufficient|scope/i.test(msg)) throw new AuthError(msg);
    throw new Error(msg);
  }
  return res.status === 204 ? null : res.json();
}

const range = (r) => encodeURIComponent(`'${TAB_TITLE}'!${r}`);

// Colonne n (0 = A) -> lettre(s)
export function colLetter(n) {
  let s = '';
  n += 1;
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
const LAST_COL = colLetter(HEADERS.length - 1);

// Retrouve une feuille créée auparavant par l'appli (ex. nouveau téléphone).
export async function findSheet(token) {
  const q = encodeURIComponent(`name = '${SHEET_TITLE.replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`);
  const r = await api(token, `${DRIVE}?q=${q}&orderBy=modifiedTime desc&fields=files(id,name)&pageSize=10`);
  return r.files && r.files.length ? r.files[0].id : null;
}

export async function createSheet(token) {
  const body = {
    properties: { title: SHEET_TITLE, locale: 'fr_FR', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris' },
    sheets: [{ properties: { title: TAB_TITLE, gridProperties: { frozenRowCount: 1 } } }],
  };
  const r = await api(token, SHEETS, { method: 'POST', body: JSON.stringify(body) });
  const id = r.spreadsheetId;
  const sheetId = r.sheets[0].properties.sheetId;
  await writeAll(token, id, []);
  // Mise en forme : en-tête en gras, colonnes C-D larges et à la ligne, colonne technique masquée.
  await api(token, `${SHEETS}/${id}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({ requests: [
      { repeatCell: { range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColor: { red: 0.89, green: 0.93, blue: 0.97 }, wrapStrategy: 'WRAP' } },
        fields: 'userEnteredFormat(textFormat,backgroundColor,wrapStrategy)' } },
      { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 2 }, properties: { pixelSize: 95 }, fields: 'pixelSize' } },
      { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 2, endIndex: 4 }, properties: { pixelSize: 380 }, fields: 'pixelSize' } },
      { repeatCell: { range: { sheetId, startRowIndex: 1, startColumnIndex: 2, endColumnIndex: 4 },
        cell: { userEnteredFormat: { wrapStrategy: 'WRAP', verticalAlignment: 'TOP' } }, fields: 'userEnteredFormat(wrapStrategy,verticalAlignment)' } },
      { updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: DATA_COL_INDEX, endIndex: DATA_COL_INDEX + 1 }, properties: { hiddenByUser: true }, fields: 'hiddenByUser' } },
    ] }),
  });
  return id;
}

// Lit toutes les lignes (sans l'en-tête).
export async function readAll(token, id) {
  const r = await api(token, `${SHEETS}/${id}/values/${range(`A2:${LAST_COL}`)}?valueRenderOption=UNFORMATTED_VALUE`);
  return (r.values || []).map(row => { const a = row.slice(); while (a.length < HEADERS.length) a.push(''); return a; });
}

// Réécrit la feuille entière (en-tête + lignes triées) et efface ce qui dépasse.
// Mode RAW : rien n'est interprété (pas de formule, dates gardées en texte jj/mm/aaaa).
export async function writeAll(token, id, rows) {
  const values = [HEADERS, ...rows].map(r => r.map(c => (c === null || c === undefined ? '' : c)));
  await api(token, `${SHEETS}/${id}/values/${range(`A1:${LAST_COL}${values.length}`)}?valueInputOption=RAW`, {
    method: 'PUT', body: JSON.stringify({ values }),
  });
  await api(token, `${SHEETS}/${id}/values/${range(`A${values.length + 1}:${LAST_COL}`)}:clear`, { method: 'POST', body: '{}' });
}

export function sheetUrl(id) { return `https://docs.google.com/spreadsheets/d/${id}/edit`; }
