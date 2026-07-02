// ============================================================
// MÓDULO SUBJECTS — Modal de criação/edição de matéria
// Inclui: nome, cor, ícone, tempo previsto, links de aulas/questões, PDFs
// ============================================================

import { SubjectRepo } from '../../db/database.js';
import { uuid, fileToBase64, formatFileSize, isValidUrl, SUBJECT_COLORS, SUBJECT_ICONS } from '../../utils/index.js';
import { Icons, showToast, confirmDialog } from '../../shared/components/ui.js';

/**
 * Abre modal para criar ou editar uma matéria.
 * @param {string} cycleId - ID do ciclo ao qual a matéria pertence
 * @param {object|null} existingSubject - matéria existente (edição) ou null (criação)
 * @param {function} onSaved - callback(subject) chamado após salvar com sucesso
 * @param {number} [nextOrder] - próximo índice de ordem (apenas para criação)
 */
export function openSubjectModal(cycleId, existingSubject, onSaved, nextOrder = 0) {
  const isEdit = !!existingSubject;

  const state = {
    name: existingSubject?.name ?? '',
    color: existingSubject?.color ?? SUBJECT_COLORS[Math.floor(Math.random() * SUBJECT_COLORS.length)],
    icon: existingSubject?.icon ?? SUBJECT_ICONS[0],
    plannedMinutes: existingSubject?.plannedMinutes ?? 60,
    lessonLinks: existingSubject ? [...existingSubject.lessonLinks] : [],
    questionLinks: existingSubject ? [...existingSubject.questionLinks] : [],
    pdfs: existingSubject ? [...existingSubject.pdfs] : [],
  };

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const modal = document.createElement('div');
  modal.className = 'modal-box';
  modal.style.maxWidth = '560px';
  overlay.appendChild(modal);

  function render() {
    modal.innerHTML = '';

    const title = document.createElement('h2');
    title.className = 'modal-title';
    title.textContent = isEdit ? 'Editar Matéria' : 'Nova Matéria';
    modal.appendChild(title);

    const subtitle = document.createElement('p');
    subtitle.className = 'modal-subtitle';
    subtitle.textContent = 'Configure os dados da matéria, recursos de estudo e tempo previsto.';
    modal.appendChild(subtitle);

    const form = document.createElement('div');
    form.className = 'flex flex-col gap-4';

    // ---- Nome ----
    form.appendChild(formGroup('Nome da matéria', () => {
      const input = document.createElement('input');
      input.className = 'form-input';
      input.placeholder = 'Ex: Matemática, Português, Direito Constitucional...';
      input.value = state.name;
      input.addEventListener('input', e => state.name = e.target.value);
      return input;
    }));

    // ---- Ícone + Cor ----
    const iconColorRow = document.createElement('div');
    iconColorRow.className = 'grid-2';

    iconColorRow.appendChild(formGroup('Ícone', () => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;max-height:90px;overflow-y:auto;padding:4px';
      SUBJECT_ICONS.forEach(icon => {
        const btn = document.createElement('button');
        btn.textContent = icon;
        btn.style.cssText = `
          width:32px;height:32px;border-radius:8px;font-size:16px;cursor:pointer;
          border:1px solid ${icon === state.icon ? 'var(--accent)' : 'var(--border-default)'};
          background:${icon === state.icon ? 'var(--accent-light)' : 'var(--bg-input)'};
          display:flex;align-items:center;justify-content:center;
        `;
        btn.addEventListener('click', () => {
          state.icon = icon;
          render();
        });
        wrap.appendChild(btn);
      });
      return wrap;
    }));

    iconColorRow.appendChild(formGroup('Cor', () => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;padding:4px';
      SUBJECT_COLORS.forEach(color => {
        const btn = document.createElement('button');
        btn.style.cssText = `
          width:28px;height:28px;border-radius:50%;cursor:pointer;background:${color};
          border:2px solid ${color === state.color ? '#fff' : 'transparent'};
          transform:${color === state.color ? 'scale(1.15)' : 'scale(1)'};
          box-shadow:${color === state.color ? '0 0 0 2px var(--bg-card), 0 0 0 3px ' + color : 'none'};
          transition:all 0.15s ease;
        `;
        btn.addEventListener('click', () => {
          state.color = color;
          render();
        });
        wrap.appendChild(btn);
      });
      return wrap;
    }));
    form.appendChild(iconColorRow);

    // ---- Tempo previsto total (informativo — tempo real é definido por sessão no ciclo) ----
    form.appendChild(formGroup('Tempo previsto total nesta matéria (minutos)', () => {
      const input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.className = 'form-input';
      input.value = state.plannedMinutes;
      input.addEventListener('input', e => {
        state.plannedMinutes = Math.max(1, parseInt(e.target.value) || 0);
      });
      return input;
    }, 'Esse valor é apenas a meta total. A divisão em sessões é feita na tela do ciclo.'));

    // ---- Links de aulas ----
    form.appendChild(buildLinksSection('🎬 Links de aulas', state.lessonLinks, render));

    // ---- Links de questões ----
    form.appendChild(buildLinksSection('📝 Links de questões', state.questionLinks, render));

    // ---- PDFs ----
    form.appendChild(buildPdfSection(state.pdfs, render));

    modal.appendChild(form);

    // ---- Footer ----
    const footer = document.createElement('div');
    footer.className = 'modal-footer';

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.textContent = 'Cancelar';
    cancelBtn.addEventListener('click', () => overlay.remove());

    const saveBtn = document.createElement('button');
    saveBtn.className = 'btn btn-primary';
    saveBtn.textContent = isEdit ? 'Salvar alterações' : 'Criar matéria';
    saveBtn.addEventListener('click', async () => {
      if (!state.name.trim()) {
        showToast('error', 'Informe o nome da matéria.');
        return;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = 'Salvando...';

      const now = Date.now();
      const subject = {
        id: existingSubject?.id ?? uuid(),
        cycleId,
        name: state.name.trim(),
        color: state.color,
        icon: state.icon,
        plannedMinutes: state.plannedMinutes,
        studiedMinutes: existingSubject?.studiedMinutes ?? 0,
        lessonLinks: state.lessonLinks,
        questionLinks: state.questionLinks,
        pdfs: state.pdfs,
        order: existingSubject?.order ?? nextOrder,
        createdAt: existingSubject?.createdAt ?? now,
        updatedAt: now,
      };

      try {
        await SubjectRepo.put(subject);
        overlay.remove();
        showToast('success', isEdit ? 'Matéria atualizada!' : 'Matéria criada com sucesso!');
        onSaved?.(subject);
      } catch (err) {
        showToast('error', 'Erro ao salvar matéria: ' + err.message);
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? 'Salvar alterações' : 'Criar matéria';
      }
    });

    footer.appendChild(cancelBtn);
    footer.appendChild(saveBtn);
    modal.appendChild(footer);
  }

  function formGroup(label, buildInput, hint) {
    const group = document.createElement('div');
    group.className = 'form-group';
    const lbl = document.createElement('label');
    lbl.className = 'form-label';
    lbl.textContent = label;
    group.appendChild(lbl);
    group.appendChild(buildInput());
    if (hint) {
      const hintEl = document.createElement('div');
      hintEl.className = 'text-xs text-muted';
      hintEl.style.marginTop = '2px';
      hintEl.textContent = hint;
      group.appendChild(hintEl);
    }
    return group;
  }

  render();
  document.body.appendChild(overlay);
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
}

// ---- Seção de links (aulas ou questões) ----
function buildLinksSection(title, linksArray, onChange) {
  const section = document.createElement('div');
  section.className = 'form-group';

  const header = document.createElement('div');
  header.className = 'flex items-center justify-between';
  header.innerHTML = `<label class="form-label">${title}</label>`;

  const addBtn = document.createElement('button');
  addBtn.className = 'btn btn-ghost btn-sm';
  addBtn.innerHTML = `${Icons.plus} Adicionar`;
  addBtn.style.gap = '4px';
  header.appendChild(addBtn);
  section.appendChild(header);

  const list = document.createElement('div');
  list.className = 'flex flex-col gap-2';
  list.style.marginTop = '8px';
  section.appendChild(list);

  function renderList() {
    list.innerHTML = '';
    if (linksArray.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-xs text-muted';
      empty.textContent = 'Nenhum link adicionado.';
      list.appendChild(empty);
      return;
    }
    linksArray.forEach((link, idx) => {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-2';
      row.style.cssText = 'background:var(--bg-input);border-radius:8px;padding:6px 10px';

      const labelInput = document.createElement('input');
      labelInput.className = 'form-input';
      labelInput.style.cssText = 'flex:1;padding:4px 8px;font-size:13px';
      labelInput.placeholder = 'Título';
      labelInput.value = link.label;
      labelInput.addEventListener('input', e => link.label = e.target.value);

      const urlInput = document.createElement('input');
      urlInput.className = 'form-input';
      urlInput.style.cssText = 'flex:2;padding:4px 8px;font-size:13px';
      urlInput.placeholder = 'https://...';
      urlInput.value = link.url;
      urlInput.addEventListener('input', e => link.url = e.target.value);

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-icon btn-ghost btn-sm';
      delBtn.innerHTML = Icons.trash;
      delBtn.style.color = 'var(--danger)';
      delBtn.addEventListener('click', () => {
        linksArray.splice(idx, 1);
        renderList();
      });

      row.appendChild(labelInput);
      row.appendChild(urlInput);
      row.appendChild(delBtn);
      list.appendChild(row);
    });
  }

  addBtn.addEventListener('click', () => {
    linksArray.push({ id: crypto.randomUUID?.() ?? String(Math.random()), label: '', url: '' });
    renderList();
  });

  renderList();
  return section;
}

// ---- Seção de PDFs (upload + link) ----
function buildPdfSection(pdfsArray, onChange) {
  const section = document.createElement('div');
  section.className = 'form-group';

  const header = document.createElement('div');
  header.className = 'flex items-center justify-between';
  header.innerHTML = `<label class="form-label">📄 Materiais em PDF</label>`;

  const actionsWrap = document.createElement('div');
  actionsWrap.className = 'flex gap-2';

  const uploadBtn = document.createElement('button');
  uploadBtn.className = 'btn btn-ghost btn-sm';
  uploadBtn.innerHTML = `${Icons.upload} Upload`;
  uploadBtn.style.gap = '4px';

  const linkBtn = document.createElement('button');
  linkBtn.className = 'btn btn-ghost btn-sm';
  linkBtn.innerHTML = `${Icons.link} Link`;
  linkBtn.style.gap = '4px';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'application/pdf';
  fileInput.multiple = true;
  fileInput.style.display = 'none';

  actionsWrap.appendChild(uploadBtn);
  actionsWrap.appendChild(linkBtn);
  actionsWrap.appendChild(fileInput);
  header.appendChild(actionsWrap);
  section.appendChild(header);

  const list = document.createElement('div');
  list.className = 'flex flex-col gap-2';
  list.style.marginTop = '8px';
  section.appendChild(list);

  function renderList() {
    list.innerHTML = '';
    if (pdfsArray.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-xs text-muted';
      empty.textContent = 'Nenhum PDF adicionado.';
      list.appendChild(empty);
      return;
    }
    pdfsArray.forEach((pdf, idx) => {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-2';
      row.style.cssText = 'background:var(--bg-input);border-radius:8px;padding:8px 10px';

      const icon = document.createElement('span');
      icon.style.cssText = 'color:var(--danger);flex-shrink:0;width:18px;height:18px';
      icon.innerHTML = Icons.pdf;

      const info = document.createElement('div');
      info.style.cssText = 'flex:1;overflow:hidden';
      info.innerHTML = `
        <div class="truncate" style="font-size:13px;font-weight:500">${pdf.name}</div>
        <div class="text-xs text-muted">${pdf.type === 'upload' ? formatFileSize(pdf.size || 0) : 'Link externo'}</div>
      `;

      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-icon btn-ghost btn-sm';
      delBtn.innerHTML = Icons.trash;
      delBtn.style.color = 'var(--danger)';
      delBtn.addEventListener('click', () => {
        pdfsArray.splice(idx, 1);
        renderList();
      });

      row.appendChild(icon);
      row.appendChild(info);
      row.appendChild(delBtn);
      list.appendChild(row);
    });
  }

  uploadBtn.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const files = Array.from(fileInput.files || []);
    for (const file of files) {
      if (file.size > 15 * 1024 * 1024) {
        showToast('warning', `"${file.name}" excede 15MB e não foi adicionado.`);
        continue;
      }
      const base64 = await fileToBase64(file);
      pdfsArray.push({
        id: crypto.randomUUID?.() ?? String(Math.random()),
        name: file.name,
        type: 'upload',
        data: base64,
        size: file.size,
        createdAt: Date.now(),
      });
    }
    fileInput.value = '';
    renderList();
  });

  linkBtn.addEventListener('click', () => {
    const url = prompt('Cole o link do PDF (ex: Google Drive, site, etc):');
    if (!url) return;
    if (!isValidUrl(url)) {
      showToast('error', 'URL inválida.');
      return;
    }
    const name = prompt('Nome para identificar este PDF:', 'Material PDF') || 'Material PDF';
    pdfsArray.push({
      id: crypto.randomUUID?.() ?? String(Math.random()),
      name,
      type: 'link',
      data: url,
      createdAt: Date.now(),
    });
    renderList();
  });

  renderList();
  return section;
}

/**
 * Remove matéria com confirmação.
 */
export function deleteSubjectWithConfirm(subject, onDeleted) {
  confirmDialog(
    'Excluir matéria',
    `Tem certeza que deseja excluir "${subject.name}"? Esta ação não pode ser desfeita e removerá também as sessões associadas a ela no ciclo.`,
    async () => {
      await SubjectRepo.delete(subject.id);
      showToast('success', 'Matéria excluída.');
      onDeleted?.();
    },
    true
  );
}
