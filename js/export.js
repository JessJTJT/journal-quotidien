// Exports CSV / JSON et restauration d'une sauvegarde JSON.
import { getAllDays, getSettings, putDay, getDay, saveSettings } from './db.js';
import { HEADERS, dayToRow } from './text.js';
import { normalizeDay, todayISO } from './model.js';

function download(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

// CSV au format français (séparateur « ; », UTF-8 avec BOM) : s'ouvre directement dans Excel.
export async function exportCSV() {
  const days = (await getAllDays()).filter(d => d.updatedAt).sort((a, b) => a.date.localeCompare(b.date));
  const lines = [HEADERS, ...days.map(dayToRow)].map(r => r.map(csvCell).join(';'));
  download(`journal-quotidien-${todayISO()}.csv`, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  return days.length;
}

export async function exportJSON() {
  const days = (await getAllDays()).filter(d => d.updatedAt).map(({ syncedAt, ...d }) => d);
  const settings = await getSettings();
  const data = { app: 'journal-quotidien', version: 1, exportedAt: new Date().toISOString(), settings, days };
  download(`journal-quotidien-${todayISO()}.json`, JSON.stringify(data, null, 2), 'application/json');
  return days.length;
}

// Restaure une sauvegarde : pour chaque jour, la modification la plus récente gagne.
export async function importJSON(file) {
  const data = JSON.parse(await file.text());
  if (!data || !Array.isArray(data.days)) throw new Error('Fichier non reconnu');
  const settings = await getSettings();
  let added = 0;
  for (const raw of data.days) {
    if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) continue;
    const incoming = normalizeDay({ ...raw, syncedAt: null }, settings);
    const local = await getDay(raw.date);
    if (!local || !local.updatedAt || (incoming.updatedAt || '') > local.updatedAt) {
      await putDay(incoming);
      added++;
    }
  }
  if (data.settings && Array.isArray(data.settings.markers)) await saveSettings({ markers: data.settings.markers });
  return added;
}
