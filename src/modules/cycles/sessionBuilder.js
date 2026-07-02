// ============================================================
// MÓDULO CYCLES — Construtor de sequência de sessões
// Permite ao usuário montar manualmente a ordem exata de estudo:
// Português 1h -> Matemática 1h -> Informática 2h -> Português 30min...
// ============================================================

import { CycleSessionRepo, SubjectRepo, CycleRepo } from '../../db/database.js';
import { uuid, formatMinutes, hexWithAlpha } from '../../utils/index.js';
import { Icons, showToast, confirmDialog } from '../../shared/components/ui.js';

/**
 * Renderiza o construtor de sequência dentro de um container.
 * @param {HTMLElement} container
 * @param {object} cycle
 * @param {Array} subjects - matérias do ciclo
 * @param {function} onChange - callback após qualquer alteração persistida
 */
export async function renderSessionBuilder(container, cycle, subjects, onChange) {
  container.innerHTML = '';

  if (subjects.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'text-sm text-muted';
    empty.style.padding = '16px 0';
    empty.textContent = 'Adicione ao menos uma matéria antes de montar a sequência de sessões.';
    container.appendChild(empty);
    return;
  }

  let sessions = await CycleSessionRepo.getByCycle(cycle.id);

  const wrapper = document.createElement('div');
  wrapper.className = 'flex flex-col gap-3';

  // ---- Barra de adicionar nova sessão ----
  const addRow = document.createElement('div');
  addRow.className = 'card';
  addRow.style.padding = '12px';

  const addForm = document.createElement('div');
  addForm.className = 'flex items-center gap-2';
  addForm.style.flexWrap = 'wrap';

  const subjectSelect = document.createElement('select');
  subjectSelect.className = 'form-select';
  subjectSelect.style.flex = '1 1 160px';
  subjects.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.icon ?? ''} ${s.name}`;
    subjectSelect.appendChild(opt);
  });

  const hoursInput = document.createElement('input');
  hoursInput.type = 'number';
  hoursInput.min = '0';
  hoursInput.placeholder = 'h';
  hoursInput.className = 'form-input';
  hoursInput.style.width = '64px';
  hoursInput.value = '1';

  const minutesInput = document.createElement('input');
  minutesInput.type = 'number';
  minutesInput.min = '0';
  minutesInput.max = '59';
  minutesInput.placeholder = 'min';
  minutesInput.className = 'form-input';
  minutesInput.style.width = '64px';
  minutesInput.value = '0';

  const addBtn = document.createElement('button');
  addBtn.className = 'btn btn-primary btn-sm';
  addBtn.innerHTML = `${Icons.plus} Adicionar à sequência`;
  addBtn.style.gap = '6px';

  addForm.appendChild(subjectSelect);
  addForm.appendChild(hoursInput);
  addForm.appendChild(minutesInput);
  addForm.appendChild(addBtn);
  addRow.appendChild(addForm);
  wrapper.appendChild(addRow);

  // ---- Lista de sessões (sequência) ----
  const listEl = document.createElement('div');
  listEl.className = 'flex flex-col gap-2';
  wrapper.appendChild(listEl);

  // ---- Resumo total ----
  const summaryEl = document.createElement('div');
  summaryEl.className = 'text-sm text-muted';
  summaryEl.style.cssText = 'padding-top:8px;border-top:1px solid var(--border-subtle);margin-top:4px';
  wrapper.appendChild(summaryEl);

  container.appendChild(wrapper);

  function subjectFor(id) {
    return subjects.find(s => s.id === id);
  }

  function renderList() {
    listEl.innerHTML = '';

    if (sessions.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-sm text-muted';
      empty.style.padding = '12px 0';
      empty.textContent = 'Nenhuma sessão na sequência ainda. Adicione usando o formulário acima.';
      listEl.appendChild(empty);
      summaryEl.textContent = '';
      return;
    }

    sessions.forEach((session, idx) => {
      const subject = subjectFor(session.subjectId);
      const row = document.createElement('div');
      row.className = 'flex items-center gap-3';
      row.draggable = true;
      row.dataset.index = idx;
      row.style.cssText = `
        background: var(--bg-card); border: 1px solid var(--border-subtle);
        border-radius: 10px; padding: 10px 12px; cursor: grab;
        transition: all 0.15s ease;
      `;

      const isCurrent = idx === cycle.currentSessionIndex;
      if (isCurrent) {
        row.style.borderColor = 'var(--accent)';
        row.style.background = 'var(--accent-light)';
      }

      const orderBadge = document.createElement('div');
      orderBadge.style.cssText = `
        width: 26px; height: 26px; border-radius: 50%; flex-shrink: 0;
        display: flex; align-items: center; justify-content: center;
        font-size: 12px; font-weight: 600; color: white;
        background: ${subject?.color ?? '#6366f1'};
      `;
      orderBadge.textContent = idx + 1;

      const info = document.createElement('div');
      info.className = 'flex-1';
      info.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px">
          <span style="font-size:14px;font-weight:500">${subject?.icon ?? ''} ${subject?.name ?? '(matéria removida)'}</span>
          ${isCurrent ? '<span class="badge badge-accent">atual</span>' : ''}
        </div>
        <div class="text-xs text-muted">${formatMinutes(session.plannedMinutes)} previstos</div>
      `;

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-1';

      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-icon btn-ghost btn-sm';
      editBtn.innerHTML = Icons.edit;
      editBtn.title = 'Editar duração';
      editBtn.addEventListener('click', () => editSessionDuration(session));

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-icon btn-ghost btn-sm';
      delBtn.innerHTML = Icons.trash;
      delBtn.style.color = 'var(--danger)';
      delBtn.title = 'Remover da sequência';
      delBtn.addEventListener('click', () => removeSession(idx));

      const dragHandle = document.createElement('div');
      dragHandle.style.cssText = 'color:var(--text-muted);cursor:grab;padding:0 4px';
      dragHandle.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>`;

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      row.appendChild(dragHandle);
      row.appendChild(orderBadge);
      row.appendChild(info);
      row.appendChild(actions);

      // ---- Drag and drop reordering ----
      row.addEventListener('dragstart', e => {
        e.dataTransfer.setData('text/plain', String(idx));
        row.style.opacity = '0.4';
      });
      row.addEventListener('dragend', () => { row.style.opacity = '1'; });
      row.addEventListener('dragover', e => {
        e.preventDefault();
        row.style.borderColor = 'var(--accent)';
      });
      row.addEventListener('dragleave', () => {
        if (!isCurrent) row.style.borderColor = 'var(--border-subtle)';
      });
      row.addEventListener('drop', async e => {
        e.preventDefault();
        const fromIdx = parseInt(e.dataTransfer.getData('text/plain'));
        const toIdx = idx;
        if (fromIdx === toIdx) return;
        await reorderSessions(fromIdx, toIdx);
      });

      listEl.appendChild(row);
    });

    const totalMinutes = sessions.reduce((sum, s) => sum + s.plannedMinutes, 0);
    summaryEl.textContent = `Total: ${sessions.length} sessões · ${formatMinutes(totalMinutes)} previstos no ciclo`;
  }

  async function persistOrder() {
    sessions.forEach((s, i) => { s.order = i; });
    await CycleSessionRepo.putMany(sessions);

    const totalMinutes = sessions.reduce((sum, s) => sum + s.plannedMinutes, 0);
    const updatedCycle = { ...cycle, totalPlannedMinutes: totalMinutes, updatedAt: Date.now() };
    await CycleRepo.put(updatedCycle);
    cycle.totalPlannedMinutes = totalMinutes;

    renderList();
    onChange?.();
  }

  async function reorderSessions(fromIdx, toIdx) {
    const [moved] = sessions.splice(fromIdx, 1);
    sessions.splice(toIdx, 0, moved);
    await persistOrder();
  }

  async function removeSession(idx) {
    confirmDialog(
      'Remover sessão',
      'Tem certeza que deseja remover esta sessão da sequência?',
      async () => {
        sessions.splice(idx, 1);
        await persistOrder();
        showToast('success', 'Sessão removida da sequência.');
      },
      true
    );
  }

  function editSessionDuration(session) {
    const totalMin = session.plannedMinutes;
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal-box" style="max-width:380px">
        <h2 class="modal-title">Editar duração</h2>
        <div class="flex gap-3" style="margin-top:8px">
          <div class="form-group" style="flex:1">
            <label class="form-label">Horas</label>
            <input type="number" min="0" class="form-input" id="edit-h" value="${h}" />
          </div>
          <div class="form-group" style="flex:1">
            <label class="form-label">Minutos</label>
            <input type="number" min="0" max="59" class="form-input" id="edit-m" value="${m}" />
          </div>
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
      const newH = parseInt(overlay.querySelector('#edit-h').value) || 0;
      const newM = parseInt(overlay.querySelector('#edit-m').value) || 0;
      const newTotal = newH * 60 + newM;
      if (newTotal <= 0) {
        showToast('error', 'A duração deve ser maior que zero.');
        return;
      }
      session.plannedMinutes = newTotal;
      await persistOrder();
      overlay.remove();
      showToast('success', 'Duração atualizada.');
    });
  }

  // ---- Handler de adicionar nova sessão ----
  addBtn.addEventListener('click', async () => {
    const subjectId = subjectSelect.value;
    const h = parseInt(hoursInput.value) || 0;
    const m = parseInt(minutesInput.value) || 0;
    const totalMinutes = h * 60 + m;

    if (!subjectId) {
      showToast('error', 'Selecione uma matéria.');
      return;
    }
    if (totalMinutes <= 0) {
      showToast('error', 'Informe uma duração maior que zero.');
      return;
    }

    const newSession = {
      id: uuid(),
      cycleId: cycle.id,
      subjectId,
      plannedMinutes: totalMinutes,
      order: sessions.length,
    };
    sessions.push(newSession);
    await persistOrder();

    hoursInput.value = '1';
    minutesInput.value = '0';
    showToast('success', 'Sessão adicionada à sequência.');
  });

  renderList();
}
