// ============================================================
// MÓDULO DASHBOARD — Página de resumo (rota: dashboard)
// Horas estudadas, progresso do ciclo, calendário mensal,
// metas rápidas, próxima matéria, resumo diário.
// ============================================================

import { registerPage } from '../../app.js';
import { StudyRecordRepo, CycleRepo, SubjectRepo, GoalRepo } from '../../db/database.js';
import { timerStore } from '../../store/timerStore.js';
import { Icons, showToast, pct, formatMinutes, formatDate } from '../../shared/components/ui.js';
import { uiStore } from '../../store/appStore.js';
import { startOfDay, startOfWeek, MONTHS_PT, WEEKDAYS_SHORT_PT } from '../../utils/index.js';

registerPage('dashboard', (container) => {
  let cancelled = false;
  renderDashboard(container).then(() => {}).catch(console.error);
  return () => { cancelled = true; };
});

async function renderDashboard(container) {
  container.innerHTML = `
    <div class="flex flex-col gap-5 animate-fade-in" style="max-width:900px;margin:0 auto">
      <div class="skeleton" style="height:100px;border-radius:16px"></div>
      <div class="skeleton" style="height:200px;border-radius:16px"></div>
    </div>
  `;

  const now = Date.now();
  const todayStart = startOfDay();
  const weekStart = startOfWeek();

  const [todayRecords, weekRecords, allRecords, cycles, goals] = await Promise.all([
    StudyRecordRepo.getByDateRange(todayStart, todayStart + 86_400_000),
    StudyRecordRepo.getByDateRange(weekStart, weekStart + 7 * 86_400_000),
    StudyRecordRepo.getAll(),
    CycleRepo.getAll(),
    GoalRepo.getAll(),
  ]);

  const activeCycle = cycles.find(c => c.status === 'active');
  const timerState = timerStore.getState();

  const todayMinutes = todayRecords.reduce((s, r) => s + r.studiedMinutes + r.extraMinutes, 0);
  const weekMinutes = weekRecords.reduce((s, r) => s + r.studiedMinutes + r.extraMinutes, 0);
  const totalMinutes = allRecords.reduce((s, r) => s + r.studiedMinutes + r.extraMinutes, 0);
  const todaySessions = todayRecords.length;

  let cycleSubjects = [];
  let cycleStudied = 0;
  if (activeCycle) {
    cycleSubjects = await SubjectRepo.getByCycle(activeCycle.id);
    cycleStudied = cycleSubjects.reduce((s, sub) => s + sub.studiedMinutes, 0);
  }

  container.innerHTML = '';
  const wrapper = document.createElement('div');
  wrapper.className = 'flex flex-col gap-5 animate-fade-in';
  wrapper.style.maxWidth = '900px';
  wrapper.style.margin = '0 auto';

  // ---- Saudação ----
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const greetCard = document.createElement('div');
  greetCard.className = 'card';
  greetCard.style.background = 'var(--gradient-card)';
  greetCard.innerHTML = `
    <div class="flex items-center justify-between" style="flex-wrap:wrap;gap:12px">
      <div>
        <div style="font-size:20px;font-weight:600">${greeting}! 👋</div>
        <div class="text-sm text-muted" style="margin-top:4px">${formatDate(now)} — ${todaySessions > 0 ? `${todaySessions} sessão${todaySessions > 1 ? 'ões' : ''} concluída${todaySessions > 1 ? 's' : ''} hoje` : 'Nenhuma sessão hoje ainda'}</div>
      </div>
      <button class="btn btn-primary" id="go-study-btn">${Icons.play} Estudar agora</button>
    </div>
  `;
  greetCard.querySelector('#go-study-btn').addEventListener('click', () => uiStore.navigate('timer'));
  wrapper.appendChild(greetCard);

  // ---- Grid de métricas ----
  const metricsGrid = document.createElement('div');
  metricsGrid.className = 'grid-4';

  const metrics = [
    { label: 'Hoje', value: formatMinutes(todayMinutes), icon: '⏱', color: 'var(--accent)' },
    { label: 'Esta semana', value: formatMinutes(weekMinutes), icon: '📅', color: 'var(--success)' },
    { label: 'Total acumulado', value: formatMinutes(totalMinutes), icon: '📚', color: 'var(--warning)' },
    { label: 'Sessões hoje', value: todaySessions, icon: '✅', color: 'var(--info)' },
  ];

  metrics.forEach(m => {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.textAlign = 'center';
    card.innerHTML = `
      <div style="font-size:28px;margin-bottom:6px">${m.icon}</div>
      <div style="font-size:22px;font-weight:700;color:${m.color}">${m.value}</div>
      <div class="text-xs text-muted" style="margin-top:4px">${m.label}</div>
    `;
    metricsGrid.appendChild(card);
  });
  wrapper.appendChild(metricsGrid);

  // ---- Ciclo ativo ----
  if (activeCycle) {
    const cycleCard = document.createElement('div');
    cycleCard.className = 'card';
    const cyclePct = pct(cycleStudied, activeCycle.totalPlannedMinutes);

    let subjectBars = '';
    const subjectsForBar = cycleSubjects.slice(0, 6);
    subjectsForBar.forEach(sub => {
      const subPct = pct(sub.studiedMinutes, sub.plannedMinutes);
      subjectBars += `
        <div class="flex items-center gap-2" style="margin-bottom:8px">
          <div class="color-dot" style="background:${sub.color}"></div>
          <div class="flex-1 text-sm">${sub.icon ?? ''} ${escapeHtml(sub.name)}</div>
          <div class="text-xs text-muted">${formatMinutes(sub.studiedMinutes)}/${formatMinutes(sub.plannedMinutes)}</div>
          <div class="progress-bar" style="width:80px">
            <div class="progress-bar-fill" style="width:${subPct}%;background:${sub.color}"></div>
          </div>
        </div>
      `;
    });

    cycleCard.innerHTML = `
      <div class="card-header">
        <div class="card-title">Ciclo ativo</div>
        <span class="badge badge-accent">Em andamento</span>
      </div>
      <div style="font-size:16px;font-weight:600;margin-bottom:4px">${escapeHtml(activeCycle.name)}</div>
      <div class="text-sm text-muted" style="margin-bottom:16px">${escapeHtml(activeCycle.category)}</div>
      <div class="flex items-center justify-between text-sm" style="margin-bottom:6px">
        <span class="text-muted">Progresso geral</span>
        <span class="font-semibold">${formatMinutes(cycleStudied)} / ${formatMinutes(activeCycle.totalPlannedMinutes)} (${cyclePct}%)</span>
      </div>
      <div class="progress-bar" style="height:8px;margin-bottom:20px">
        <div class="progress-bar-fill" style="width:${cyclePct}%"></div>
      </div>
      ${subjectBars}
    `;
    wrapper.appendChild(cycleCard);
  }

  // ---- Grid inferior: próxima matéria + Metas ----
  const bottomGrid = document.createElement('div');
  bottomGrid.className = 'grid-2';

  // Próxima matéria
  const nextCard = document.createElement('div');
  nextCard.className = 'card';
  const ns = timerState.nextSubject;
  const cs = timerState.currentSubject;
  nextCard.innerHTML = `
    <div class="card-title" style="margin-bottom:14px">Estudo atual</div>
    ${cs ? `
      <div class="flex items-center gap-3" style="margin-bottom:12px">
        <div style="width:40px;height:40px;border-radius:12px;background:${cs.color};display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0">${cs.icon ?? '📚'}</div>
        <div>
          <div style="font-weight:600">${escapeHtml(cs.name)}</div>
          <div class="text-xs text-muted">${formatMinutes(timerState.plannedMinutes)} previstos</div>
        </div>
      </div>
    ` : '<div class="text-sm text-muted">Nenhum ciclo ativo</div>'}
    ${ns ? `
      <div class="text-xs text-muted" style="margin-bottom:6px;text-transform:uppercase;letter-spacing:.05em">Próxima</div>
      <div class="flex items-center gap-2">
        <div class="color-dot" style="background:${ns.color}"></div>
        <span class="text-sm">${ns.icon ?? ''} ${escapeHtml(ns.name)}</span>
        <span class="text-xs text-muted">(${formatMinutes(timerState.nextSession?.plannedMinutes ?? 0)})</span>
      </div>
    ` : ''}
  `;
  bottomGrid.appendChild(nextCard);

  // Metas rápidas
  const goalsCard = document.createElement('div');
  goalsCard.className = 'card';
  const activeGoals = goals.filter(g => !g.completedAt).slice(0, 4);
  goalsCard.innerHTML = `
    <div class="card-header" style="margin-bottom:12px">
      <div class="card-title">Metas ativas</div>
      <button class="btn btn-ghost btn-sm" id="view-goals-btn">${Icons.chevronRight}</button>
    </div>
  `;
  if (activeGoals.length === 0) {
    goalsCard.innerHTML += '<div class="text-sm text-muted">Nenhuma meta cadastrada.</div>';
  } else {
    const goalsList = document.createElement('div');
    goalsList.className = 'flex flex-col gap-3';
    activeGoals.forEach(goal => {
      const goalPct = pct(goal.currentValue, goal.targetValue);
      const item = document.createElement('div');
      item.innerHTML = `
        <div class="flex items-center justify-between text-sm" style="margin-bottom:4px">
          <span>${escapeHtml(goal.label)}</span>
          <span class="text-muted">${goal.currentValue}/${goal.targetValue} ${goal.unit}</span>
        </div>
        <div class="progress-bar">
          <div class="progress-bar-fill ${goalPct >= 100 ? 'success' : ''}" style="width:${goalPct}%"></div>
        </div>
      `;
      goalsList.appendChild(item);
    });
    goalsCard.appendChild(goalsList);
  }
  goalsCard.querySelector('#view-goals-btn').addEventListener('click', () => uiStore.navigate('goals'));
  bottomGrid.appendChild(goalsCard);
  wrapper.appendChild(bottomGrid);

  // ---- Calendário Mensal ----
  wrapper.appendChild(buildMonthCalendar(allRecords));

  // ---- Histórico por matéria ----
  if (cycleSubjects.length > 0) {
    wrapper.appendChild(buildSubjectBreakdown(cycleSubjects, allRecords));
  }

  container.appendChild(wrapper);
}

function buildMonthCalendar(allRecords) {
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = '<div class="card-title" style="margin-bottom:16px">Calendário de estudos</div>';

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  // Agrupar minutos por data
  const byDate = {};
  allRecords.forEach(r => {
    const d = new Date(r.startedAt);
    if (d.getFullYear() === year && d.getMonth() === month) {
      const key = d.getDate();
      byDate[key] = (byDate[key] || 0) + r.studiedMinutes + r.extraMinutes;
    }
  });

  const maxMinutes = Math.max(...Object.values(byDate), 1);

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = now.getDate();

  const header = document.createElement('div');
  header.className = 'flex items-center justify-between';
  header.style.marginBottom = '12px';
  header.innerHTML = `
    <div style="font-size:15px;font-weight:600">${MONTHS_PT[month]} ${year}</div>
  `;
  card.appendChild(header);

  // Dias da semana
  const weekHeader = document.createElement('div');
  weekHeader.style.cssText = 'display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-bottom:6px';
  WEEKDAYS_SHORT_PT.forEach(d => {
    const cell = document.createElement('div');
    cell.className = 'text-xs text-muted';
    cell.style.cssText = 'text-align:center;padding:4px 0';
    cell.textContent = d;
    weekHeader.appendChild(cell);
  });
  card.appendChild(weekHeader);

  // Grid de dias
  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(7,1fr);gap:4px';

  // Células vazias no início
  for (let i = 0; i < firstDay; i++) {
    grid.appendChild(document.createElement('div'));
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const minutes = byDate[day] || 0;
    const intensity = minutes > 0 ? Math.max(0.2, minutes / maxMinutes) : 0;
    const isToday = day === today;

    const cell = document.createElement('div');
    cell.style.cssText = `
      aspect-ratio:1;border-radius:6px;display:flex;align-items:center;justify-content:center;
      font-size:11px;font-weight:${isToday ? '700' : '400'};
      background:${minutes > 0 ? `rgba(99,102,241,${intensity})` : 'var(--bg-input)'};
      color:${isToday ? 'var(--accent)' : minutes > 0 ? 'var(--text-primary)' : 'var(--text-muted)'};
      border:${isToday ? '2px solid var(--accent)' : '1px solid var(--border-subtle)'};
      cursor:${minutes > 0 ? 'pointer' : 'default'};
      transition:transform 0.1s ease;
    `;
    cell.textContent = day;
    if (minutes > 0) {
      cell.title = `${day}/${month + 1}: ${formatMinutes(minutes)} estudados`;
      cell.onmouseenter = () => cell.style.transform = 'scale(1.1)';
      cell.onmouseleave = () => cell.style.transform = 'scale(1)';
    }
    grid.appendChild(cell);
  }

  card.appendChild(grid);

  // Legenda
  const legend = document.createElement('div');
  legend.className = 'flex items-center gap-2 text-xs text-muted';
  legend.style.marginTop = '12px';
  legend.innerHTML = `
    <span>Menos</span>
    ${[0.1, 0.3, 0.55, 0.8, 1].map(o =>
      `<div style="width:14px;height:14px;border-radius:3px;background:rgba(99,102,241,${o})"></div>`
    ).join('')}
    <span>Mais</span>
  `;
  card.appendChild(legend);
  return card;
}

function buildSubjectBreakdown(subjects, allRecords) {
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = '<div class="card-title" style="margin-bottom:16px">Horas por matéria (ciclo atual)</div>';

  const list = document.createElement('div');
  list.className = 'flex flex-col gap-3';

  const sorted = [...subjects].sort((a, b) => b.studiedMinutes - a.studiedMinutes);
  const total = sorted.reduce((s, sub) => s + sub.studiedMinutes, 0) || 1;

  sorted.forEach(sub => {
    const subPct = Math.round((sub.studiedMinutes / total) * 100);
    const row = document.createElement('div');
    row.innerHTML = `
      <div class="flex items-center gap-2" style="margin-bottom:5px">
        <div class="color-dot" style="background:${sub.color}"></div>
        <span class="flex-1 text-sm">${sub.icon ?? ''} ${escapeHtml(sub.name)}</span>
        <span class="text-xs text-muted">${formatMinutes(sub.studiedMinutes)} (${subPct}%)</span>
      </div>
      <div class="progress-bar">
        <div class="progress-bar-fill" style="width:${pct(sub.studiedMinutes, sub.plannedMinutes)}%;background:${sub.color}"></div>
      </div>
    `;
    list.appendChild(row);
  });

  card.appendChild(list);
  return card;
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str ?? '';
  return d.innerHTML;
}
