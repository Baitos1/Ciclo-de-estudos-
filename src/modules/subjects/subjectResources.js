// ============================================================
// COMPONENTE: Lista de recursos da matéria (links + PDFs)
// Usado na tela do Timer e nos detalhes do Ciclo.
// ============================================================

import { Icons, formatFileSize } from '../../shared/components/ui.js';

/**
 * Cria o bloco visual com links de aulas, questões e PDFs de uma matéria.
 * @param {object} subject - matéria com lessonLinks, questionLinks, pdfs
 * @param {object} opts - { compact: boolean }
 */
export function buildSubjectResources(subject, opts = {}) {
  const wrapper = document.createElement('div');
  wrapper.className = 'flex flex-col gap-3';

  if (!subject) return wrapper;

  const hasLessons = subject.lessonLinks?.length > 0;
  const hasQuestions = subject.questionLinks?.length > 0;
  const hasPdfs = subject.pdfs?.length > 0;

  if (!hasLessons && !hasQuestions && !hasPdfs) {
    const empty = document.createElement('div');
    empty.className = 'text-sm text-muted';
    empty.style.padding = '8px 0';
    empty.textContent = 'Nenhum recurso de estudo cadastrado para esta matéria.';
    wrapper.appendChild(empty);
    return wrapper;
  }

  if (hasLessons) {
    wrapper.appendChild(buildResourceGroup('🎬 Aulas', subject.lessonLinks, link => openLink(link.url)));
  }
  if (hasQuestions) {
    wrapper.appendChild(buildResourceGroup('📝 Questões', subject.questionLinks, link => openLink(link.url)));
  }
  if (hasPdfs) {
    wrapper.appendChild(buildPdfGroup('📄 Materiais PDF', subject.pdfs));
  }

  return wrapper;
}

function buildResourceGroup(title, items, onClick) {
  const group = document.createElement('div');

  const label = document.createElement('div');
  label.className = 'text-xs text-muted font-semibold';
  label.style.cssText = 'text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px';
  label.textContent = title;
  group.appendChild(label);

  const list = document.createElement('div');
  list.className = 'flex flex-col gap-1';

  items.forEach(item => {
    if (!item.url) return;
    const row = document.createElement('a');
    row.href = item.url;
    row.target = '_blank';
    row.rel = 'noopener noreferrer';
    row.className = 'flex items-center gap-2';
    row.style.cssText = `
      padding: 8px 10px; border-radius: 8px; background: var(--bg-input);
      text-decoration: none; color: var(--text-primary); font-size: 13px;
      transition: background 0.15s ease;
    `;
    row.onmouseenter = () => row.style.background = 'var(--bg-card-hover)';
    row.onmouseleave = () => row.style.background = 'var(--bg-input)';

    row.innerHTML = `
      <span style="width:14px;height:14px;color:var(--accent);flex-shrink:0">${Icons.link}</span>
      <span class="truncate" style="flex:1">${item.label || item.url}</span>
    `;
    list.appendChild(row);
  });

  group.appendChild(list);
  return group;
}

function buildPdfGroup(title, pdfs) {
  const group = document.createElement('div');

  const label = document.createElement('div');
  label.className = 'text-xs text-muted font-semibold';
  label.style.cssText = 'text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px';
  label.textContent = title;
  group.appendChild(label);

  const list = document.createElement('div');
  list.className = 'flex flex-col gap-1';

  pdfs.forEach(pdf => {
    const row = document.createElement('div');
    row.className = 'flex items-center gap-2';
    row.style.cssText = `
      padding: 8px 10px; border-radius: 8px; background: var(--bg-input);
      cursor: pointer; transition: background 0.15s ease;
    `;
    row.onmouseenter = () => row.style.background = 'var(--bg-card-hover)';
    row.onmouseleave = () => row.style.background = 'var(--bg-input)';

    row.innerHTML = `
      <span style="width:14px;height:14px;color:var(--danger);flex-shrink:0">${Icons.pdf}</span>
      <span class="truncate" style="flex:1;font-size:13px">${pdf.name}</span>
      <span class="text-xs text-muted">${pdf.type === 'upload' ? formatFileSize(pdf.size || 0) : 'link'}</span>
    `;

    row.addEventListener('click', () => openPdf(pdf));
    list.appendChild(row);
  });

  group.appendChild(list);
  return group;
}

function openLink(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function openPdf(pdf) {
  if (pdf.type === 'link') {
    window.open(pdf.data, '_blank', 'noopener,noreferrer');
    return;
  }
  // PDF em base64 — abrir em nova aba via blob
  try {
    const base64 = pdf.data.split(',')[1] ?? pdf.data;
    const byteChars = atob(base64);
    const byteNumbers = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    console.error('Erro ao abrir PDF:', err);
  }
}
