// ============================================================
// MÓDULO TIMER — Modal de registro manual de estudo
// ============================================================

import { timerStore } from '../../store/timerStore.js';
import { showToast } from '../../shared/components/ui.js';

/**
 * Abre modal para registrar tempo estudado manualmente (sem cronômetro).
 * @param {function} onSaved - callback após registrar com sucesso
 */
export function openManualRecordModal(onSaved) {
  const state = timerStore.getState();

  if (!state.currentSubject) {
    showToast('warning', 'Nenhuma matéria ativa para registrar estudo.');
    return;
  }

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'modal-box';
  modal.style.maxWidth = '420px';

  modal.innerHTML = `
    <h2 class="modal-title">Registrar estudo manual</h2>
    <p class="modal-subtitle">
      Registre o tempo estudado em <strong style="color:var(--text-primary)">${escapeHtml(state.currentSubject.name)}</strong>
      sem usar o cronômetro.
    </p>
    <div class="flex gap-3">
      <div class="form-group" style="flex:1">
        <label class="form-label">Horas</label>
        <input type="number" min="0" class="form-input" id="manual-hours" value="0" />
      </div>
      <div class="form-group" style="flex:1">
        <label class="form-label">Minutos</label>
        <input type="number" min="0" max="59" class="form-input" id="manual-minutes" value="30" />
      </div>
    </div>
    <div class="text-xs text-muted" style="margin-top:8px">
      Sessão prevista: ${Math.floor(state.plannedMinutes / 60)}h ${state.plannedMinutes % 60}min.
      Este registro encerra a sessão atual e avança para a próxima — assim como o botão
      "Finalizar Sessão". Se o tempo informado for menor que o previsto, ainda assim a
      sessão é concluída; se for maior, o excedente entra nas estatísticas sem afetar a
      próxima sessão.
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" id="cancel-btn">Cancelar</button>
      <button class="btn btn-primary" id="save-btn">Registrar</button>
    </div>
  `;

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  const hoursInput = modal.querySelector('#manual-hours');
  const minutesInput = modal.querySelector('#manual-minutes');
  hoursInput.focus();

  modal.querySelector('#cancel-btn').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });

  modal.querySelector('#save-btn').addEventListener('click', async () => {
    const h = parseInt(hoursInput.value) || 0;
    const m = parseInt(minutesInput.value) || 0;
    const totalMinutes = h * 60 + m;

    if (totalMinutes <= 0) {
      showToast('error', 'Informe um tempo maior que zero.');
      return;
    }

    const saveBtn = modal.querySelector('#save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Registrando...';

    try {
      await timerStore.recordManual(h, m);
      const planned = state.plannedMinutes;
      if (totalMinutes < planned) {
        showToast('success', `${h}h ${m}min registrados. Sessão concluída e avançando para a próxima matéria.`);
      } else {
        showToast('success', 'Estudo registrado! Avançando para a próxima sessão.');
      }

      overlay.remove();
      onSaved?.();
    } catch (err) {
      showToast('error', 'Erro ao registrar: ' + err.message);
      saveBtn.disabled = false;
      saveBtn.textContent = 'Registrar';
    }
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
