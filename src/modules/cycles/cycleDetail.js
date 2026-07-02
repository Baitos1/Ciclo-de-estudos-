// ============================================================
// MÓDULO CYCLES — Tela de detalhes do ciclo
// Gerencia matérias do ciclo e a sequência manual de sessões
// ============================================================

import { CycleRepo, SubjectRepo, CycleSessionRepo } from '../../db/database.js';
import { openSubjectModal, deleteSubjectWithConfirm } from '../subjects/subjectModal.js';
import { renderSessionBuilder } from './sessionBuilder.js';
import { openCycleModal } from './cycleModal.js';
import { Icons, showToast, confirmDialog, pct, formatMinutes } from '../../shared/components/ui.js';
import { uiStore } from '../../store/appStore.js';
import { timerStore } from '../../store/timerStore.js';
import { refreshCurrentPage } from '../../app.js';
import { backToCyclesList } from './page.js';

/**
 * Renderiza a tela de detalhes de um ciclo específico.
 * @param {HTMLElement} container
 * @param {string} cycleId
 */
export async function renderCycleDetail(container, cycleId) {
  container.innerHTML = '<div class="skeleton" style="height:200px;border-radius:16px"></div>';

  const cycle = await CycleRepo.get(cycleId);
  if (!cycle) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">❓</div>
        <div class="empty-state-title">Ciclo não encontrado</div>
        <div class="empty-state-desc">Este ciclo pode ter sido removido.</div>
      </div>
    `;
    return;
  }

  let subjects = await SubjectRepo.getByCycle(cycleId);

  container.innerHTML = '';

  // ---- Header com voltar e ações ----
  const header = document.createElement('div');
  header.className = 'flex items-center justify-between';
  header.style.marginBottom = '20px';
  header.style.flexWrap = 'wrap';
  header.style.gap = '12px';

  const backBtn = document.createElement('button');
  backBtn.className = 'btn btn-ghost btn-sm';
  backBtn.innerHTML = `${Icons.back} Voltar aos ciclos`;
  backBtn.style.gap = '6px';
  backBtn.addEventListener('click', () => backToCyclesList());

  const headerActions = document.createElement('div');
  headerActions.className = 'flex gap-2';

  const editCycleBtn = document.createElement('button');
  editCycleBtn.className = 'btn btn-secondary btn-sm';
  editCycleBtn.innerHTML = `${Icons.edit} Editar ciclo`;
  editCycleBtn.style.gap = '6px';
  editCycleBtn.addEventListener('click', () => {
    openCycleModal(cycle, async () => render());
  });

  const activateBtn = document.createElement('button');
  activateBtn.className = 'btn btn-primary btn-sm';
  activateBtn.innerHTML = `${Icons.play} Estudar este ciclo`;
  activateBtn.style.gap = '6px';
  activateBtn.addEventListener('click', async () => {
    if (subjects.length === 0) {
      showToast('warning', 'Adicione ao menos uma matéria antes de iniciar este ciclo.');
      return;
    }
    const sessions = await CycleSessionRepo.getByCycle(cycleId);
    if (sessions.length === 0) {
      showToast('warning', 'Monte a sequência de sessões antes de iniciar este ciclo.');
      return;
    }
    await timerStore.activateCycle(cycleId);
    showToast('success', `"${cycle.name}" agora é o ciclo ativo no cronômetro.`);
    uiStore.navigate('timer');
  });

  headerActions.appendChild(editCycleBtn);
  headerActions.appendChild(activateBtn);
  header.appendChild(backBtn);
  header.appendChild(headerActions);
  container.appendChild(header);

  // ---- Card de informações do ciclo ----
  const infoCard = document.createElement('div');
  infoCard.className = 'card animate-fade-up';
  infoCard.style.marginBottom = '20px';

  const studiedMinutes = subjects.reduce((sum, s) => sum + s.studiedMinutes, 0);
  const progressPct = pct(studiedMinutes, cycle.totalPlannedMinutes);

  const statusBadgeClass = {
    active: 'badge-accent',
    paused: 'badge-warning',
    completed: 'badge-success',
  }[cycle.status] ?? 'badge-muted';

  const statusLabel = {
    active: 'Ativo',
    paused: 'Pausado',
    completed: 'Concluído',
  }[cycle.status] ?? cycle.status;

  infoCard.innerHTML = `
    <div class="flex items-start justify-between" style="margin-bottom:12px;flex-wrap:wrap;gap:8px">
      <div>
        <div class="flex items-center gap-2" style="margin-bottom:4px;flex-wrap:wrap">
          <h2 style="font-size:20px;font-weight:600">${escapeHtml(cycle.name)}</h2>
          <span class="badge ${statusBadgeClass}">${statusLabel}</span>
          ${cycle.generation > 1 ? `<span class="badge badge-muted">${cycle.generation}ª volta</span>` : ''}
        </div>
        <div class="text-sm text-muted">${escapeHtml(cycle.category)}</div>
      </div>
    </div>
    ${cycle.description ? `<p class="text-sm text-muted" style="margin-bottom:16px">${escapeHtml(cycle.description)}</p>` : ''}
    <div class="flex items-center justify-between text-sm" style="margin-bottom:6px">
      <span class="text-muted">Progresso geral</span>
      <span class="font-semibold">${formatMinutes(studiedMinutes)} / ${formatMinutes(cycle.totalPlannedMinutes)}</span>
    </div>
    <div class="progress-bar">
      <div class="progress-bar-fill" style="width:${progressPct}%"></div>
    </div>
  `;

  container.appendChild(infoCard);

  // ---- Seção de Matérias ----
  const subjectsSection = document.createElement('div');
  subjectsSection.className = 'card animate-fade-up';
  subjectsSection.style.marginBottom = '20px';

  const subjectsSectionHeader = document.createElement('div');
  subjectsSectionHeader.className = 'card-header';
  subjectsSectionHeader.innerHTML = `<div class="card-title">Matérias deste ciclo</div>`;

  const addSubjectBtn = document.createElement('button');
  addSubjectBtn.className = 'btn btn-primary btn-sm';
  addSubjectBtn.innerHTML = `${Icons.plus} Nova matéria`;
  addSubjectBtn.style.gap = '6px';
  addSubjectBtn.addEventListener('click', () => {
    openSubjectModal(cycleId, null, async () => {
      subjects = await SubjectRepo.getByCycle(cycleId);
      renderSubjectsList();
      await refreshSessionBuilder();
    }, subjects.length);
  });
  subjectsSectionHeader.appendChild(addSubjectBtn);
  subjectsSection.appendChild(subjectsSectionHeader);

  const subjectsListEl = document.createElement('div');
  subjectsListEl.className = 'flex flex-col gap-2';
  subjectsSection.appendChild(subjectsListEl);
  container.appendChild(subjectsSection);

  function renderSubjectsList() {
    subjectsListEl.innerHTML = '';

    if (subjects.length === 0) {
      subjectsListEl.innerHTML = `
        <div class="text-sm text-muted" style="padding:16px 0">
          Nenhuma matéria cadastrada. Clique em "Nova matéria" para começar.
        </div>
      `;
      return;
    }

    subjects.forEach(subject => {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-3';
      row.style.cssText = 'padding:10px 12px;border-radius:10px;background:var(--bg-input)';

      const dot = document.createElement('div');
      dot.className = 'color-dot';
      dot.style.background = subject.color;
      dot.style.width = '12px';
      dot.style.height = '12px';

      const info = document.createElement('div');
      info.className = 'flex-1';
      const subjPct = pct(subject.studiedMinutes, subject.plannedMinutes);
      info.innerHTML = `
        <div style="font-size:14px;font-weight:500">${subject.icon ?? ''} ${escapeHtml(subject.name)}</div>
        <div class="text-xs text-muted">${formatMinutes(subject.studiedMinutes)} / ${formatMinutes(subject.plannedMinutes)} (${subjPct}%)</div>
      `;

      const actions = document.createElement('div');
      actions.className = 'flex gap-1';

      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-icon btn-ghost btn-sm';
      editBtn.innerHTML = Icons.edit;
      editBtn.addEventListener('click', () => {
        openSubjectModal(cycleId, subject, async () => {
          subjects = await SubjectRepo.getByCycle(cycleId);
          renderSubjectsList();
          await refreshSessionBuilder();
        });
      });

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-icon btn-ghost btn-sm';
      delBtn.innerHTML = Icons.trash;
      delBtn.style.color = 'var(--danger)';
      delBtn.addEventListener('click', () => {
        deleteSubjectWithConfirm(subject, async () => {
          // Remover também as sessões que usam essa matéria,
          // preservando a ordem relativa das sessões restantes.
          const allSessions = await CycleSessionRepo.getByCycle(cycleId);
          const remaining = allSessions.filter(s => s.subjectId !== subject.id);
          await CycleSessionRepo.deleteByCycle(cycleId);
          if (remaining.length > 0) {
            remaining.forEach((s, i) => { s.order = i; });
            await CycleSessionRepo.putMany(remaining);
          }

          subjects = await SubjectRepo.getByCycle(cycleId);
          renderSubjectsList();
          await refreshSessionBuilder();
        });
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      row.appendChild(dot);
      row.appendChild(info);
      row.appendChild(actions);
      subjectsListEl.appendChild(row);
    });
  }

  renderSubjectsList();

  // ---- Seção de Sequência de Sessões ----
  const sequenceSection = document.createElement('div');
  sequenceSection.className = 'card animate-fade-up';

  const sequenceHeader = document.createElement('div');
  sequenceHeader.className = 'card-header';
  sequenceHeader.innerHTML = `<div class="card-title">Sequência de sessões</div>`;
  sequenceSection.appendChild(sequenceHeader);

  const hint = document.createElement('div');
  hint.className = 'text-sm text-muted';
  hint.style.marginBottom = '16px';
  hint.textContent = 'Monte manualmente a ordem exata em que as matérias serão estudadas. Arraste para reordenar.';
  sequenceSection.appendChild(hint);

  const builderContainer = document.createElement('div');
  sequenceSection.appendChild(builderContainer);
  container.appendChild(sequenceSection);

  async function refreshSessionBuilder() {
    // Recarregar o ciclo para refletir totalPlannedMinutes atualizado
    const freshCycle = await CycleRepo.get(cycleId);
    await renderSessionBuilder(builderContainer, freshCycle, subjects, async () => {
      // Atualizar apenas o card de progresso, sem re-renderizar tudo (evita perder foco/scroll)
      const updatedCycle = await CycleRepo.get(cycleId);
      const newProgressPct = pct(studiedMinutes, updatedCycle.totalPlannedMinutes);
      const progressFill = infoCard.querySelector('.progress-bar-fill');
      const progressLabel = infoCard.querySelector('.flex.items-center.justify-between.text-sm .font-semibold');
      if (progressFill) progressFill.style.width = `${newProgressPct}%`;
      if (progressLabel) progressLabel.textContent = `${formatMinutes(studiedMinutes)} / ${formatMinutes(updatedCycle.totalPlannedMinutes)}`;
    });
  }

  await refreshSessionBuilder();

  // ---- Zona de perigo: excluir ciclo ----
  const dangerSection = document.createElement('div');
  dangerSection.className = 'card animate-fade-up';
  dangerSection.style.cssText = 'margin-top:20px;border-color:rgba(239,68,68,0.2)';
  dangerSection.innerHTML = `
    <div class="flex items-center justify-between" style="flex-wrap:wrap;gap:12px">
      <div>
        <div style="font-size:14px;font-weight:500;color:var(--danger)">Excluir ciclo</div>
        <div class="text-xs text-muted">Remove permanentemente o ciclo, suas matérias e sessões.</div>
      </div>
    </div>
  `;
  const deleteCycleBtn = document.createElement('button');
  deleteCycleBtn.className = 'btn btn-danger btn-sm';
  deleteCycleBtn.innerHTML = `${Icons.trash} Excluir`;
  deleteCycleBtn.style.gap = '6px';
  deleteCycleBtn.addEventListener('click', () => {
    confirmDialog(
      'Excluir ciclo permanentemente',
      `Tem certeza que deseja excluir "${cycle.name}"? Todas as matérias, sessões e o histórico de progresso associados serão perdidos. Esta ação não pode ser desfeita.`,
      async () => {
        await SubjectRepo.deleteByCycle(cycleId);
        await CycleSessionRepo.deleteByCycle(cycleId);
        await CycleRepo.delete(cycleId);
        showToast('success', 'Ciclo excluído.');
        backToCyclesList();
      },
      true
    );
  });
  dangerSection.querySelector('.flex').appendChild(deleteCycleBtn);
  container.appendChild(dangerSection);

  async function render() {
    await renderCycleDetail(container, cycleId);
  }
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
