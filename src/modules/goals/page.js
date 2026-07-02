// ============================================================
// MÓDULO GOALS — Metas personalizadas (rota: goals)
// Tipos: horas, questões, matérias, checklist
// ============================================================

import { registerPage } from '../../app.js';
import { GoalRepo, SubjectRepo, CycleRepo } from '../../db/database.js';
import { Icons, showToast, confirmDialog, pct, formatMinutes } from '../../shared/components/ui.js';
import { uuid } from '../../utils/index.js';

registerPage('goals', (container) => {
  renderGoalsPage(container);
  return () => {};
});

async function renderGoalsPage(container) {
  container.innerHTML = '<div class="skeleton" style="height:120px;border-radius:16px"></div>';

  const [goals, cycles] = await Promise.all([GoalRepo.getAll(), CycleRepo.getAll()]);

  container.innerHTML = '';
  const wrapper = document.createElement('div');
  wrapper.className = 'animate-fade-in';
  wrapper.style.maxWidth = '760px';
  wrapper.style.margin = '0 auto';

  // ---- Header ----
  const header = document.createElement('div');
  header.className = 'flex items-center justify-between';
  header.style.cssText = 'margin-bottom:20px;flex-wrap:wrap;gap:12px';
  header.innerHTML = `
    <div>
      <h2 style="font-size:20px;font-weight:600">Metas</h2>
      <p class="text-sm text-muted">Defina metas de horas, questões, matérias ou checklists. O app não sugere metas automaticamente.</p>
    </div>
  `;
  const newBtn = document.createElement('button');
  newBtn.className = 'btn btn-primary';
  newBtn.innerHTML = `${Icons.plus} Nova meta`;
  newBtn.style.gap = '6px';
  newBtn.addEventListener('click', () => openGoalModal(null, cycles, () => renderGoalsPage(container)));
  header.appendChild(newBtn);
  wrapper.appendChild(header);

  if (goals.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `
      <div class="empty-state-icon">🎯</div>
      <div class="empty-state-title">Nenhuma meta cadastrada</div>
      <div class="empty-state-desc">Crie metas personalizadas para acompanhar seu progresso de horas, questões, matérias ou checklists.</div>
    `;
    const btn = document.createElement('button');
    btn.className = 'btn btn-primary';
    btn.textContent = 'Criar primeira meta';
    btn.addEventListener('click', () => openGoalModal(null, cycles, () => renderGoalsPage(container)));
    empty.appendChild(btn);
    wrapper.appendChild(empty);
    container.appendChild(wrapper);
    return;
  }

  const active = goals.filter(g => !g.completedAt);
  const completed = goals.filter(g => g.completedAt);

  if (active.length > 0) {
    const section = buildGoalSection('Metas ativas', active, cycles, container);
    wrapper.appendChild(section);
  }

  if (completed.length > 0) {
    const section = buildGoalSection('Concluídas', completed, cycles, container, true);
    wrapper.appendChild(section);
  }

  container.appendChild(wrapper);
}

function buildGoalSection(title, goals, cycles, container, isCompleted = false) {
  const section = document.createElement('div');
  section.style.marginBottom = '24px';

  const label = document.createElement('div');
  label.className = 'text-xs text-muted font-semibold';
  label.style.cssText = 'text-transform:uppercase;letter-spacing:.06em;margin-bottom:10px';
  label.textContent = title;
  section.appendChild(label);

  goals.forEach(goal => {
    const card = buildGoalCard(goal, isCompleted, cycles, container);
    section.appendChild(card);
  });

  return section;
}

function buildGoalCard(goal, isCompleted, cycles, container) {
  const card = document.createElement('div');
  card.className = 'card';
  card.style.marginBottom = '12px';
  card.style.opacity = isCompleted ? '0.7' : '1';

  const goalPct = goal.type === 'checklist'
    ? pct(goal.checklist?.filter(i => i.done).length ?? 0, goal.checklist?.length ?? 1)
    : pct(goal.currentValue, goal.targetValue);

  const periodLabel = { daily: 'Diária', weekly: 'Semanal', monthly: 'Mensal', cycle: 'Por ciclo' }[goal.period] ?? goal.period;
  const typeLabel = { hours: '⏱ Horas', questions: '📝 Questões', subject: '📚 Matéria', checklist: '✅ Checklist' }[goal.type] ?? goal.type;

  const header = document.createElement('div');
  header.className = 'flex items-start justify-between';
  header.style.marginBottom = '12px';
  header.innerHTML = `
    <div>
      <div style="font-size:15px;font-weight:500">${escapeHtml(goal.label)}</div>
      <div class="text-xs text-muted" style="margin-top:2px">${typeLabel} · ${periodLabel}${goal.dueDate ? ` · até ${new Date(goal.dueDate).toLocaleDateString('pt-BR')}` : ''}</div>
    </div>
    <div class="flex gap-1">
      ${isCompleted ? '' : `<button class="btn btn-icon btn-ghost btn-sm edit-goal-btn">${Icons.edit}</button>`}
      <button class="btn btn-icon btn-ghost btn-sm delete-goal-btn" style="color:var(--danger)">${Icons.trash}</button>
    </div>
  `;
  card.appendChild(header);

  if (goal.type === 'checklist' && goal.checklist?.length > 0) {
    const list = document.createElement('div');
    list.className = 'flex flex-col gap-2';
    list.style.marginBottom = '12px';
    goal.checklist.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-2';
      row.style.cssText = 'padding:4px 0;cursor:pointer';
      row.innerHTML = `
        <div style="width:18px;height:18px;border-radius:4px;border:1.5px solid ${item.done ? 'var(--success)' : 'var(--border-default)'};background:${item.done ? 'var(--success-light)' : 'transparent'};display:flex;align-items:center;justify-content:center;flex-shrink:0">
          ${item.done ? `<span style="color:var(--success);font-size:12px">${Icons.check}</span>` : ''}
        </div>
        <span class="text-sm" style="text-decoration:${item.done ? 'line-through' : 'none'};color:${item.done ? 'var(--text-muted)' : 'var(--text-primary)'}">${escapeHtml(item.text)}</span>
      `;
      row.addEventListener('click', async () => {
        if (isCompleted) return;
        goal.checklist[idx].done = !goal.checklist[idx].done;
        const doneCnt = goal.checklist.filter(i => i.done).length;
        goal.currentValue = doneCnt;
        if (doneCnt === goal.checklist.length) goal.completedAt = Date.now();
        goal.updatedAt = Date.now();
        await GoalRepo.put(goal);
        renderGoalsPage(container);
      });
      list.appendChild(row);
    });
    card.appendChild(list);
  } else if (goal.type !== 'checklist') {
    const valueRow = document.createElement('div');
    valueRow.className = 'flex items-center gap-3';
    valueRow.style.marginBottom = '10px';
    valueRow.innerHTML = `
      <div style="font-size:22px;font-weight:700;color:var(--accent)">${goal.currentValue}</div>
      <div class="text-muted">/</div>
      <div style="font-size:16px;font-weight:500">${goal.targetValue} ${goal.unit}</div>
    `;
    if (!isCompleted) {
      const updateBtn = document.createElement('button');
      updateBtn.className = 'btn btn-secondary btn-sm';
      updateBtn.style.marginLeft = 'auto';
      updateBtn.textContent = '+ Atualizar';
      updateBtn.addEventListener('click', () => openUpdateValueModal(goal, () => renderGoalsPage(container)));
      valueRow.appendChild(updateBtn);
    }
    card.appendChild(valueRow);
  }

  // Barra de progresso
  const bar = document.createElement('div');
  bar.className = 'progress-bar';
  bar.innerHTML = `<div class="progress-bar-fill ${goalPct >= 100 ? 'success' : ''}" style="width:${goalPct}%"></div>`;
  card.appendChild(bar);

  const pctLabel = document.createElement('div');
  pctLabel.className = 'text-xs text-muted';
  pctLabel.style.cssText = 'text-align:right;margin-top:4px';
  pctLabel.textContent = `${goalPct}%${isCompleted ? ' — Concluída! 🎉' : ''}`;
  card.appendChild(pctLabel);

  // Event handlers
  card.querySelector('.delete-goal-btn').addEventListener('click', () => {
    confirmDialog('Excluir meta', `Excluir "${goal.label}"?`, async () => {
      await GoalRepo.delete(goal.id);
      showToast('success', 'Meta excluída.');
      renderGoalsPage(container);
    }, true);
  });

  const editBtn = card.querySelector('.edit-goal-btn');
  if (editBtn) {
    editBtn.addEventListener('click', () => openGoalModal(goal, cycles, () => renderGoalsPage(container)));
  }

  return card;
}

function openGoalModal(existingGoal, cycles, onSaved) {
  const isEdit = !!existingGoal;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'modal-box';
  modal.style.maxWidth = '500px';

  const checklistItems = existingGoal?.checklist ? [...existingGoal.checklist] : [];

  const typeOptions = [
    { value: 'hours', label: '⏱ Horas de estudo' },
    { value: 'questions', label: '📝 Questões resolvidas' },
    { value: 'subject', label: '📚 Meta por matéria' },
    { value: 'checklist', label: '✅ Checklist' },
  ];

  const periodOptions = [
    { value: 'daily', label: 'Diária' },
    { value: 'weekly', label: 'Semanal' },
    { value: 'monthly', label: 'Mensal' },
    { value: 'cycle', label: 'Por ciclo' },
  ];

  let currentType = existingGoal?.type ?? 'hours';

  function renderModal() {
    modal.innerHTML = `
      <h2 class="modal-title">${isEdit ? 'Editar meta' : 'Nova meta'}</h2>
      <p class="modal-subtitle">O app não sugere metas automaticamente — você define o que acompanhar.</p>
      <div class="flex flex-col gap-4">
        <div class="form-group">
          <label class="form-label">Nome / descrição</label>
          <input type="text" class="form-input" id="goal-label" placeholder="Ex: Estudar 30h esta semana, Resolver 200 questões..." value="${escapeHtml(existingGoal?.label ?? '')}" />
        </div>
        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Tipo</label>
            <select class="form-select" id="goal-type">
              ${typeOptions.map(o => `<option value="${o.value}" ${o.value === currentType ? 'selected' : ''}>${o.label}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Período</label>
            <select class="form-select" id="goal-period">
              ${periodOptions.map(o => `<option value="${o.value}" ${o.value === (existingGoal?.period ?? 'weekly') ? 'selected' : ''}>${o.label}</option>`).join('')}
            </select>
          </div>
        </div>
        ${currentType !== 'checklist' ? `
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">Meta (quantidade)</label>
              <input type="number" min="1" class="form-input" id="goal-target" value="${existingGoal?.targetValue ?? 10}" />
            </div>
            <div class="form-group">
              <label class="form-label">Unidade</label>
              <input type="text" class="form-input" id="goal-unit" placeholder="horas, questões, páginas..." value="${escapeHtml(existingGoal?.unit ?? (currentType === 'hours' ? 'horas' : 'questões'))}" />
            </div>
          </div>
        ` : `
          <div class="form-group">
            <label class="form-label">Itens do checklist</label>
            <div id="checklist-items" class="flex flex-col gap-2" style="margin-bottom:8px">
              ${checklistItems.map((item, i) => `
                <div class="flex items-center gap-2" data-idx="${i}">
                  <input type="text" class="form-input checklist-item-text" style="flex:1;padding:6px 10px;font-size:13px" value="${escapeHtml(item.text)}" placeholder="Item..." />
                  <button class="btn btn-icon btn-ghost btn-sm remove-checklist-item" style="color:var(--danger)">${Icons.trash}</button>
                </div>
              `).join('')}
            </div>
            <button class="btn btn-ghost btn-sm" id="add-checklist-item" style="gap:4px">${Icons.plus} Adicionar item</button>
          </div>
        `}
        <div class="form-group">
          <label class="form-label">Prazo <span class="text-muted">(opcional)</span></label>
          <input type="date" class="form-input" id="goal-due" value="${existingGoal?.dueDate ? new Date(existingGoal.dueDate).toISOString().split('T')[0] : ''}" />
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="cancel-btn">Cancelar</button>
        <button class="btn btn-primary" id="save-btn">${isEdit ? 'Salvar' : 'Criar meta'}</button>
      </div>
    `;

    modal.querySelector('#goal-type').addEventListener('change', (e) => {
      currentType = e.target.value;
      renderModal();
    });

    // Checklist handlers
    if (currentType === 'checklist') {
      modal.querySelector('#add-checklist-item').addEventListener('click', () => {
        checklistItems.push({ id: uuid(), text: '', done: false });
        renderModal();
      });
      modal.querySelectorAll('.remove-checklist-item').forEach((btn, i) => {
        btn.addEventListener('click', () => { checklistItems.splice(i, 1); renderModal(); });
      });
      // Sincronizar texto
      modal.querySelectorAll('.checklist-item-text').forEach((inp, i) => {
        inp.addEventListener('input', e => { if (checklistItems[i]) checklistItems[i].text = e.target.value; });
      });
    }

    modal.querySelector('#cancel-btn').addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });

    modal.querySelector('#save-btn').addEventListener('click', async () => {
      const label = modal.querySelector('#goal-label').value.trim();
      if (!label) { showToast('error', 'Informe o nome da meta.'); return; }

      const type = modal.querySelector('#goal-type').value;
      const period = modal.querySelector('#goal-period').value;
      const dueInput = modal.querySelector('#goal-due').value;
      const now = Date.now();

      let targetValue = 0, unit = '', checklist = undefined;
      if (type === 'checklist') {
        checklist = checklistItems.filter(i => i.text.trim());
        if (checklist.length === 0) { showToast('error', 'Adicione ao menos um item ao checklist.'); return; }
        targetValue = checklist.length;
        unit = 'itens';
      } else {
        targetValue = parseInt(modal.querySelector('#goal-target').value) || 1;
        unit = modal.querySelector('#goal-unit').value.trim() || 'itens';
      }

      const goal = {
        id: existingGoal?.id ?? uuid(),
        type, period, label, targetValue, unit,
        currentValue: existingGoal?.currentValue ?? 0,
        checklist,
        dueDate: dueInput ? new Date(dueInput).getTime() : undefined,
        completedAt: existingGoal?.completedAt,
        createdAt: existingGoal?.createdAt ?? now,
        updatedAt: now,
      };

      await GoalRepo.put(goal);
      overlay.remove();
      showToast('success', isEdit ? 'Meta atualizada!' : 'Meta criada!');
      onSaved?.();
    });
  }

  renderModal();
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
}

function openUpdateValueModal(goal, onSaved) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box" style="max-width:380px">
      <h2 class="modal-title">Atualizar progresso</h2>
      <p class="modal-subtitle">${escapeHtml(goal.label)}</p>
      <div class="form-group">
        <label class="form-label">Valor atual (${goal.unit})</label>
        <input type="number" min="0" class="form-input" id="current-val" value="${goal.currentValue}" />
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="cancel">Cancelar</button>
        <button class="btn btn-primary" id="save">Salvar</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('#cancel').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
  overlay.querySelector('#save').addEventListener('click', async () => {
    const val = parseFloat(overlay.querySelector('#current-val').value) || 0;
    goal.currentValue = val;
    if (val >= goal.targetValue) goal.completedAt = Date.now();
    goal.updatedAt = Date.now();
    await GoalRepo.put(goal);
    overlay.remove();
    showToast('success', val >= goal.targetValue ? '🎉 Meta concluída!' : 'Progresso atualizado!');
    onSaved?.();
  });
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str ?? '';
  return d.innerHTML;
}
