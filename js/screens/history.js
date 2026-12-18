// Historique : liste des journées saisies, la plus récente en haut.
import { getAllDays } from '../db.js';
import { frDateShort, frWeekdayShort, todayISO } from '../model.js';
import { textC, textD } from '../text.js';
import { h, icon } from '../ui.js';

export function levelBadge(label, v) {
  const cls = v === null || v === undefined ? 'none' : v === 0 ? 'l0' : v <= 3 ? 'l1' : v <= 6 ? 'l2' : 'l3';
  return h('span.badge.' + cls, { title: label }, `${label} ${v === null || v === undefined ? '–' : v === 0 ? 'RAS' : v}`);
}

export async function renderHistory(root) {
  const days = (await getAllDays()).filter(d => d.updatedAt);
  const pick = h('input.date-pick', { type: 'date', max: todayISO(), 'aria-label': 'Choisir une date' });
  pick.addEventListener('change', () => { if (pick.value) location.hash = '#jour/' + pick.value; });

  root.replaceChildren(
    h('div.page-head', h('h1', 'Historique'),
      h('label.btn', icon('calendar'), 'Saisir un autre jour', pick)),
    h('div.legend', h('span.badge.l0', 'RAS'), h('span.badge.l1', '1-3'), h('span.badge.l2', '4-6'), h('span.badge.l3', '7-10')),
  );

  if (!days.length) {
    root.append(h('p.empty', "Aucune journée enregistrée pour l'instant. Commencez par l'onglet Jour."));
    return;
  }
  const list = h('div.hist');
  for (const d of days) {
    const pending = !d.syncedAt || d.updatedAt > d.syncedAt;
    const c = textC(d), dd = textD(d);
    list.append(h('a.hist-row', { href: '#jour/' + d.date },
      h('div.hist-date', h('b', frWeekdayShort(d.date)), h('span', frDateShort(d.date)),
        pending ? h('span.dot', { title: 'Pas encore synchronisée' }) : null),
      h('div.hist-main',
        h('div.hist-badges', levelBadge('Jour', d.jour.niveau), levelBadge('Nuit', d.nuit.niveau)),
        c ? h('div.hist-txt', c) : null,
        dd ? h('div.hist-txt.muted', dd) : null),
    ));
  }
  root.append(list);
}
