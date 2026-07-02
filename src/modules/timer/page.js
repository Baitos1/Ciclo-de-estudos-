// ============================================================
// MÓDULO TIMER — Página principal (rota: timer)
// Tela inicial do app: matéria atual, cronômetro, progresso,
// recursos de estudo, próxima matéria, histórico do dia.
// ============================================================

import { registerPage } from '../../app.js';
import { timerStore } from '../../store/timerStore.js';
import { createTimerDisplay } from './timerDisplay.js';
import { openManualRecordModal } from './manualRecordModal.js';
import { buildTodayHistory } from './todayHistory.js';
import { buildSubjectResources } from '../subjects/subjectResources.js';
import { Icons, showToast, pct, formatMinutes } from '../../shared/components/ui.js';
import { uiStore } from '../../store/appStore.js';

registerPage('timer', (container) => {
  return renderTimerPage(container);
});

function renderTimerPage(container) {
  container.innerHTML = '';

  const state = timerStore.getState();

  // ---- Sem ciclo ativo: empty state orientando o usuário ----
  if (!state.cycleId || !state.currentCycle) {
    container.appendChild(buildNoCycleState());
    return () => {};
  }

  // ---- Layout principal ----
  const wrapper = document.createElement('div');
  wrapper.className = 'flex flex-col gap-5 animate-fade-in';
  wrapper.style.maxWidth = '720px';
  wrapper.style.margin = '0 auto';

  // ---- Card: matéria atual + cronômetro ----
  const mainCard = document.createElement('div');
  mainCard.className = 'card';
  mainCard.style.textAlign = 'center';
  mainCard.style.padding = '32px 24px';

  const subjectHeader = document.createElement('div');
  subjectHeader.className = 'flex items-center justify-center gap-2';
  subjectHeader.style.marginBottom = '8px';

  const subjectNameEl = document.createElement('div');
  subjectNameEl.style.cssText = 'font-size:22px;font-weight:600;display:flex;align-items:center;gap:8px;justify-content:center';

  const cycleNameEl = document.createElement('div');
  cycleNameEl.className = 'text-sm text-muted';
  cycleNameEl.style.marginBottom = '24px';

  subjectHeader.appendChild(subjectNameEl);
  mainCard.appendChild(subjectHeader);
  mainCard.appendChild(cycleNameEl);

  // ---- Timer display (anel circular) ----
  const isMobile = window.innerWidth < 640;
  const timerSize = isMobile ? 200 : 260;
  const display = createTimerDisplay({ size: timerSize, color: '#6366f1' });
  mainCard.appendChild(display.el);

  // ---- Barra da sessão ----
  const sessionBarWrap = document.createElement('div');
  sessionBarWrap.style.marginTop = '28px';
  sessionBarWrap.innerHTML = `<div class="text-xs text-muted" style="text-align:left;margin-bottom:6px">Progresso da sessão</div>`;
  const sessionProgressBar = document.createElement('div');
  sessionProgressBar.className = 'progress-bar';
  const sessionProgressFill = document.createElement('div');
  sessionProgressFill.className = 'progress-bar-fill';
  sessionProgressBar.appendChild(sessionProgressFill);
  sessionBarWrap.appendChild(sessionProgressBar);
  mainCard.appendChild(sessionBarWrap);

  // ---- Barra do ciclo ----
  const cycleBarWrap = document.createElement('div');
  cycleBarWrap.style.marginTop = '16px';
  cycleBarWrap.innerHTML = `<div class="text-xs text-muted" style="text-align:left;margin-bottom:6px">Progresso do ciclo</div>`;
  const cycleProgressBar = document.createElement('div');
  cycleProgressBar.className = 'progress-bar';
  const cycleProgressFill = document.createElement('div');
  cycleProgressFill.className = 'progress-bar-fill success';
  cycleProgressBar.appendChild(cycleProgressFill);
  cycleBarWrap.appendChild(cycleProgressBar);
  const cycleProgressLabel = document.createElement('div');
  cycleProgressLabel.className = 'text-xs text-muted';
  cycleProgressLabel.style.cssText = 'text-align:right;margin-top:4px';
  cycleBarWrap.appendChild(cycleProgressLabel);
  mainCard.appendChild(cycleBarWrap);

  // ---- Botões de controle ----
  const controls = document.createElement('div');
  controls.className = 'flex items-center justify-center gap-3';
  controls.style.marginTop = '28px';
  controls.style.flexWrap = 'wrap';

  const startBtn = document.createElement('button');
  startBtn.className = 'btn btn-primary btn-xl';
  startBtn.innerHTML = `${Icons.play} Iniciar`;
  startBtn.style.gap = '8px';

  const pauseBtn = document.createElement('button');
  pauseBtn.className = 'btn btn-secondary btn-xl';
  pauseBtn.innerHTML = `${Icons.pause} Pausar`;
  pauseBtn.style.gap = '8px';

  const finishBtn = document.createElement('button');
  finishBtn.className = 'btn btn-secondary btn-lg';
  finishBtn.innerHTML = `${Icons.check} Finalizar Sessão`;
  finishBtn.style.gap = '8px';

  controls.appendChild(startBtn);
  controls.appendChild(pauseBtn);
  controls.appendChild(finishBtn);
  mainCard.appendChild(controls);

  // ---- Ação secundária: registro manual ----
  const manualBtn = document.createElement('button');
  manualBtn.className = 'btn btn-ghost btn-sm';
  manualBtn.innerHTML = `${Icons.notes} Registrar estudo manual`;
  manualBtn.style.gap = '6px';
  manualBtn.style.marginTop = '16px';

  mainCard.appendChild(manualBtn);
  wrapper.appendChild(mainCard);

  // ---- Card: próxima matéria ----
  const nextCard = document.createElement('div');
  nextCard.className = 'card';
  wrapper.appendChild(nextCard);

  // ---- Card: recursos de estudo (links/PDFs) ----
  const resourcesCard = document.createElement('div');
  resourcesCard.className = 'card';
  resourcesCard.innerHTML = `<div class="card-title" style="margin-bottom:14px">Recursos de estudo</div>`;
  const resourcesBody = document.createElement('div');
  resourcesCard.appendChild(resourcesBody);
  wrapper.appendChild(resourcesCard);

  // ---- Card: histórico do dia ----
  const historyCard = document.createElement('div');
  historyCard.className = 'card';
  historyCard.innerHTML = `<div class="card-title" style="margin-bottom:10px">Histórico de hoje</div>`;
  const historyBody = document.createElement('div');
  historyCard.appendChild(historyBody);
  wrapper.appendChild(historyCard);

  container.appendChild(wrapper);

  // ================================================================
  // RENDERIZAÇÃO REATIVA
  // ================================================================
  let lastSubjectId = null;
  let reinitializing = false;

  function paint() {
    const s = timerStore.getState();

    if (!s.cycleId || !s.currentCycle) {
      // Ciclo foi desativado/concluído de outra forma — re-renderizar do zero.
      // Guard contra loop de re-render concorrente.
      if (!reinitializing) {
        reinitializing = true;
        renderTimerPage(container);
      }
      return;
    }

    subjectNameEl.innerHTML = `
      <span style="width:24px;height:24px;border-radius:50%;background:${s.currentSubject?.color ?? '#666'};display:inline-block;flex-shrink:0"></span>
      ${s.currentSubject?.icon ?? ''} ${escapeHtml(s.currentSubject?.name ?? 'Sem matéria')}
    `;
    cycleNameEl.textContent = s.currentCycle.name;

    const plannedSeconds = s.plannedMinutes * 60;
    const elapsedSeconds = timerStore.getDisplayedElapsedSeconds();
    const isOvertime = timerStore.isOvertime;

    display.update({
      elapsedSeconds,
      plannedSeconds,
      mode: s.mode,
      isOvertime,
    });

    if (s.currentSubject) {
      display.setColor(s.currentSubject.color);
    }

    // Barra da sessão
    const sessionPct = plannedSeconds > 0 ? Math.min(100, Math.round((elapsedSeconds / plannedSeconds) * 100)) : 0;
    sessionProgressFill.style.width = `${sessionPct}%`;
    sessionProgressFill.classList.toggle('warning', isOvertime);

    // Barra do ciclo
    const cycleStudied = [...s.subjects.values()].reduce((sum, sub) => sum + sub.studiedMinutes, 0);
    const cycleTotal = s.currentCycle.totalPlannedMinutes;
    const cyclePct = pct(cycleStudied, cycleTotal);
    cycleProgressFill.style.width = `${cyclePct}%`;
    cycleProgressLabel.textContent = `${formatMinutes(cycleStudied)} / ${formatMinutes(cycleTotal)} (${cyclePct}%)`;

    // Botões — visibilidade conforme o modo
    startBtn.style.display = (s.mode === 'idle' || s.mode === 'paused') ? 'inline-flex' : 'none';
    startBtn.innerHTML = s.mode === 'paused' ? `${Icons.play} Continuar` : `${Icons.play} Iniciar`;
    pauseBtn.style.display = s.mode === 'running' ? 'inline-flex' : 'none';
    finishBtn.disabled = s.mode === 'idle';

    // Próxima matéria
    if (s.nextSubject) {
      nextCard.innerHTML = `
        <div class="card-title" style="margin-bottom:10px">Próxima matéria</div>
        <div class="flex items-center gap-3">
          <span style="width:14px;height:14px;border-radius:50%;background:${s.nextSubject.color};flex-shrink:0"></span>
          <div class="flex-1">
            <div style="font-size:15px;font-weight:500">${s.nextSubject.icon ?? ''} ${escapeHtml(s.nextSubject.name)}</div>
            <div class="text-xs text-muted">${formatMinutes(s.nextSession.plannedMinutes)} previstos</div>
          </div>
        </div>
      `;
    } else {
      nextCard.innerHTML = `
        <div class="flex items-center gap-2">
          <span style="color:var(--success)">${Icons.check}</span>
          <div class="text-sm text-muted">Esta é a última sessão do ciclo. Ao concluir, um novo ciclo será criado automaticamente.</div>
        </div>
      `;
    }

    // Recursos de estudo (só recarrega se mudou de matéria, para evitar custo desnecessário)
    if (s.currentSubject?.id !== lastSubjectId) {
      lastSubjectId = s.currentSubject?.id ?? null;
      resourcesBody.innerHTML = '';
      resourcesBody.appendChild(buildSubjectResources(s.currentSubject));
    }
  }

  paint();
  const unsubscribe = timerStore.subscribe(paint);

  // ---- Refresh do histórico do dia (não precisa ser reativo a cada segundo) ----
  async function refreshHistory() {
    historyBody.innerHTML = '';
    historyBody.appendChild(await buildTodayHistory());
  }
  refreshHistory();

  // ================================================================
  // HANDLERS DE AÇÃO
  // ================================================================
  startBtn.addEventListener('click', async () => {
    await timerStore.start();
  });

  pauseBtn.addEventListener('click', async () => {
    await timerStore.pause();
  });

  finishBtn.addEventListener('click', async () => {
    const s = timerStore.getState();
    if (s.mode === 'idle') return;
    await timerStore.finishSession();
    showToast('success', 'Sessão finalizada! Avançando para a próxima matéria.');
    await refreshHistory();
  });

  manualBtn.addEventListener('click', () => {
    openManualRecordModal(async () => {
      await refreshHistory();
    });
  });

  // ---- Listener: sessão concluída automaticamente via popup (app.js) ----
  function onSessionCompleted() {
    refreshHistory();
  }
  window.addEventListener('session:completed', onSessionCompleted);

  // ---- Cleanup ----
  return () => {
    unsubscribe();
    window.removeEventListener('session:completed', onSessionCompleted);
  };
}

function buildNoCycleState() {
  const wrapper = document.createElement('div');
  wrapper.className = 'empty-state';
  wrapper.innerHTML = `
    <div class="empty-state-icon">🎯</div>
    <div class="empty-state-title">Nenhum ciclo ativo no momento</div>
    <div class="empty-state-desc">
      Crie um ciclo de estudos, adicione suas matérias e monte a sequência de sessões.
      Depois, ative o ciclo para começar a estudar com o cronômetro.
    </div>
  `;
  const btn = document.createElement('button');
  btn.className = 'btn btn-primary';
  btn.innerHTML = `${Icons.cycles} Ir para Ciclos`;
  btn.style.gap = '6px';
  btn.addEventListener('click', () => uiStore.navigate('cycles'));
  wrapper.appendChild(btn);
  return wrapper;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
