// ============================================================
// COMPONENTE: Histórico do dia
// Lista as sessões de estudo concluídas no dia atual
// ============================================================

import { StudyRecordRepo, SubjectRepo } from '../../db/database.js';
import { formatMinutes, formatDateTime } from '../../utils/index.js';

/**
 * Constrói o bloco de histórico do dia.
 * @returns {Promise<HTMLElement>}
 */
export async function buildTodayHistory() {
  const wrapper = document.createElement('div');

  const records = await StudyRecordRepo.getToday();

  if (records.length === 0) {
    wrapper.innerHTML = `
      <div class="text-sm text-muted" style="padding:12px 0">
        Nenhuma sessão concluída hoje ainda.
      </div>
    `;
    return wrapper;
  }

  // Ordenar do mais recente para o mais antigo
  const sorted = [...records].sort((a, b) => b.endedAt - a.endedAt);

  // Carregar matérias envolvidas
  const subjectIds = [...new Set(sorted.map(r => r.subjectId))];
  const subjects = new Map();
  for (const id of subjectIds) {
    const s = await SubjectRepo.get(id);
    if (s) subjects.set(id, s);
  }

  const list = document.createElement('div');
  list.className = 'flex flex-col gap-2';

  let totalMinutes = 0;

  sorted.forEach(record => {
    const subject = subjects.get(record.subjectId);
    totalMinutes += record.studiedMinutes + record.extraMinutes;

    const row = document.createElement('div');
    row.className = 'flex items-center gap-3';
    row.style.cssText = 'padding:8px 10px;border-radius:8px;background:var(--bg-input)';

    const dot = document.createElement('div');
    dot.className = 'color-dot';
    dot.style.background = subject?.color ?? '#666';

    const info = document.createElement('div');
    info.className = 'flex-1';
    const totalRecordMinutes = record.studiedMinutes + record.extraMinutes;
    info.innerHTML = `
      <div style="font-size:13px;font-weight:500">${subject?.icon ?? ''} ${escapeHtml(subject?.name ?? 'Matéria removida')}</div>
      <div class="text-xs text-muted">
        ${formatMinutes(totalRecordMinutes)}
        ${record.extraMinutes > 0 ? `<span style="color:var(--warning)">(+${formatMinutes(record.extraMinutes)} extra)</span>` : ''}
        ${record.isManual ? ' · registro manual' : ''}
      </div>
    `;

    const time = document.createElement('div');
    time.className = 'text-xs text-muted';
    time.style.flexShrink = '0';
    const d = new Date(record.endedAt);
    time.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

    row.appendChild(dot);
    row.appendChild(info);
    row.appendChild(time);
    list.appendChild(row);
  });

  const summary = document.createElement('div');
  summary.className = 'text-xs text-muted';
  summary.style.cssText = 'padding-top:10px;margin-top:8px;border-top:1px solid var(--border-subtle)';
  summary.textContent = `Total hoje: ${formatMinutes(totalMinutes)} em ${sorted.length} sessão${sorted.length > 1 ? 'ões' : ''}`;

  wrapper.appendChild(list);
  wrapper.appendChild(summary);
  return wrapper;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
