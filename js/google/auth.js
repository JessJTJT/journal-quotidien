// Connexion Google (Google Identity Services, modèle « jeton »).
// Droit demandé : uniquement drive.file = les fichiers créés par cette appli, rien d'autre du Drive.
import { GOOGLE_CLIENT_ID } from '../../config.js';
import { getKV, setKV } from '../db.js';

export const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_URL = 'https://accounts.google.com/gsi/client';

let token = null;          // { access_token, expires_at }
let gisPromise = null;
let tokenClient = null;
let pending = null;        // { resolve, reject } de la demande en cours

export function isConfigured() { return !!GOOGLE_CLIENT_ID; }

// Le jeton (valable ~1 h) est gardé localement pour ne pas redemander à chaque ouverture.
export async function loadToken() {
  token = (await getKV('gtoken')) || null;
  return token;
}
export function hasValidToken() {
  return !!(token && token.expires_at - 60_000 > Date.now());
}
export function getAccessToken() { return hasValidToken() ? token.access_token : null; }
export async function wasEverConnected() { return !!(await getKV('gconnected')); }

// Adresse du compte Google utilisé : gardée uniquement sur cet appareil, jamais dans le code (public).
export async function getAccount() { return (await getKV('gaccount')) || ''; }

// Une fois par jeton : demande à Google Drive à quel compte il appartient (droit drive.file suffisant).
// Sans effet sur la synchro en cas d'échec.
export async function rememberAccount() {
  const t = token;
  if (!t || t.email) return;
  try {
    const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
      headers: { Authorization: 'Bearer ' + t.access_token },
    });
    if (!res.ok) return;
    const { user } = await res.json();
    if (!user || !user.emailAddress || token !== t) return; // déconnexion entre-temps
    t.email = user.emailAddress;
    await setKV('gtoken', t);
    await setKV('gaccount', t.email);
  } catch { /* réessayé à la prochaine synchro */ }
}

function loadGis() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_URL; s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisPromise = null; reject(new Error('Impossible de joindre Google (pas de réseau ?)')); };
    document.head.append(s);
  });
  return gisPromise;
}

// Précharge la bibliothèque Google : la demande de jeton doit ensuite partir
// immédiatement après un appui (sinon le navigateur bloque la fenêtre).
export function preloadGis() {
  if (isConfigured() && navigator.onLine) loadGis().then(initClient).catch(() => {});
}

function initClient() {
  if (tokenClient) return;
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: SCOPE,
    callback: async (resp) => {
      const p = pending; pending = null;
      if (resp.error || !resp.access_token) {
        p && p.reject(new Error(resp.error_description || resp.error || 'Connexion refusée'));
        return;
      }
      if (!google.accounts.oauth2.hasGrantedAllScopes(resp, SCOPE)) {
        p && p.reject(new Error("L'accès aux fichiers créés par l'appli n'a pas été coché."));
        return;
      }
      token = { access_token: resp.access_token, expires_at: Date.now() + (Number(resp.expires_in) || 3600) * 1000 };
      await setKV('gtoken', token);
      await setKV('gconnected', true);
      p && p.resolve(token.access_token);
    },
    error_callback: (err) => {
      const p = pending; pending = null;
      const msg = err && err.type === 'popup_closed' ? 'Fenêtre Google fermée'
        : err && err.type === 'popup_failed_to_open' ? 'La fenêtre Google a été bloquée'
        : 'Connexion interrompue';
      p && p.reject(new Error(msg));
    },
  });
}

// À appeler depuis un appui de l'utilisatrice.
// interactive=false : pas d'écran de choix si l'accès a déjà été donné (la fenêtre s'ouvre et se referme seule).
export async function requestToken({ interactive = false } = {}) {
  if (!isConfigured()) throw new Error("L'identifiant client Google n'est pas encore renseigné (config.js).");
  const account = await getAccount();
  await loadGis();
  initClient();
  if (pending) pending.reject(new Error('Demande remplacée'));
  return new Promise((resolve, reject) => {
    pending = { resolve, reject };
    // login_hint : indique à Google le compte déjà utilisé, pour ne plus avoir à le choisir.
    tokenClient.requestAccessToken({ prompt: interactive ? 'consent' : '', ...(account ? { login_hint: account } : {}) });
  });
}

export async function signOut() {
  const t = token && token.access_token;
  token = null;
  await setKV('gtoken', null);
  await setKV('gconnected', false);
  await setKV('gaccount', null); // permet de choisir un autre compte
  if (t) {
    try { await loadGis(); google.accounts.oauth2.revoke(t, () => {}); } catch { /* hors ligne : ignoré */ }
  }
}

export async function invalidateToken() {
  token = null;
  await setKV('gtoken', null);
}
