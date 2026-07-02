// ============================================================
// MÓDULO CYCLES — Página de listagem (rota: cycles)
// Lista ciclos ativos/pausados/concluídos e permite navegar ao detalhe
// ============================================================

import { registerPage, registerSubRouteReset, refreshCurrentPage } from '../../app.js';
import { CycleRepo, SubjectRepo, CycleSessionRepo } from '../../db/database.js';
import { openCycleModal } from './cycleModal.js';
import { renderCycleDetail } from './cycleDetail.js';
import { Icons, createEmptyState, pct, formatMinutes, formatDate } from '../../shared/components/ui.js';
import { uiStore } from '../../store/appStore.js';

// Sub-rota interna: se houver um cycleId selecionado, mostra detalhe.
let selectedCycleId = null;

export function showCycleDetailPage(cycleId) {
  selectedCycleId = cycleId;
  const { activePage } = uiStore.getState();
  if (activePage === 'cycles') {
    refreshCurrentPage();
  } else {
    uiStore.navigate('cycles');
  }
}

export function backToCyclesList() {
  selectedCycleId = null;
  const { activePage } = uiStore.getState();
  if (activePage === 'cycles') {
    refreshCurrentPage();
  } else {
    uiStore.navigate('cycles');
  }
}

registerSubRouteReset('cycles', () => { selectedCycleId = null; });

registerPage('cycles', (container) => {
  let cancelled = false;

  if (selectedCycleId) {
    const cycleId = selectedCycleId;
    renderCycleDetail(container, cycleId);
    return () => { cancelled = true; };
  }

  renderCyclesList(container);

  return () => { cancelled = true; };
});

async function renderCyclesList(container) {
  container.innerHTML = '<div class="skeleton" style="height:120px;border-radius:16px;margin-bottom:16px"></div>';

  const cycles = await CycleRepo.getAll();

  container.innerHTML = '';

  // ---- Header com botão de criar ----
  const header = document.createElement('div');
  header.className = 'flex items-center justify-between';
  header.style.marginBottom = '20px';
  header.style.flexWrap = 'wrap';
  header.style.gap = '12px';

  const title = document.createElement('div');
  title.innerHTML = `
    <h2 style="font-size:20px;font-weight:600">Seus ciclos de estudo</h2>
    <p class="text-sm text-muted">Organize suas matérias em ciclos e defina a sequência de sessões.</p>
  `;

  const newBtn = document.createElement('button');
  newBtn.className = 'btn btn-primary';
  newBtn.innerHTML = `${Icons.plus} Novo ciclo`;
  newBtn.style.gap = '6px';
  newBtn.addEventListener('click', () => {
    openCycleModal(null, (cycle) => {
      showCycleDetailPage(cycle.id);
    });
  });

  header.appendChild(title);
  header.appendChild(newBtn);
  container.appendChild(header);

  if (cycles.length === 0) {
    container.appendChild(createEmptyState(
      '🔄',
      'Nenhum ciclo criado ainda',
      'Crie seu primeiro ciclo de estudos, defina as matérias e monte a sequência de sessões para começar a estudar.',
      'Criar primeiro ciclo',
      () => openCycleModal(null, (cycle) => showCycleDetailPage(cycle.id))
    ));
    return;
  }

  // ---- Agrupar por status ----
  const active = cycles.filter(c => c.status === 'active');
  const paused = cycles.filter(c => c.status === 'paused');
  const completed = cycles.filter(c => c.status === 'completed');

  if (active.length > 0) {
    container.appendChild(await buildCycleGroup('Ativos', active));
  }
  if (paused.length > 0) {
    container.appendChild(await buildCycleGroup('Pausados', paused));
  }
  if (completed.length > 0) {
    container.appendChild(await buildCycleGroup('Concluídos (histórico)', completed));
  }
}

async function buildCycleGroup(label, cycles) {
  const section = document.createElement('div');
  section.style.marginBottom = '24px';

  const labelEl = document.createElement('div');
  labelEl.className = 'text-xs text-muted font-semibold';
  labelEl.style.cssText = 'text-transform:uppercase;letter-spacing:0.06em;margin-bottom:10px';
  labelEl.textContent = label;
  section.appendChild(labelEl);

  const grid = document.createElement('div');
  grid.className = 'grid-2';
  section.appendChild(grid);

  for (const cycle of cycles) {
    grid.appendChild(await buildCycleCard(cycle));
  }

  return section;
}

async function buildCycleCard(cycle) {
  const subjects = await SubjectRepo.getByCycle(cycle.id);
  const sessions = await CycleSessionRepo.getByCycle(cycle.id);
  const studiedMinutes = subjects.reduce((sum, s) => sum + s.studiedMinutes, 0);
  const progressPct = pct(studiedMinutes, cycle.totalPlannedMinutes);

  const card = document.createElement('div');
  card.className = 'card animate-fade-up';
  card.style.cursor = 'pointer';
  card.style.transition = 'all 0.2s ease';

  card.onmouseenter = () => { card.style.transform = 'translateY(-2px)'; card.style.borderColor = 'var(--border-strong)'; };
  card.onmouseleave = () => { card.style.transform = 'translateY(0)'; card.style.borderColor = 'var(--border-subtle)'; };

  const statusBadgeClass = {
    active: 'badge-accent',
    paused: 'badge-warning',
    completed: 'badge-success',
  }[cycle.status] ?? 'badge-muted';

  const statusLabel = { active: 'Ativo', paused: 'Pausado', completed: 'Concluído' }[cycle.status] ?? cycle.status;

  const subjectDots = subjects.slice(0, 6).map(s =>
    `<div class="color-dot" style="background:${s.color}" title="${escapeHtml(s.name)}"></div>`
  ).join('');

  card.innerHTML = `
    <div class="flex items-start justify-between" style="margin-bottom:10px">
      <div style="overflow:hidden">
        <div class="truncate" style="font-size:16px;font-weight:600">${escapeHtml(cycle.name)}</div>
        <div class="text-xs text-muted">${escapeHtml(cycle.category)}</div>
      </div>
      <span class="badge ${statusBadgeClass}" style="flex-shrink:0">${statusLabel}</span>
    </div>
    <div class="flex items-center gap-1" style="margin-bottom:10px">${subjectDots}</div>
    <div class="flex items-center justify-between text-xs text-muted" style="margin-bottom:4px">
      <span>${subjects.length} matérias · ${sessions.length} sessões</span>
      <span>${progressPct}%</span>
    </div>
    <div class="progress-bar">
      <div class="progress-bar-fill ${cycle.status === 'completed' ? 'success' : ''}" style="width:${progressPct}%"></div>
    </div>
    ${cycle.status === 'completed' && cycle.completedAt ? `<div class="text-xs text-muted" style="margin-top:8px">Concluído em ${formatDate(cycle.completedAt)}</div>` : ''}
  `;

  card.addEventListener('click', () => showCycleDetailPage(cycle.id));

  return card;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
