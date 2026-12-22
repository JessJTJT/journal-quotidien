// Réglages : objectifs, repères des courbes, Google (étape 2), sauvegardes, à propos.
import { getSettings, saveSettings, getAllDays } from '../db.js';
import { exportCSV, exportJSON, importJSON } from '../export.js';
import { notifyChange, onSyncState, syncNow, forgetSheet } from '../sync.js';
import { isConfigured, wasEverConnected, signOut, getAccount } from '../google/auth.js';
import { sheetUrl } from '../google/sheets.js';
import { getKV, clearAll } from '../db.js';
import { SHEET_TITLE } from '../../config.js';
import { frDate } from '../model.js';
import { h, icon, toast } from '../ui.js';
import { APP_VERSION } from '../version.js';

const STATUS_TEXT = {
  local: 'Non configurée',
  disconnected: 'Non connectée',
  syncing: 'Synchronisation en cours…',
  ok: 'À jour',
  offline: 'Pas de réseau : envoi au retour du réseau',
  reconnect: 'Connexion à renouveler',
  error: 'Erreur',
};

// Carte « Google Sheets » : se met à jour toute seule pendant la synchro.
async function googleCard() {
  const card = h('section.card');
  const paint = async (st) => {
    if (!isConfigured()) {
      card.replaceChildren(h('h2', 'Google Sheets'),
        h('p.muted', "L'identifiant client Google n'est pas encore renseigné dans config.js (voir le guide GUIDE-GOOGLE.md). Vos saisies restent enregistrées sur ce téléphone."));
      return;
    }
    const connected = await wasEverConnected();
    const sheetId = await getKV('sheetId');
    const account = await getAccount();
    const tap = (fn) => async () => { try { await fn(); } catch (e) { toast(e.message || 'Action impossible'); } };
    const kids = [h('h2', 'Google Sheets'),
      h('div.set-row', h('span', 'État'), h('b', STATUS_TEXT[st.status] || st.status)),
      connected && account ? h('div.set-row', h('span', 'Compte utilisé'), h('span.account', account)) : null,
      st.message && st.status !== 'ok' ? h('p.hint', st.message) : null,
      h('div.set-row', h('span', "Journées en attente d'envoi"), h('b', String(st.pending))),
      st.lastSync ? h('div.set-row', h('span', 'Dernière synchro'), h('span', new Date(st.lastSync).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }))) : null,
    ];
    if (sheetId) kids.push(h('p', 'Feuille : ', h('a', { href: sheetUrl(sheetId), target: '_blank', rel: 'noopener' }, SHEET_TITLE)));
    const btns = h('div.btn-col');
    if (!connected) {
      btns.append(h('button.btn', { type: 'button', onclick: tap(() => syncNow({ fromTap: true })) }, 'Se connecter à Google'));
      kids.push(h('p.hint', "L'appli demandera uniquement l'accès aux fichiers qu'elle crée elle-même. Elle ne voit pas le reste de votre Drive."));
    } else {
      btns.append(
        h('button.btn', { type: 'button', onclick: tap(() => syncNow({ fromTap: true })) }, st.status === 'reconnect' ? 'Se reconnecter' : 'Synchroniser maintenant'),
        h('button.btn', { type: 'button', onclick: tap(async () => {
          if (!confirm('Utiliser une NOUVELLE feuille ? Toutes les journées de ce téléphone y seront recopiées. L\'ancienne feuille reste dans votre Drive.')) return;
          await syncNow({ fromTap: true });          // s'assure que la connexion est valide
          await forgetSheet({ createNew: true });    // crée la nouvelle feuille
          await syncNow({ fromTap: true });          // y recopie toutes les journées
          toast('Nouvelle feuille prête');
        }) }, 'Utiliser une nouvelle feuille'),
        h('button.btn', { type: 'button', onclick: tap(async () => {
          if (!confirm('Se déconnecter de Google ? Vos saisies restent sur ce téléphone.')) return;
          await signOut();
          location.reload();
        }) }, 'Se déconnecter de Google'));
    }
    if (connected && account) btns.append(h('p.hint', 'Pour utiliser un autre compte Google, déconnectez-vous puis reconnectez-vous.'));
    kids.push(btns);
    card.replaceChildren(...kids.filter(Boolean));
  };
  const off = onSyncState(st => {
    if (!card.isConnected && card.dataset.painted) { off(); return; }
    card.dataset.painted = '1';
    paint(st);
  });
  return card;
}

export async function renderSettings(root) {
  const s = await getSettings();
  const days = (await getAllDays()).filter(d => d.updatedAt);

  // Objectifs kiné
  const goal = (label, key) => {
    const inp = h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 99, value: s[key], 'aria-label': label });
    inp.addEventListener('change', async () => {
      const n = parseInt(inp.value, 10);
      if (n > 0) { await saveSettings({ [key]: n }); toast('Objectif enregistré'); } else inp.value = s[key];
    });
    return h('label.set-row', h('span', label), inp);
  };

  // Repères des courbes
  const markerList = h('div.markers');
  const paintMarkers = () => markerList.replaceChildren(...s.markers
    .slice().sort((a, b) => a.date.localeCompare(b.date))
    .map(m => h('div.set-row', h('span', `${frDate(m.date)} · ${m.label}`),
      h('button.icon-btn.danger', { type: 'button', 'aria-label': 'Supprimer le repère', onclick: async () => {
        s.markers = s.markers.filter(x => x !== m); await saveSettings({ markers: s.markers }); paintMarkers();
      } }, icon('trash')))));
  paintMarkers();
  const mDate = h('input', { type: 'date', 'aria-label': 'Date du repère' });
  const mLabel = h('input', { type: 'text', placeholder: 'Rendez-vous, changement de réglage…', 'aria-label': 'Libellé du repère' });
  const mAdd = h('button.btn', { type: 'button', onclick: async () => {
    if (!mDate.value || !mLabel.value.trim()) { toast('Indiquez une date et un libellé'); return; }
    s.markers = [...s.markers, { date: mDate.value, label: mLabel.value.trim() }];
    await saveSettings({ markers: s.markers });
    mDate.value = ''; mLabel.value = ''; paintMarkers();
  } }, icon('plus'), 'Ajouter');

  // Import
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  file.addEventListener('change', async () => {
    if (!file.files[0]) return;
    try {
      const n = await importJSON(file.files[0]);
      await notifyChange();
      toast(`${n} journée(s) restaurée(s)`);
    } catch (e) {
      toast("Ce fichier n'est pas une sauvegarde valide");
    }
    file.value = '';
  });

  root.replaceChildren(
    h('div.page-head', h('h1', 'Réglages')),

    await googleCard(),

    h('section.card',
      h('h2', 'Objectifs de kiné par jour'),
      goal('Étirements', 'stretchGoal'),
      goal('Exercices', 'exerciseGoal'),
      h('p.hint', "Un nouvel objectif s'applique à partir du jour où vous le modifiez.")),

    h('section.card',
      h('h2', 'Repères sur les courbes'),
      markerList,
      h('div.marker-add', mDate, mLabel, mAdd)),

    h('section.card',
      h('h2', 'Sauvegarde'),
      h('p.muted', `${days.length} journée(s) enregistrée(s) sur ce téléphone.`),
      h('div.btn-col',
        h('button.btn', { type: 'button', onclick: async () => toast(`${await exportCSV()} journée(s) exportée(s)`) }, 'Exporter CSV'),
        h('button.btn', { type: 'button', onclick: async () => toast(`${await exportJSON()} journée(s) exportée(s)`) }, 'Exporter JSON (sauvegarde complète)'),
        h('button.btn', { type: 'button', onclick: () => file.click() }, 'Restaurer une sauvegarde JSON'),
        file),
      h('p.hint', 'Le fichier CSV s\'ouvre dans Excel. Le fichier JSON permet de tout restaurer. Ces fichiers contiennent vos données de santé : rangez-les dans un endroit privé.')),

    h('section.card',
      h('h2', 'Effacer cet appareil'),
      h('p.muted', "Supprime toutes les journées et réglages enregistrés dans ce navigateur. La feuille Google n'est pas touchée."),
      h('button.btn.danger-btn', { type: 'button', onclick: async () => {
        if (!confirm('Effacer TOUTES les données de cet appareil ? Pensez à exporter une sauvegarde JSON avant.')) return;
        if (!confirm('Dernière confirmation : effacer définitivement les données de cet appareil ?')) return;
        await clearAll();
        location.hash = '#jour';
        location.reload();
      } }, 'Effacer les données de cet appareil')),

    h('section.card',
      h('h2', 'À propos'),
      h('p', `Journal quotidien · version ${APP_VERSION}`),
      h('p.muted', "Cette application enregistre, affiche et résume vos saisies. Elle n'interprète rien et ne donne aucun conseil médical."),
      h('p.muted', 'Aucune statistique, aucune publicité, aucun service tiers. Vos données restent sur ce téléphone et dans votre propre Google Drive.'),
      h('p', h('a', { href: 'confidentialite.html' }, 'Règles de confidentialité'))),
  );
}
