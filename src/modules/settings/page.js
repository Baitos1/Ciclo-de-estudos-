// ============================================================
// MÓDULO SETTINGS — Configurações do app (rota: settings)
// Tema, sons, preferências, exportar/importar backup completo
// ============================================================

import { registerPage } from '../../app.js';
import { settingsStore } from '../../store/appStore.js';
import { exportBackup, importBackup } from '../../db/database.js';
import { Icons, showToast, confirmDialog } from '../../shared/components/ui.js';
import { formatDateTime } from '../../utils/index.js';

registerPage('settings', (container) => {
  renderSettingsPage(container);
  return () => {};
});

function renderSettingsPage(container) {
  container.innerHTML = '';
  const settings = settingsStore.getState();

  const wrapper = document.createElement('div');
  wrapper.className = 'flex flex-col gap-5 animate-fade-in';
  wrapper.style.maxWidth = '680px';
  wrapper.style.margin = '0 auto';

  wrapper.innerHTML = `
    <div>
      <h2 style="font-size:20px;font-weight:600">Configurações</h2>
      <p class="text-sm text-muted">Personalize o comportamento do Study Cycle Manager.</p>
    </div>
  `;

  // ---- Seção: Aparência ----
  wrapper.appendChild(buildSection('🎨 Aparência', [
    buildToggleRow('Tema escuro', 'Usa fundo escuro na interface', settings.theme === 'dark', async (val) => {
      await settingsStore.update({ theme: val ? 'dark' : 'light' });
      showToast('success', `Tema ${val ? 'escuro' : 'claro'} ativado.`);
    }),
  ]));

  // ---- Seção: Sons e notificações ----
  wrapper.appendChild(buildSection('🔔 Sons e notificações', [
    buildToggleRow('Sons habilitados', 'Toca um som ao completar uma sessão', settings.soundEnabled, async (val) => {
      await settingsStore.update({ soundEnabled: val });
    }),
    buildSliderRow('Volume dos sons', settings.soundVolume, async (val) => {
      await settingsStore.update({ soundVolume: val });
    }),
    buildToggleRow('Notificações do sistema', 'Mostra notificações mesmo com o app em segundo plano', settings.notificationsEnabled, async (val) => {
      if (val && 'Notification' in window) {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          showToast('warning', 'Permissão de notificação negada pelo navegador.');
          return;
        }
      }
      await settingsStore.update({ notificationsEnabled: val });
    }),
    buildToggleRow('Som de tick do cronômetro', 'Toca um leve som a cada segundo (desabilitado por padrão)', settings.timerTickSound, async (val) => {
      await settingsStore.update({ timerTickSound: val });
    }),
  ]));

  // ---- Seção: Comportamento ----
  wrapper.appendChild(buildSection('⚙️ Comportamento', [
    buildToggleRow('Avançar automaticamente', 'Avança para a próxima sessão sem exibir popup de confirmação', settings.autoAdvance, async (val) => {
      await settingsStore.update({ autoAdvance: val });
    }),
    buildToggleRow('Mostrar próxima matéria', 'Exibe a próxima matéria na tela do cronômetro', settings.showNextSubject, async (val) => {
      await settingsStore.update({ showNextSubject: val });
    }),
  ]));

  // ---- Seção: Backup ----
  wrapper.appendChild(buildBackupSection(settings));

  // ---- Seção: Sobre ----
  wrapper.appendChild(buildAboutSection());

  container.appendChild(wrapper);
}

function buildSection(title, rows) {
  const card = document.createElement('div');
  card.className = 'card';

  const header = document.createElement('div');
  header.style.cssText = 'font-size:14px;font-weight:600;margin-bottom:16px;color:var(--text-secondary)';
  header.textContent = title;
  card.appendChild(header);

  rows.forEach((row, i) => {
    row.style.borderBottom = i < rows.length - 1 ? '1px solid var(--border-subtle)' : 'none';
    row.style.paddingBottom = i < rows.length - 1 ? '12px' : '0';
    row.style.marginBottom = i < rows.length - 1 ? '12px' : '0';
    card.appendChild(row);
  });

  return card;
}

function buildToggleRow(label, description, initialValue, onChange) {
  const row = document.createElement('div');
  row.className = 'flex items-center justify-between';
  row.style.gap = '16px';

  let value = initialValue;

  const textWrap = document.createElement('div');
  textWrap.innerHTML = `
    <div style="font-size:14px;font-weight:500">${label}</div>
    <div class="text-xs text-muted" style="margin-top:2px">${description}</div>
  `;

  const toggle = document.createElement('div');
  toggle.style.cssText = `
    width:44px;height:24px;border-radius:12px;position:relative;
    background:${value ? 'var(--accent)' : 'var(--bg-tertiary)'};
    cursor:pointer;transition:background 0.2s ease;flex-shrink:0;
    border:1px solid ${value ? 'var(--accent)' : 'var(--border-default)'};
  `;

  const knob = document.createElement('div');
  knob.style.cssText = `
    width:18px;height:18px;border-radius:50%;background:#fff;
    position:absolute;top:2px;transition:left 0.2s ease;
    left:${value ? '22px' : '2px'};
    box-shadow:0 1px 3px rgba(0,0,0,0.3);
  `;
  toggle.appendChild(knob);

  toggle.addEventListener('click', async () => {
    value = !value;
    toggle.style.background = value ? 'var(--accent)' : 'var(--bg-tertiary)';
    toggle.style.borderColor = value ? 'var(--accent)' : 'var(--border-default)';
    knob.style.left = value ? '22px' : '2px';
    await onChange(value);
  });

  row.appendChild(textWrap);
  row.appendChild(toggle);
  return row;
}

function buildSliderRow(label, initialValue, onChange) {
  const row = document.createElement('div');
  row.style.cssText = 'padding:4px 0';

  const header = document.createElement('div');
  header.className = 'flex items-center justify-between';
  header.style.marginBottom = '8px';

  const lbl = document.createElement('div');
  lbl.style.cssText = 'font-size:14px;font-weight:500';
  lbl.textContent = label;

  const valueLabel = document.createElement('div');
  valueLabel.className = 'text-xs text-muted';
  valueLabel.textContent = `${Math.round(initialValue * 100)}%`;

  header.appendChild(lbl);
  header.appendChild(valueLabel);

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '1';
  slider.step = '0.05';
  slider.value = initialValue;
  slider.style.cssText = 'width:100%;accent-color:var(--accent)';

  let debounceTimer;
  slider.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    valueLabel.textContent = `${Math.round(val * 100)}%`;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => onChange(val), 300);
  });

  row.appendChild(header);
  row.appendChild(slider);
  return row;
}

function buildBackupSection(settings) {
  const card = document.createElement('div');
  card.className = 'card';

  card.innerHTML = `
    <div style="font-size:14px;font-weight:600;margin-bottom:16px;color:var(--text-secondary)">💾 Backup e restauração</div>
    <div class="text-sm text-muted" style="margin-bottom:16px;line-height:1.6">
      Todos os seus dados ficam armazenados localmente no navegador (IndexedDB).
      Exporte um backup completo em formato JSON para guardar em local seguro.
      Ao importar, você pode optar por <strong style="color:var(--text-primary)">substituir todos os dados</strong>
      ou <strong style="color:var(--text-primary)">mesclar com os dados atuais</strong>.
    </div>
    ${settings.lastBackupAt ? `<div class="text-xs text-muted" style="margin-bottom:16px">Último backup: ${formatDateTime(settings.lastBackupAt)}</div>` : ''}
  `;

  const actionsRow = document.createElement('div');
  actionsRow.className = 'flex gap-3';
  actionsRow.style.flexWrap = 'wrap';

  const exportBtn = document.createElement('button');
  exportBtn.className = 'btn btn-primary';
  exportBtn.innerHTML = `${Icons.download} Exportar backup`;
  exportBtn.style.gap = '6px';
  exportBtn.addEventListener('click', async () => {
    try {
      exportBtn.disabled = true;
      exportBtn.textContent = 'Exportando...';
      const data = await exportBackup();
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `study-cycle-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      await settingsStore.update({ lastBackupAt: Date.now() });
      showToast('success', 'Backup exportado com sucesso!');
      renderSettingsPage(document.getElementById('page-content'));
    } catch (err) {
      showToast('error', 'Erro ao exportar: ' + err.message);
    } finally {
      exportBtn.disabled = false;
      exportBtn.innerHTML = `${Icons.download} Exportar backup`;
    }
  });

  const importBtn = document.createElement('button');
  importBtn.className = 'btn btn-secondary';
  importBtn.innerHTML = `${Icons.upload} Importar backup`;
  importBtn.style.gap = '6px';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.json,application/json';
  fileInput.style.display = 'none';

  importBtn.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (data.version !== 1) {
          showToast('error', 'Arquivo de backup incompatível ou corrompido.');
          return;
        }

        // Perguntar ao usuário: substituir ou mesclar
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.innerHTML = `
          <div class="modal-box" style="max-width:420px">
            <h2 class="modal-title">Importar backup</h2>
            <p class="modal-subtitle">
              O arquivo contém ${data.cycles?.length ?? 0} ciclo(s) e ${data.studyRecords?.length ?? 0} sessão(ões).
              Exportado em ${formatDateTime(data.exportedAt)}.
            </p>
            <p class="text-sm text-muted" style="margin-bottom:8px">
              Como deseja importar?
            </p>
            <div class="flex flex-col gap-2">
              <button class="btn btn-danger" id="replace-btn">
                Substituir todos os dados atuais
              </button>
              <button class="btn btn-secondary" id="merge-btn">
                Mesclar com dados atuais (mantém dados existentes)
              </button>
              <button class="btn btn-ghost" id="cancel-btn">Cancelar</button>
            </div>
          </div>
        `;
        document.body.appendChild(overlay);

        overlay.querySelector('#cancel-btn').addEventListener('click', () => overlay.remove());
        overlay.querySelector('#replace-btn').addEventListener('click', async () => {
          overlay.remove();
          try {
            await importBackup(data, 'replace');
            showToast('success', 'Dados substituídos com sucesso! Recarregando...');
            setTimeout(() => location.reload(), 1500);
          } catch (err) {
            showToast('error', 'Erro ao importar: ' + err.message);
          }
        });
        overlay.querySelector('#merge-btn').addEventListener('click', async () => {
          overlay.remove();
          try {
            await importBackup(data, 'merge');
            showToast('success', 'Dados mesclados com sucesso! Recarregando...');
            setTimeout(() => location.reload(), 1500);
          } catch (err) {
            showToast('error', 'Erro ao importar: ' + err.message);
          }
        });
      } catch (err) {
        showToast('error', 'Arquivo inválido ou corrompido: ' + err.message);
      }
    };
    reader.readAsText(file);
    fileInput.value = '';
  });

  actionsRow.appendChild(exportBtn);
  actionsRow.appendChild(importBtn);
  actionsRow.appendChild(fileInput);
  card.appendChild(actionsRow);

  // ---- Zona de perigo: limpar todos os dados ----
  const dangerWrap = document.createElement('div');
  dangerWrap.style.cssText = 'margin-top:20px;padding-top:16px;border-top:1px solid var(--border-subtle)';
  dangerWrap.innerHTML = `
    <div style="font-size:13px;font-weight:500;color:var(--danger);margin-bottom:4px">⚠️ Zona de perigo</div>
    <div class="text-xs text-muted" style="margin-bottom:10px">Remove permanentemente todos os dados locais (ciclos, matérias, sessões, metas e tarefas).</div>
  `;
  const clearBtn = document.createElement('button');
  clearBtn.className = 'btn btn-danger btn-sm';
  clearBtn.innerHTML = `${Icons.trash} Apagar todos os dados`;
  clearBtn.style.gap = '6px';
  clearBtn.addEventListener('click', () => {
    confirmDialog(
      'Apagar todos os dados',
      'ATENÇÃO: Esta ação é IRREVERSÍVEL. Todos os ciclos, matérias, sessões, metas e tarefas serão apagados permanentemente. Exporte um backup antes de prosseguir.',
      async () => {
        try {
          const dbs = await indexedDB.databases();
          for (const db of dbs) {
            if (db.name) indexedDB.deleteDatabase(db.name);
          }
          showToast('success', 'Dados apagados. Recarregando...');
          setTimeout(() => location.reload(), 1500);
        } catch {
          // Fallback se indexedDB.databases() não suportado
          indexedDB.deleteDatabase('StudyCycleDB');
          localStorage.clear();
          showToast('success', 'Dados apagados. Recarregando...');
          setTimeout(() => location.reload(), 1500);
        }
      },
      true
    );
  });
  dangerWrap.appendChild(clearBtn);
  card.appendChild(dangerWrap);

  return card;
}

function buildAboutSection() {
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <div style="font-size:14px;font-weight:600;margin-bottom:16px;color:var(--text-secondary)">ℹ️ Sobre</div>
    <div class="flex flex-col gap-3">
      <div class="flex items-center justify-between">
        <span class="text-sm text-muted">Versão</span>
        <span class="text-sm font-semibold">1.0.0</span>
      </div>
      <div class="flex items-center justify-between">
        <span class="text-sm text-muted">Armazenamento</span>
        <span class="text-sm font-semibold">Local (IndexedDB)</span>
      </div>
      <div class="flex items-center justify-between">
        <span class="text-sm text-muted">PWA</span>
        <span class="text-sm font-semibold" id="pwa-status">Verificando...</span>
      </div>
    </div>
  `;

  // Verificar status de instalação do PWA
  setTimeout(() => {
    const statusEl = card.querySelector('#pwa-status');
    if (statusEl) {
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches
        || window.navigator.standalone === true;
      statusEl.textContent = isStandalone ? 'Instalado ✅' : 'Não instalado';
      statusEl.style.color = isStandalone ? 'var(--success)' : 'var(--text-muted)';
    }
  }, 100);

  const pwaInstallBtn = document.createElement('button');
  pwaInstallBtn.className = 'btn btn-secondary btn-sm';
  pwaInstallBtn.innerHTML = `📲 Instalar como app`;
  pwaInstallBtn.style.marginTop = '12px';
  pwaInstallBtn.style.display = 'none';
  pwaInstallBtn.addEventListener('click', async () => {
    const prompt = window.getInstallPrompt?.();
    if (prompt) {
      prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') showToast('success', 'App instalado com sucesso!');
    }
  });

  window.addEventListener('pwa:installable', () => {
    pwaInstallBtn.style.display = 'inline-flex';
  });
  if (window.getInstallPrompt?.()) pwaInstallBtn.style.display = 'inline-flex';

  card.appendChild(pwaInstallBtn);
  return card;
}
