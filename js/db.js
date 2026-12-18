// Stockage local (IndexedDB) : la source de vérité sur le téléphone.
import { DEFAULT_SETTINGS, normalizeDay } from './model.js';

const DB_NAME = 'journal-quotidien';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('days')) db.createObjectStore('days', { keyPath: 'date' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then(r => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

function reqP(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ---------- Réglages ----------
let settingsCache = null;

export async function getSettings() {
  if (settingsCache) return settingsCache;
  const s = await tx('kv', 'readonly', st => reqP(st.get('settings')));
  settingsCache = { ...DEFAULT_SETTINGS, ...(s || {}) };
  return settingsCache;
}

export async function saveSettings(patch) {
  const s = { ...(await getSettings()), ...patch };
  settingsCache = s;
  await tx('kv', 'readwrite', st => st.put(s, 'settings'));
  return s;
}

export async function getKV(key) {
  return tx('kv', 'readonly', st => reqP(st.get(key)));
}
export async function setKV(key, value) {
  return tx('kv', 'readwrite', st => st.put(value, key));
}

// ---------- Journées ----------
export async function getDay(date) {
  const d = await tx('days', 'readonly', st => reqP(st.get(date)));
  return d ? normalizeDay(d, await getSettings()) : null;
}

export async function putDay(day) {
  await tx('days', 'readwrite', st => st.put(day));
  return day;
}

export async function getAllDays() {
  const all = await tx('days', 'readonly', st => reqP(st.getAll()));
  const settings = await getSettings();
  return all.map(d => normalizeDay(d, settings)).sort((a, b) => b.date.localeCompare(a.date));
}

// Journées modifiées depuis leur dernière synchro
export async function getPendingDays() {
  const all = await getAllDays();
  return all.filter(d => d.updatedAt && (!d.syncedAt || d.updatedAt > d.syncedAt));
}

// Efface toutes les données de cet appareil (journées, réglages, connexion).
export async function clearAll() {
  await tx('days', 'readwrite', st => st.clear());
  await tx('kv', 'readwrite', st => st.clear());
  settingsCache = null;
}

// Demande au navigateur de ne pas effacer nos données en cas de manque de place.
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch { /* ignoré */ }
  return false;
}
