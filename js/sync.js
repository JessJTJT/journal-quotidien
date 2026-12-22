// Synchronisation téléphone <-> Google Sheets.
// Règles : une ligne par date (jamais de doublon), la modification la plus récente gagne,
// et tout reste enregistré sur le téléphone même si l'envoi échoue.
import { getAllDays, getDay, putDay, getPendingDays, getKV, setKV, getSettings } from './db.js';
import { normalizeDay, parseFrDate } from './model.js';
import { dayToRow, DATA_COL_INDEX } from './text.js';
import {
  isConfigured, loadToken, hasValidToken, getAccessToken, requestToken, invalidateToken,
  wasEverConnected, preloadGis, rememberAccount,
} from './google/auth.js';
import { findSheet, createSheet, readAll, writeAll, AuthError, NotFoundError } from './google/sheets.js';

// status : local (pas de Google) | disconnected | ok | syncing | offline | reconnect | error
const listeners = new Set();
let state = { status: 'local', pending: 0, message: '', lastSync: null };

export function onSyncState(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); }
function emit(patch) { state = { ...state, ...patch }; listeners.forEach(fn => fn(state)); }
export function getSyncState() { return state; }

let timer = null;
let running = null;

// Appelé après chaque enregistrement local : synchro quelques secondes plus tard.
export async function notifyChange() {
  const pending = (await getPendingDays()).length;
  emit({ pending });
  clearTimeout(timer);
  timer = setTimeout(() => syncNow().catch(() => {}), 4000);
}

export async function initSync() {
  await loadToken();
  const pending = (await getPendingDays()).length;
  const lastSync = await getKV('lastSync');
  emit({ pending, lastSync });
  if (!isConfigured()) { emit({ status: 'local' }); return; }
  preloadGis();
  if (!(await wasEverConnected())) { emit({ status: 'disconnected' }); return; }
  window.addEventListener('online', () => syncNow().catch(() => {}));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncNow().catch(() => {});
  });
  syncNow().catch(() => {});
}

// fromTap=true : déclenché par un appui -> on peut ouvrir la fenêtre Google si besoin.
export async function syncNow({ fromTap = false } = {}) {
  if (!isConfigured()) { emit({ status: 'local' }); return; }
  if (running) return running;
  running = (async () => {
    try {
      if (!hasValidToken()) {
        if (!fromTap) {
          emit({ status: (await wasEverConnected()) ? 'reconnect' : 'disconnected', message: 'Connexion Google à renouveler' });
          return;
        }
        try {
          await requestToken();
        } catch (err) {
          // Renouvellement impossible (fenêtre fermée, bloquée, pas de réseau…) : bouton « Se reconnecter »
          emit({ status: 'reconnect', manual: true, message: err.message || 'Connexion Google à renouveler' });
          throw err;
        }
        if (!(await getKV('gconnected'))) return;
        // premier branchement : écouter le réseau et le retour au premier plan
        window.addEventListener('online', () => syncNow().catch(() => {}));
      }
      if (!navigator.onLine) { emit({ status: 'offline', message: 'Pas de réseau : envoi dès le retour du réseau' }); return; }
      emit({ status: 'syncing', message: '', manual: false });
      await rememberAccount();
      await doSync();
      const lastSync = new Date().toISOString();
      await setKV('lastSync', lastSync);
      emit({ status: 'ok', message: '', lastSync, pending: (await getPendingDays()).length });
    } catch (e) {
      console.warn('Synchro :', e);
      if (state.status === 'reconnect' && state.manual) {
        // déjà signalé ci-dessus
      } else if (e instanceof AuthError) {
        await invalidateToken();
        emit({ status: 'reconnect', message: 'Connexion Google expirée' });
      } else if (e instanceof TypeError || !navigator.onLine) {
        emit({ status: 'offline', message: 'Pas de réseau : envoi dès le retour du réseau' });
      } else {
        emit({ status: 'error', message: e.message || String(e) });
      }
      if (fromTap) throw e;
    } finally {
      emit({ pending: (await getPendingDays()).length });
    }
  })();
  try { return await running; } finally { running = null; }
}

async function getSheetId(token) {
  let id = await getKV('sheetId');
  if (id) return id;
  id = (await findSheet(token)) || (await createSheet(token));
  await setKV('sheetId', id);
  return id;
}

async function doSync(retry = true) {
  const token = getAccessToken();
  let id;
  try {
    id = await getSheetId(token);
    await mergeAndWrite(token, id);
  } catch (e) {
    if (e instanceof NotFoundError && retry) {
      // Feuille supprimée : on en retrouve une autre ou on en recrée une.
      await setKV('sheetId', null);
      return doSync(false);
    }
    throw e;
  }
}

async function mergeAndWrite(token, id) {
  const settings = await getSettings();
  const remoteRows = await readAll(token, id);

  // Lignes distantes, indexées par date. En cas de doublon, la plus récente gagne.
  const remote = new Map();
  const foreign = []; // lignes ajoutées à la main (sans données techniques) : conservées telles quelles
  for (const row of remoteRows) {
    let day = null;
    try { day = row[DATA_COL_INDEX] ? JSON.parse(row[DATA_COL_INDEX]) : null; } catch { day = null; }
    if (day && /^\d{4}-\d{2}-\d{2}$/.test(day.date)) {
      const prev = remote.get(day.date);
      if (!prev || (day.updatedAt || '') > (prev.day.updatedAt || '')) remote.set(day.date, { row, day });
    } else if (row.some(c => String(c).trim() !== '')) {
      foreign.push({ date: parseFrDate(row[0]) || '9999-99-99', row });
    }
  }

  const locals = (await getAllDays()).filter(d => d.updatedAt);
  const localMap = new Map(locals.map(d => [d.date, d]));
  const dates = new Set([...remote.keys(), ...localMap.keys()]);
  const out = [];
  const toMarkSynced = [];

  for (const date of dates) {
    const L = localMap.get(date);
    const R = remote.get(date);
    if (R && (!L || (R.day.updatedAt || '') > L.updatedAt)) {
      // La feuille a plus récent (autre appareil) : on met à jour le téléphone.
      const d = normalizeDay({ ...R.day, syncedAt: R.day.updatedAt }, settings);
      await putDay(d);
      out.push({ date, row: dayToRow(d) });
    } else if (L) {
      out.push({ date, row: dayToRow(L) });
      toMarkSynced.push(L);
    }
  }
  for (const f of foreign) out.push(f);
  out.sort((a, b) => a.date.localeCompare(b.date));
  const rows = out.map(o => o.row);

  // On n'écrit que si quelque chose a changé.
  const same = rows.length === remoteRows.length &&
    rows.every((r, i) => r.every((c, j) => String(c ?? '') === String(remoteRows[i][j] ?? '')));
  if (!same) await writeAll(token, id, rows);

  // Marquer comme synchronisé (sauf si la journée a été modifiée entre-temps).
  for (const L of toMarkSynced) {
    const cur = await getDay(L.date);
    if (cur && cur.updatedAt === L.updatedAt && cur.syncedAt !== L.updatedAt) {
      cur.syncedAt = L.updatedAt;
      await putDay(cur);
    }
  }
}

// Pour les Réglages : oublier la feuille actuelle (la prochaine synchro en créera/retrouvera une).
export async function forgetSheet({ createNew = false } = {}) {
  await setKV('sheetId', null);
  const all = await getAllDays();
  for (const d of all) if (d.syncedAt) { d.syncedAt = null; await putDay(d); }
  if (createNew && hasValidToken()) {
    const id = await createSheet(getAccessToken());
    await setKV('sheetId', id);
  }
  emit({ pending: (await getPendingDays()).length });
}
