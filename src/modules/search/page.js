// ============================================================
// MÓDULO SEARCH — Pesquisa global (rota: search)
// Pesquisa matérias, links, PDFs e tarefas em tempo real
// ============================================================

import { registerPage } from '../../app.js';
import { SubjectRepo, CycleRepo, TaskRepo } from '../../db/database.js';
import { Icons, showToast } from '../../shared/components/ui.js';
import { uiStore } from '../../store/appStore.js';
import { debounce } from '../../utils/index.js';
import { showCycleDetailPage } from '../cycles/page.js';

registerPage('search', (container) => {
  renderSearchPage(container);
  return () => {};
});

async function renderSearchPage(container) {
  container.innerHTML = '';
  const wrapper = document.createElement('div');
  wrapper.className = 'animate-fade-in';
  wrapper.style.maxWidth = '680px';
  wrapper.style.margin = '0 auto';

  // ---- Barra de pesquisa ----
  const searchCard = document.createElement('div');
  searchCard.className = 'card';
  searchCard.style.marginBottom = '16px';

  const searchWrap = document.createElement('div');
  searchWrap.className = 'flex items-center gap-3';

  const iconWrap = document.createElement('div');
  iconWrap.style.cssText = 'width:20px;height:20px;color:var(--text-muted);flex-shrink:0';
  iconWrap.innerHTML = Icons.search;

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'form-input';
  input.placeholder = 'Pesquisar matérias, links, PDFs, tarefas...';
  input.style.cssText = 'border:none;background:transparent;padding:0;font-size:16px;outline:none;flex:1';
  input.autofocus = true;

  const clearBtn = document.createElement('button');
  clearBtn.className = 'btn btn-icon btn-ghost btn-sm';
  clearBtn.innerHTML = Icons.close;
  clearBtn.style.display = 'none';
  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.style.display = 'none';
    resultsEl.innerHTML = '';
    renderInitialState();
  });

  searchWrap.appendChild(iconWrap);
  searchWrap.appendChild(input);
  searchWrap.appendChild(clearBtn);
  searchCard.appendChild(searchWrap);
  wrapper.appendChild(searchCard);

  const resultsEl = document.createElement('div');
  wrapper.appendChild(resultsEl);
  container.appendChild(wrapper);

  // ---- Estado inicial ----
  let allSubjects = [];
  let allTasks = [];
  let allCycles = [];

  async function loadData() {
    [allCycles, allTasks] = await Promise.all([CycleRepo.getAll(), TaskRepo.getAll()]);
    const subsArr = await Promise.all(allCycles.map(c => SubjectRepo.getByCycle(c.id)));
    allSubjects = subsArr.flat();
  }

  await loadData();
  renderInitialState();

  function renderInitialState() {
    resultsEl.innerHTML = '';

    const hintEl = document.createElement('div');
    hintEl.className = 'text-sm text-muted';
    hintEl.style.cssText = 'text-align:center;padding:24px 0';
    hintEl.innerHTML = `
      <div style="font-size:32px;margin-bottom:8px">🔍</div>
      <div>Digite para pesquisar entre ${allSubjects.length} matérias, links, PDFs e tarefas.</div>
    `;
    resultsEl.appendChild(hintEl);
  }

  // ---- Pesquisa ----
  const doSearch = debounce(async (query) => {
    const q = query.trim().toLowerCase();
    if (!q) {
      resultsEl.innerHTML = '';
      renderInitialState();
      return;
    }

    clearBtn.style.display = 'flex';
    const results = [];

    // Pesquisar matérias
    for (const sub of allSubjects) {
      const cycle = allCycles.find(c => c.id === sub.cycleId);
      if (sub.name.toLowerCase().includes(q)) {
        results.push({ type: 'subject', label: sub.name, sub: `${sub.icon ?? ''} Matéria · ${cycle?.name ?? ''}`, data: { sub, cycle }, icon: sub.icon ?? '📚', color: sub.color });
      }
      // Pesquisar links de aulas
      for (const link of sub.lessonLinks ?? []) {
        if (link.label?.toLowerCase().includes(q) || link.url?.toLowerCase().includes(q)) {
          results.push({ type: 'lesson-link', label: link.label || link.url, sub: `Aula · ${sub.name}`, data: { url: link.url }, icon: '🎬', color: sub.color });
        }
      }
      // Pesquisar links de questões
      for (const link of sub.questionLinks ?? []) {
        if (link.label?.toLowerCase().includes(q) || link.url?.toLowerCase().includes(q)) {
          results.push({ type: 'question-link', label: link.label || link.url, sub: `Questão · ${sub.name}`, data: { url: link.url }, icon: '📝', color: sub.color });
        }
      }
      // Pesquisar PDFs
      for (const pdf of sub.pdfs ?? []) {
        if (pdf.name?.toLowerCase().includes(q)) {
          results.push({ type: 'pdf', label: pdf.name, sub: `PDF · ${sub.name}`, data: { pdf }, icon: '📄', color: sub.color });
        }
      }
    }

    // Pesquisar ciclos
    for (const cycle of allCycles) {
      if (cycle.name.toLowerCase().includes(q) || cycle.category?.toLowerCase().includes(q)) {
        results.push({ type: 'cycle', label: cycle.name, sub: `Ciclo · ${cycle.category}`, data: { cycle }, icon: '🔄', color: null });
      }
    }

    // Pesquisar tarefas
    for (const task of allTasks) {
      if (task.text.toLowerCase().includes(q)) {
        results.push({ type: 'task', label: task.text, sub: `Tarefa · ${task.done ? 'Concluída' : 'Pendente'}`, data: { task }, icon: task.done ? '✅' : '⬜', color: null });
      }
    }

    renderResults(results, q);
  }, 200);

  input.addEventListener('input', (e) => doSearch(e.target.value));
  input.focus();

  function renderResults(results, query) {
    resultsEl.innerHTML = '';

    if (results.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-sm text-muted';
      empty.style.cssText = 'text-align:center;padding:24px 0';
      empty.innerHTML = `<div style="font-size:32px;margin-bottom:8px">😕</div><div>Nenhum resultado para "<strong>${escapeHtml(query)}</strong>"</div>`;
      resultsEl.appendChild(empty);
      return;
    }

    const countEl = document.createElement('div');
    countEl.className = 'text-xs text-muted';
    countEl.style.marginBottom = '10px';
    countEl.textContent = `${results.length} resultado${results.length !== 1 ? 's' : ''} encontrado${results.length !== 1 ? 's' : ''}`;
    resultsEl.appendChild(countEl);

    const list = document.createElement('div');
    list.className = 'card flex flex-col';

    results.forEach((result, idx) => {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-3';
      row.style.cssText = `
        padding:12px 0;cursor:pointer;
        border-bottom:${idx < results.length - 1 ? '1px solid var(--border-subtle)' : 'none'};
        transition:opacity 0.1s ease;
      `;
      row.onmouseenter = () => row.style.opacity = '0.75';
      row.onmouseleave = () => row.style.opacity = '1';

      const iconEl = document.createElement('div');
      iconEl.style.cssText = `
        width:36px;height:36px;border-radius:10px;display:flex;align-items:center;
        justify-content:center;font-size:18px;flex-shrink:0;
        background:${result.color ? result.color + '22' : 'var(--bg-input)'};
        border:1px solid ${result.color ? result.color + '44' : 'var(--border-subtle)'};
      `;
      iconEl.textContent = result.icon;

      const info = document.createElement('div');
      info.className = 'flex-1';
      info.style.overflow = 'hidden';

      // Highlight da query no resultado
      const highlighted = highlightMatch(result.label, query);
      info.innerHTML = `
        <div class="truncate" style="font-size:14px;font-weight:500">${highlighted}</div>
        <div class="text-xs text-muted">${escapeHtml(result.sub)}</div>
      `;

      row.appendChild(iconEl);
      row.appendChild(info);

      // Ação ao clicar
      row.addEventListener('click', () => handleResultClick(result));

      list.appendChild(row);
    });

    resultsEl.appendChild(list);
  }

  function handleResultClick(result) {
    if (result.type === 'subject') {
      showCycleDetailPage(result.data.cycle?.id);
    } else if (result.type === 'lesson-link' || result.type === 'question-link') {
      window.open(result.data.url, '_blank', 'noopener,noreferrer');
    } else if (result.type === 'pdf') {
      openPdf(result.data.pdf);
    } else if (result.type === 'cycle') {
      showCycleDetailPage(result.data.cycle.id);
    } else if (result.type === 'task') {
      uiStore.navigate('tasks');
    }
  }

  function openPdf(pdf) {
    if (pdf.type === 'link') {
      window.open(pdf.data, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      const base64 = pdf.data.split(',')[1] ?? pdf.data;
      const byteChars = atob(base64);
      const bytes = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      showToast('error', 'Não foi possível abrir o PDF.');
    }
  }
}

function highlightMatch(text, query) {
  if (!query) return escapeHtml(text);
  const escaped = escapeHtml(text);
  const escapedQ = escapeHtml(query);
  const regex = new RegExp(`(${escapedQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return escaped.replace(regex, '<mark style="background:var(--accent-light);color:var(--accent);border-radius:2px;padding:0 2px">$1</mark>');
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str ?? '';
  return d.innerHTML;
}
