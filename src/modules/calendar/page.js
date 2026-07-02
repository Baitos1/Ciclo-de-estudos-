// ============================================================
// MÓDULO CALENDAR — Calendário mensal de histórico (rota: calendar)
// ============================================================

import { registerPage } from '../../app.js';
import { StudyRecordRepo, SubjectRepo } from '../../db/database.js';
import { Icons, formatMinutes } from '../../shared/components/ui.js';
import { MONTHS_PT, WEEKDAYS_SHORT_PT } from '../../utils/index.js';

registerPage('calendar', (container) => {
  let currentYear = new Date().getFullYear();
  let currentMonth = new Date().getMonth();
  renderCalendarPage(container, currentYear, currentMonth);
  return () => {};
});

async function renderCalendarPage(container, year, month) {
  container.innerHTML = '<div class="skeleton" style="height:400px;border-radius:16px"></div>';

  const allRecords = await StudyRecordRepo.getAll();

  const subjectIds = [...new Set(allRecords.map(r => r.subjectId))];
  const subjects = new Map();
  for (const id of subjectIds) {
    const s = await SubjectRepo.get(id);
    if (s) subjects.set(id, s);
  }

  // Agrupar por data (YYYY-MM-DD) → array de records
  const byDate = {};
  allRecords.forEach(r => {
    const d = new Date(r.startedAt);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    if (!byDate[key]) byDate[key] = [];
    byDate[key].push(r);
  });

  container.innerHTML = '';
  const wrapper = document.createElement('div');
  wrapper.className = 'flex flex-col gap-5 animate-fade-in';
  wrapper.style.maxWidth = '800px';
  wrapper.style.margin = '0 auto';

  // ---- Header com navegação de mês ----
  const nav = document.createElement('div');
  nav.className = 'card flex items-center justify-between';
  nav.style.padding = '12px 20px';

  const prevBtn = document.createElement('button');
  prevBtn.className = 'btn btn-icon btn-ghost';
  prevBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`;
  prevBtn.addEventListener('click', () => {
    let m = month - 1;
    let y = year;
    if (m < 0) { m = 11; y--; }
    renderCalendarPage(container, y, m);
  });

  const monthLabel = document.createElement('div');
  monthLabel.style.cssText = 'font-size:18px;font-weight:600';
  monthLabel.textContent = `${MONTHS_PT[month]} ${year}`;

  const nextBtn = document.createElement('button');
  nextBtn.className = 'btn btn-icon btn-ghost';
  nextBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;
  nextBtn.addEventListener('click', () => {
    let m = month + 1;
    let y = year;
    if (m > 11) { m = 0; y++; }
    renderCalendarPage(container, y, m);
  });

  const todayBtn = document.createElement('button');
  todayBtn.className = 'btn btn-ghost btn-sm';
  todayBtn.textContent = 'Hoje';
  todayBtn.addEventListener('click', () => {
    renderCalendarPage(container, new Date().getFullYear(), new Date().getMonth());
  });

  nav.appendChild(prevBtn);
  nav.appendChild(monthLabel);
  nav.appendChild(nextBtn);
  nav.appendChild(todayBtn);
  wrapper.appendChild(nav);

  // ---- Grid do calendário ----
  const calCard = document.createElement('div');
  calCard.className = 'card';

  // Dias da semana
  const weekHeader = document.createElement('div');
  weekHeader.style.cssText = 'display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-bottom:8px';
  WEEKDAYS_SHORT_PT.forEach(d => {
    const cell = document.createElement('div');
    cell.className = 'text-xs text-muted';
    cell.style.cssText = 'text-align:center;padding:4px;font-weight:500';
    cell.textContent = d;
    weekHeader.appendChild(cell);
  });
  calCard.appendChild(weekHeader);

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const todayDate = today.getDate();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;

  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(7,1fr);gap:4px';

  // Células vazias no início
  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.style.minHeight = '72px';
    grid.appendChild(empty);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const dayRecords = byDate[dateKey] ?? [];
    const totalMin = dayRecords.reduce((s, r) => s + r.studiedMinutes + r.extraMinutes, 0);
    const isToday = isCurrentMonth && day === todayDate;
    const hasStudy = dayRecords.length > 0;

    const cell = document.createElement('div');
    cell.style.cssText = `
      min-height:72px;border-radius:10px;padding:6px;
      background:${isToday ? 'var(--accent-light)' : hasStudy ? 'var(--bg-input)' : 'transparent'};
      border:${isToday ? '2px solid var(--accent)' : '1px solid ' + (hasStudy ? 'var(--border-default)' : 'transparent')};
      cursor:${hasStudy ? 'pointer' : 'default'};
      transition:all 0.15s ease;
      vertical-align:top;
    `;

    const dayNum = document.createElement('div');
    dayNum.style.cssText = `
      font-size:13px;font-weight:${isToday ? '700' : '500'};
      color:${isToday ? 'var(--accent)' : 'var(--text-primary)'};
      margin-bottom:4px;
    `;
    dayNum.textContent = day;
    cell.appendChild(dayNum);

    if (hasStudy) {
      const minLabel = document.createElement('div');
      minLabel.style.cssText = 'font-size:11px;font-weight:600;color:var(--accent);margin-bottom:4px';
      minLabel.textContent = formatMinutes(totalMin);
      cell.appendChild(minLabel);

      // Pontos coloridos por matéria (até 4)
      const dotsRow = document.createElement('div');
      dotsRow.className = 'flex';
      dotsRow.style.cssText = 'gap:2px;flex-wrap:wrap';
      const uniqueSubIds = [...new Set(dayRecords.map(r => r.subjectId))].slice(0, 4);
      uniqueSubIds.forEach(id => {
        const sub = subjects.get(id);
        const dot = document.createElement('div');
        dot.style.cssText = `width:6px;height:6px;border-radius:50%;background:${sub?.color ?? 'var(--accent)'}`;
        dot.title = sub?.name ?? '';
        dotsRow.appendChild(dot);
      });
      cell.appendChild(dotsRow);

      cell.onmouseenter = () => { if (!isToday) cell.style.background = 'var(--bg-card-hover)'; };
      cell.onmouseleave = () => { if (!isToday) cell.style.background = hasStudy ? 'var(--bg-input)' : 'transparent'; };

      cell.addEventListener('click', () => showDayDetail(dateKey, dayRecords, subjects, day, month, year));
    }

    grid.appendChild(cell);
  }

  calCard.appendChild(grid);
  wrapper.appendChild(calCard);

  // ---- Resumo do mês ----
  const monthPrefix = `${year}-${String(month+1).padStart(2,'0')}`;
  const monthRecords = allRecords.filter(r => {
    const d = new Date(r.startedAt);
    return d.getFullYear() === year && d.getMonth() === month;
  });
  const monthMinutes = monthRecords.reduce((s, r) => s + r.studiedMinutes + r.extraMinutes, 0);
  const daysStudied = new Set(monthRecords.map(r => new Date(r.startedAt).getDate())).size;

  if (monthMinutes > 0) {
    const summary = document.createElement('div');
    summary.className = 'card';
    summary.innerHTML = `
      <div class="card-title" style="margin-bottom:14px">Resumo de ${MONTHS_PT[month]}</div>
      <div class="grid-3">
        <div style="text-align:center">
          <div style="font-size:24px;font-weight:700;color:var(--accent)">${formatMinutes(monthMinutes)}</div>
          <div class="text-xs text-muted">Total estudado</div>
        </div>
        <div style="text-align:center">
          <div style="font-size:24px;font-weight:700;color:var(--success)">${daysStudied}</div>
          <div class="text-xs text-muted">Dias com estudo</div>
        </div>
        <div style="text-align:center">
          <div style="font-size:24px;font-weight:700;color:var(--warning)">${monthRecords.length}</div>
          <div class="text-xs text-muted">Sessões</div>
        </div>
      </div>
    `;
    wrapper.appendChild(summary);
  }

  container.appendChild(wrapper);
}

function showDayDetail(dateKey, records, subjects, day, month, year) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const totalMin = records.reduce((s, r) => s + r.studiedMinutes + r.extraMinutes, 0);

  let rows = '';
  records.sort((a, b) => a.startedAt - b.startedAt).forEach(r => {
    const sub = subjects.get(r.subjectId);
    const startTime = new Date(r.startedAt);
    const endTime = new Date(r.endedAt);
    const fmt = d => `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    const total = r.studiedMinutes + r.extraMinutes;
    rows += `
      <div class="flex items-center gap-3" style="padding:10px 0;border-bottom:1px solid var(--border-subtle)">
        <div style="width:10px;height:10px;border-radius:50%;background:${sub?.color ?? '#666'};flex-shrink:0"></div>
        <div class="flex-1">
          <div style="font-size:14px;font-weight:500">${sub?.icon ?? ''} ${escapeHtml(sub?.name ?? 'Matéria removida')}</div>
          <div class="text-xs text-muted">${fmt(startTime)} – ${fmt(endTime)}${r.isManual ? ' · manual' : ''}</div>
        </div>
        <div style="font-size:13px;font-weight:600">
          ${formatMinutes(total)}
          ${r.extraMinutes > 0 ? `<div class="text-xs" style="color:var(--warning)">+${formatMinutes(r.extraMinutes)}</div>` : ''}
        </div>
      </div>
    `;
  });

  overlay.innerHTML = `
    <div class="modal-box" style="max-width:460px">
      <h2 class="modal-title">${day} de ${MONTHS_PT[month]} de ${year}</h2>
      <p class="modal-subtitle">${formatMinutes(totalMin)} estudados · ${records.length} sessão${records.length !== 1 ? 'ões' : ''}</p>
      <div>${rows}</div>
      <div class="modal-footer">
        <button class="btn btn-primary" id="close-btn">Fechar</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  overlay.querySelector('#close-btn').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str ?? '';
  return d.innerHTML;
}
