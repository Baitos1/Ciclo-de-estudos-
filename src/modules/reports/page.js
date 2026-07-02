// ============================================================
// MÓDULO REPORTS — Relatórios de progresso (rota: reports)
// Histórico filtrado, exportação CSV, heatmap semanal,
// horas por matéria, histórico de sessões.
// ============================================================

import { registerPage } from '../../app.js';
import { StudyRecordRepo, SubjectRepo, CycleRepo } from '../../db/database.js';
import { Icons, showToast, formatMinutes, formatDateTime } from '../../shared/components/ui.js';
import { startOfDay, startOfWeek, WEEKDAYS_SHORT_PT } from '../../utils/index.js';

registerPage('reports', (container) => {
  renderReportsPage(container);
  return () => {};
});

async function renderReportsPage(container) {
  container.innerHTML = '<div class="skeleton" style="height:200px;border-radius:16px"></div>';

  const [records, cycles] = await Promise.all([
    StudyRecordRepo.getAll(),
    CycleRepo.getAll(),
  ]);

  const subjectIds = [...new Set(records.map(r => r.subjectId))];
  const subjects = new Map();
  for (const id of subjectIds) {
    const s = await SubjectRepo.get(id);
    if (s) subjects.set(id, s);
  }

  container.innerHTML = '';
  const wrapper = document.createElement('div');
  wrapper.className = 'flex flex-col gap-5 animate-fade-in';
  wrapper.style.maxWidth = '900px';
  wrapper.style.margin = '0 auto';

  // ---- Header ----
  const header = document.createElement('div');
  header.className = 'flex items-center justify-between';
  header.style.cssText = 'flex-wrap:wrap;gap:12px';
  header.innerHTML = `
    <div>
      <h2 style="font-size:20px;font-weight:600">Relatórios</h2>
      <p class="text-sm text-muted">${records.length} sessões registradas no total</p>
    </div>
  `;
  const exportBtn = document.createElement('button');
  exportBtn.className = 'btn btn-secondary';
  exportBtn.innerHTML = `${Icons.download} Exportar CSV`;
  exportBtn.style.gap = '6px';
  exportBtn.addEventListener('click', () => exportCSV(records, subjects));
  header.appendChild(exportBtn);
  wrapper.appendChild(header);

  if (records.length === 0) {
    wrapper.innerHTML += `
      <div class="empty-state">
        <div class="empty-state-icon">📊</div>
        <div class="empty-state-title">Nenhum dado ainda</div>
        <div class="empty-state-desc">Comece a estudar com o cronômetro para ver seus relatórios aqui.</div>
      </div>
    `;
    container.appendChild(wrapper);
    return;
  }

  // ---- Métricas gerais ----
  const totalMinutes = records.reduce((s, r) => s + r.studiedMinutes + r.extraMinutes, 0);
  const totalExtra = records.reduce((s, r) => s + r.extraMinutes, 0);
  const avgPerDay = records.length > 0 ? (() => {
    const dates = new Set(records.map(r => new Date(r.startedAt).toDateString()));
    return Math.round(totalMinutes / dates.size);
  })() : 0;

  const metricsGrid = document.createElement('div');
  metricsGrid.className = 'grid-4';
  [
    { label: 'Total acumulado', value: formatMinutes(totalMinutes), icon: '📚' },
    { label: 'Sessões totais', value: records.length, icon: '✅' },
    { label: 'Média por dia', value: formatMinutes(avgPerDay), icon: '📅' },
    { label: 'Tempo extra', value: formatMinutes(totalExtra), icon: '⚡' },
  ].forEach(m => {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.textAlign = 'center';
    card.innerHTML = `
      <div style="font-size:24px;margin-bottom:6px">${m.icon}</div>
      <div style="font-size:20px;font-weight:700;color:var(--accent)">${m.value}</div>
      <div class="text-xs text-muted" style="margin-top:4px">${m.label}</div>
    `;
    metricsGrid.appendChild(card);
  });
  wrapper.appendChild(metricsGrid);

  // ---- Horas por matéria ----
  const bySubject = {};
  records.forEach(r => {
    bySubject[r.subjectId] = (bySubject[r.subjectId] || 0) + r.studiedMinutes + r.extraMinutes;
  });
  const subjectEntries = Object.entries(bySubject).sort((a, b) => b[1] - a[1]);

  if (subjectEntries.length > 0) {
    const subCard = document.createElement('div');
    subCard.className = 'card';
    subCard.innerHTML = '<div class="card-title" style="margin-bottom:16px">Horas por matéria (histórico total)</div>';
    const subList = document.createElement('div');
    subList.className = 'flex flex-col gap-3';
    const maxMin = subjectEntries[0][1];

    subjectEntries.forEach(([subId, minutes]) => {
      const sub = subjects.get(subId);
      const pctVal = Math.round((minutes / maxMin) * 100);
      const row = document.createElement('div');
      row.innerHTML = `
        <div class="flex items-center gap-2" style="margin-bottom:5px">
          <div class="color-dot" style="background:${sub?.color ?? '#666'}"></div>
          <span class="flex-1 text-sm">${sub?.icon ?? ''} ${escapeHtml(sub?.name ?? 'Matéria removida')}</span>
          <span class="text-xs text-muted font-semibold">${formatMinutes(minutes)}</span>
        </div>
        <div class="progress-bar">
          <div class="progress-bar-fill" style="width:${pctVal}%;background:${sub?.color ?? 'var(--accent)'}"></div>
        </div>
      `;
      subList.appendChild(row);
    });
    subCard.appendChild(subList);
    wrapper.appendChild(subCard);
  }

  // ---- Heatmap semanal (últimas 12 semanas) ----
  wrapper.appendChild(buildWeeklyHeatmap(records));

  // ---- Histórico de sessões ----
  wrapper.appendChild(buildSessionHistory(records, subjects, cycles));

  container.appendChild(wrapper);
}

function buildWeeklyHeatmap(records) {
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = '<div class="card-title" style="margin-bottom:16px">Atividade semanal (últimas 12 semanas)</div>';

  // Agrupar por semana e dia da semana
  const now = Date.now();
  const weekMs = 7 * 86_400_000;
  const weekStart = startOfWeek();
  const byDayAndWeek = {};

  records.forEach(r => {
    const d = new Date(r.startedAt);
    const dow = d.getDay(); // 0=dom, 6=sab
    const weekOffset = Math.floor((weekStart - startOfWeek(r.startedAt)) / weekMs);
    if (weekOffset >= 0 && weekOffset < 12) {
      const key = `${weekOffset}_${dow}`;
      byDayAndWeek[key] = (byDayAndWeek[key] || 0) + r.studiedMinutes + r.extraMinutes;
    }
  });

  const maxVal = Math.max(...Object.values(byDayAndWeek), 1);

  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(13,1fr);gap:3px;overflow-x:auto';

  // Header: semanas (índice + 1 week label)
  const dayLabels = document.createElement('div');
  dayLabels.style.cssText = 'display:flex;flex-direction:column;gap:3px;margin-right:4px';
  WEEKDAYS_SHORT_PT.forEach(d => {
    const lbl = document.createElement('div');
    lbl.className = 'text-xs text-muted';
    lbl.style.cssText = 'height:14px;line-height:14px;font-size:10px';
    lbl.textContent = d;
    dayLabels.appendChild(lbl);
  });

  const heatmapWrap = document.createElement('div');
  heatmapWrap.className = 'flex gap-1';
  heatmapWrap.style.overflowX = 'auto';
  heatmapWrap.appendChild(dayLabels);

  for (let week = 11; week >= 0; week--) {
    const col = document.createElement('div');
    col.style.cssText = 'display:flex;flex-direction:column;gap:3px';
    for (let dow = 0; dow < 7; dow++) {
      const key = `${week}_${dow}`;
      const minutes = byDayAndWeek[key] || 0;
      const intensity = minutes > 0 ? Math.max(0.15, minutes / maxVal) : 0;
      const cell = document.createElement('div');
      cell.style.cssText = `
        width:14px;height:14px;border-radius:2px;
        background:${minutes > 0 ? `rgba(99,102,241,${intensity})` : 'var(--bg-input)'};
        border:1px solid var(--border-subtle);
      `;
      if (minutes > 0) cell.title = `${formatMinutes(minutes)} estudados`;
      col.appendChild(cell);
    }
    heatmapWrap.appendChild(col);
  }

  card.appendChild(heatmapWrap);
  return card;
}

function buildSessionHistory(records, subjects, cycles) {
  const card = document.createElement('div');
  card.className = 'card';

  const header = document.createElement('div');
  header.className = 'card-header';
  header.innerHTML = `
    <div class="card-title">Histórico de sessões</div>
    <span class="badge badge-muted">${records.length} total</span>
  `;
  card.appendChild(header);

  const shown = records.slice(0, 50);
  const list = document.createElement('div');
  list.className = 'flex flex-col';

  shown.forEach(record => {
    const sub = subjects.get(record.subjectId);
    const cycle = cycles.find(c => c.id === record.cycleId);

    const row = document.createElement('div');
    row.className = 'flex items-center gap-3';
    row.style.cssText = 'padding:10px 0;border-bottom:1px solid var(--border-subtle)';

    row.innerHTML = `
      <div class="color-dot" style="background:${sub?.color ?? '#666'};flex-shrink:0"></div>
      <div class="flex-1">
        <div class="text-sm" style="font-weight:500">${sub?.icon ?? ''} ${escapeHtml(sub?.name ?? 'Matéria removida')}</div>
        <div class="text-xs text-muted">${escapeHtml(cycle?.name ?? '')} · ${formatDateTime(record.startedAt)}</div>
      </div>
      <div style="text-align:right;flex-shrink:0">
        <div class="text-sm font-semibold">${formatMinutes(record.studiedMinutes)}</div>
        ${record.extraMinutes > 0 ? `<div class="text-xs" style="color:var(--warning)">+${formatMinutes(record.extraMinutes)} extra</div>` : ''}
        ${record.isManual ? '<div class="text-xs text-muted">manual</div>' : ''}
      </div>
    `;
    list.appendChild(row);
  });

  if (records.length > 50) {
    const more = document.createElement('div');
    more.className = 'text-xs text-muted';
    more.style.cssText = 'padding:12px 0;text-align:center';
    more.textContent = `Mostrando 50 de ${records.length} sessões. Exporte o CSV para ver todas.`;
    list.appendChild(more);
  }

  card.appendChild(list);
  return card;
}

function exportCSV(records, subjects) {
  const rows = [
    ['Data', 'Hora início', 'Hora fim', 'Matéria', 'Tempo previsto (min)', 'Tempo estudado (min)', 'Tempo extra (min)', 'Manual'],
    ...records.map(r => {
      const sub = subjects.get(r.subjectId);
      const d = new Date(r.startedAt);
      return [
        `${d.getDate().toString().padStart(2,'0')}/${(d.getMonth()+1).toString().padStart(2,'0')}/${d.getFullYear()}`,
        new Date(r.startedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        new Date(r.endedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        sub?.name ?? 'Removida',
        r.plannedMinutes,
        r.studiedMinutes,
        r.extraMinutes,
        r.isManual ? 'Sim' : 'Não',
      ];
    }),
  ];

  const csv = rows.map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `study-cycle-historico-${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  showToast('success', 'CSV exportado com sucesso!');
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str ?? '';
  return d.innerHTML;
}
