// Point d'entrée : navigation entre les écrans, indicateur de synchro, service worker.
import { renderToday, flushSave } from './screens/today.js';
import { renderHistory } from './screens/history.js';
import { renderCharts } from './screens/charts.js';
import { renderSettings } from './screens/settings.js';
import { initSync, onSyncState, syncNow, getSyncState } from './sync.js';
import { requestPersistence } from './db.js';
import { h, icon, toast } from './ui.js';

const view = document.getElementById('view');
const navLinks = document.querySelectorAll('.nav a');

// #jour, #jour/2026-12-15, #jour/2026-12-15?ouvrir=nuit, #historique, #courbes, #reglages
function parseHash() {
  const raw = location.hash.replace(/^#/, '') || 'jour';
  const [path, query = ''] = raw.split('?');
  const [screen, arg] = path.split('/');
  const params = new URLSearchParams(query);
  return { screen, arg, params };
}

let rendering = Promise.resolve();
async function route() {
  await flushSave();
  const { screen, arg, params } = parseHash();
  navLinks.forEach(a => a.classList.toggle('on', a.dataset.screen === screen));
  window.scrollTo(0, 0);
  try {
    if (screen === 'historique') await renderHistory(view);
    else if (screen === 'courbes') await renderCharts(view, { arg });
    else if (screen === 'reglages') await renderSettings(view);
    else {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(arg || '') ? arg : undefined;
      await renderToday(view, { date, open: params.get('ouvrir') });
    }
  } catch (e) {
    console.error(e);
    view.replaceChildren(h('p.empty', "Une erreur est survenue à l'affichage. Vos données enregistrées ne sont pas perdues."));
  }
}
window.addEventListener('hashchange', () => { rendering = rendering.then(route); });

// Indicateur de synchro (en-tête)
const syncEl = document.getElementById('sync');
onSyncState(st => {
  let cls = 'local', label = 'Sur ce téléphone', ico = 'check';
  if (st.status === 'disconnected') { cls = 'wait'; label = 'Se connecter à Google'; ico = 'cloud'; }
  else if (st.status === 'syncing') { cls = 'wait'; label = 'Synchro…'; ico = 'cloud'; }
  else if (st.status === 'ok' && !st.pending) { cls = 'ok'; label = 'À jour'; ico = 'cloud'; }
  else if (st.status === 'error') { cls = 'err'; label = 'Erreur de synchro'; ico = 'alert'; }
  else if (st.status === 'reconnect' && st.manual) { cls = 'err'; label = 'Se reconnecter'; ico = 'alert'; }
  else if (st.status === 'reconnect') { cls = 'wait'; label = st.pending ? `${st.pending} en attente` : 'Synchro en pause'; ico = 'cloud'; }
  else if (st.pending && st.status !== 'local') { cls = 'wait'; label = `${st.pending} en attente`; ico = 'cloud'; }
  syncEl.className = 'sync ' + cls;
  syncEl.replaceChildren(icon(ico), h('span', label));
  syncEl.title = st.message || label;
  syncEl.dataset.status = st.status;
});
// Un appui sur l'indicateur relance la synchro (et renouvelle la connexion Google si besoin).
syncEl.addEventListener('click', async () => {
  const s = syncEl.dataset.status;
  if (s === 'local') { location.hash = '#reglages'; return; }
  try { await syncNow({ fromTap: true }); }
  catch (e) { toast(e.message || 'Synchro impossible'); }
});

// Renouvellement automatique de la connexion Google : Chrome n'autorise la fenêtre Google
// qu'après un appui. On profite donc du premier appui n'importe où dans l'appli
// (une seule tentative à chaque ouverture ou retour au premier plan).
let autoRenewTried = false;
document.addEventListener('click', (e) => {
  const st = getSyncState();
  if (autoRenewTried || st.status !== 'reconnect' || st.manual || !navigator.onLine) return;
  if (e.target.closest && e.target.closest('#sync')) return; // la pastille gère elle-même
  autoRenewTried = true;
  syncNow({ fromTap: true }).catch(() => {});
}, true);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') autoRenewTried = false; });

// Ne rien perdre si l'appli passe en arrière-plan ou se ferme
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
window.addEventListener('pagehide', () => { flushSave(); });

// Service worker (hors ligne) + proposition de mise à jour
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const offer = (w) => {
      const bar = h('div.update', 'Nouvelle version disponible',
        h('button.btn', { type: 'button', onclick: () => w.postMessage('skipWaiting') }, 'Mettre à jour'));
      document.body.append(bar);
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
  }).catch(e => console.warn('Service worker non enregistré', e));
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return; reloaded = true; location.reload();
  });
}

requestPersistence();
initSync();
rendering = route();
