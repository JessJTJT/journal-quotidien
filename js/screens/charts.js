// Courbes et résumé : construits à l'étape 4.
import { h } from '../ui.js';

export async function renderCharts(root) {
  root.replaceChildren(
    h('div.page-head', h('h1', 'Courbes et résumé')),
    h('p.empty', 'Les courbes et le résumé pour vos rendez-vous arriveront dans une prochaine version.'),
  );
}
