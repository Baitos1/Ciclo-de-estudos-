// ============================================================
// MÓDULO CYCLES — Modal de criação/edição de ciclo
// ============================================================

import { CycleRepo } from '../../db/database.js';
import { uuid } from '../../utils/index.js';
import { showToast } from '../../shared/components/ui.js';

/**
 * Abre modal para criar ou editar um ciclo.
 * @param {object|null} existingCycle - ciclo existente (edição) ou null (criação)
 * @param {function} onSaved - callback(cycle) após salvar
 */
export function openCycleModal(existingCycle, onSaved) {
  const isEdit = !!existingCycle;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'modal-box';
  modal.style.maxWidth = '480px';

  modal.innerHTML = `
    <h2 class="modal-title">${isEdit ? 'Editar Ciclo' : 'Novo Ciclo de Estudo'}</h2>
    <p class="modal-subtitle">
      ${isEdit
        ? 'Atualize as informações gerais do ciclo.'
        : 'Defina as informações gerais. Você adicionará as matérias e a sequência de sessões na próxima tela.'}
    </p>
    <div class="flex flex-col gap-4">
      <div class="form-group">
        <label class="form-label">Nome do ciclo</label>
        <input type="text" class="form-input" id="cycle-name" placeholder="Ex: Ciclo 1 - Concurso TRT, Vestibular 2025..." />
      </div>
      <div class="form-group">
        <label class="form-label">Categoria</label>
        <input type="text" class="form-input" id="cycle-category" placeholder="Ex: Concurso, Vestibular, Faculdade, Idiomas..." />
      </div>
      <div class="form-group">
        <label class="form-label">Descrição <span class="text-muted">(opcional)</span></label>
        <textarea class="form-textarea" id="cycle-description" placeholder="Notas sobre este ciclo, objetivos, observações..."></textarea>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" id="cancel-btn">Cancelar</button>
      <button class="btn btn-primary" id="save-btn">${isEdit ? 'Salvar alterações' : 'Criar ciclo'}</button>
    </div>
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  const nameInput = modal.querySelector('#cycle-name');
  const categoryInput = modal.querySelector('#cycle-category');
  const descInput = modal.querySelector('#cycle-description');

  if (isEdit) {
    nameInput.value = existingCycle.name;
    categoryInput.value = existingCycle.category;
    descInput.value = existingCycle.description ?? '';
  }

  nameInput.focus();

  modal.querySelector('#cancel-btn').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });

  modal.querySelector('#save-btn').addEventListener('click', async () => {
    const name = nameInput.value.trim();
    const category = categoryInput.value.trim();

    if (!name) {
      showToast('error', 'Informe o nome do ciclo.');
      nameInput.focus();
      return;
    }
    if (!category) {
      showToast('error', 'Informe a categoria do ciclo.');
      categoryInput.focus();
      return;
    }

    const saveBtn = modal.querySelector('#save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Salvando...';

    const now = Date.now();
    const cycle = {
      id: existingCycle?.id ?? uuid(),
      name,
      category,
      description: descInput.value.trim() || undefined,
      totalPlannedMinutes: existingCycle?.totalPlannedMinutes ?? 0,
      status: existingCycle?.status ?? 'active',
      currentSessionIndex: existingCycle?.currentSessionIndex ?? 0,
      generation: existingCycle?.generation ?? 1,
      parentCycleId: existingCycle?.parentCycleId,
      completedAt: existingCycle?.completedAt,
      createdAt: existingCycle?.createdAt ?? now,
      updatedAt: now,
    };

    try {
      await CycleRepo.put(cycle);
      overlay.remove();
      showToast('success', isEdit ? 'Ciclo atualizado!' : 'Ciclo criado! Agora adicione as matérias e sessões.');
      onSaved?.(cycle);
    } catch (err) {
      showToast('error', 'Erro ao salvar ciclo: ' + err.message);
      saveBtn.disabled = false;
      saveBtn.textContent = isEdit ? 'Salvar alterações' : 'Criar ciclo';
    }
  });
}
