// ============================================================
// MÓDULO TASKS — Checklist de tarefas (rota: tasks)
// ============================================================

import { registerPage } from '../../app.js';
import { TaskRepo, SubjectRepo, CycleRepo } from '../../db/database.js';
import { Icons, showToast, confirmDialog } from '../../shared/components/ui.js';
import { uuid, formatDate } from '../../utils/index.js';

registerPage('tasks', (container) => {
  renderTasksPage(container);
  return () => {};
});

async function renderTasksPage(container) {
  container.innerHTML = '<div class="skeleton" style="height:80px;border-radius:16px"></div>';
  const tasks = await TaskRepo.getAll();

  container.innerHTML = '';
  const wrapper = document.createElement('div');
  wrapper.className = 'animate-fade-in';
  wrapper.style.maxWidth = '680px';
  wrapper.style.margin = '0 auto';

  // ---- Header e formulário de adição rápida ----
  const header = document.createElement('div');
  header.className = 'flex items-center justify-between';
  header.style.cssText = 'margin-bottom:16px;flex-wrap:wrap;gap:12px';
  header.innerHTML = `
    <div>
      <h2 style="font-size:20px;font-weight:600">Tarefas</h2>
      <p class="text-sm text-muted">Checklist simples de tarefas para seu processo de estudo.</p>
    </div>
  `;
  wrapper.appendChild(header);

  // Formulário de adição rápida
  const addCard = document.createElement('div');
  addCard.className = 'card';
  addCard.style.marginBottom = '16px';
  addCard.innerHTML = `
    <div class="flex gap-2">
      <input type="text" class="form-input" id="new-task-input" placeholder="Adicionar nova tarefa..." style="flex:1" />
      <select class="form-select" id="new-task-priority" style="width:120px">
        <option value="medium">🟡 Média</option>
        <option value="high">🔴 Alta</option>
        <option value="low">🟢 Baixa</option>
      </select>
      <button class="btn btn-primary" id="add-task-btn" style="gap:4px">${Icons.plus} Adicionar</button>
    </div>
  `;
  wrapper.appendChild(addCard);

  const taskListEl = document.createElement('div');
  wrapper.appendChild(taskListEl);
  container.appendChild(wrapper);

  let localTasks = [...tasks];

  function renderList() {
    taskListEl.innerHTML = '';

    const pending = localTasks.filter(t => !t.done);
    const done = localTasks.filter(t => t.done);

    if (pending.length === 0 && done.length === 0) {
      taskListEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">✅</div>
          <div class="empty-state-title">Nenhuma tarefa</div>
          <div class="empty-state-desc">Adicione tarefas para organizar seu estudo.</div>
        </div>
      `;
      return;
    }

    if (pending.length > 0) {
      const pendingLabel = document.createElement('div');
      pendingLabel.className = 'text-xs text-muted font-semibold';
      pendingLabel.style.cssText = 'text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px';
      pendingLabel.textContent = `Pendentes (${pending.length})`;
      taskListEl.appendChild(pendingLabel);

      const pendingList = document.createElement('div');
      pendingList.className = 'card';
      pendingList.style.marginBottom = '16px';
      pending.sort((a, b) => {
        const prio = { high: 0, medium: 1, low: 2 };
        return (prio[a.priority] ?? 1) - (prio[b.priority] ?? 1);
      }).forEach(task => {
        pendingList.appendChild(buildTaskRow(task));
      });
      taskListEl.appendChild(pendingList);
    }

    if (done.length > 0) {
      const doneLabel = document.createElement('div');
      doneLabel.className = 'text-xs text-muted font-semibold';
      doneLabel.style.cssText = 'text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px';
      doneLabel.textContent = `Concluídas (${done.length})`;
      taskListEl.appendChild(doneLabel);

      const doneList = document.createElement('div');
      doneList.className = 'card';
      doneList.style.opacity = '0.6';
      done.slice(0, 20).forEach(task => {
        doneList.appendChild(buildTaskRow(task));
      });
      taskListEl.appendChild(doneList);

      if (done.length > 0) {
        const clearBtn = document.createElement('button');
        clearBtn.className = 'btn btn-ghost btn-sm';
        clearBtn.innerHTML = `${Icons.trash} Limpar concluídas`;
        clearBtn.style.cssText = 'gap:4px;margin-top:8px;color:var(--danger)';
        clearBtn.addEventListener('click', () => {
          confirmDialog('Limpar concluídas', 'Remover todas as tarefas concluídas?', async () => {
            for (const t of done) await TaskRepo.delete(t.id);
            localTasks = localTasks.filter(t => !t.done);
            renderList();
            showToast('success', 'Tarefas concluídas removidas.');
          }, true);
        });
        taskListEl.appendChild(clearBtn);
      }
    }
  }

  function buildTaskRow(task) {
    const prioColor = { high: 'var(--danger)', medium: 'var(--warning)', low: 'var(--success)' }[task.priority] ?? 'var(--border-default)';
    const prioIcon = { high: '🔴', medium: '🟡', low: '🟢' }[task.priority] ?? '⚪';

    const row = document.createElement('div');
    row.className = 'flex items-center gap-3';
    row.style.cssText = 'padding:10px 0;border-bottom:1px solid var(--border-subtle)';

    const checkbox = document.createElement('div');
    checkbox.style.cssText = `
      width:20px;height:20px;border-radius:50%;border:2px solid ${task.done ? 'var(--success)' : prioColor};
      background:${task.done ? 'var(--success)' : 'transparent'};display:flex;align-items:center;
      justify-content:center;flex-shrink:0;cursor:pointer;transition:all .15s ease;
    `;
    if (task.done) checkbox.innerHTML = `<span style="color:#fff;font-size:12px">${Icons.check}</span>`;

    const info = document.createElement('div');
    info.className = 'flex-1';
    info.innerHTML = `
      <div style="font-size:14px;text-decoration:${task.done ? 'line-through' : 'none'};color:${task.done ? 'var(--text-muted)' : 'var(--text-primary)'}">${escapeHtml(task.text)}</div>
      ${task.dueDate ? `<div class="text-xs text-muted">Prazo: ${formatDate(task.dueDate)}</div>` : ''}
    `;

    const delBtn = document.createElement('button');
    delBtn.className = 'btn btn-icon btn-ghost btn-sm';
    delBtn.innerHTML = Icons.trash;
    delBtn.style.color = 'var(--danger)';
    delBtn.style.opacity = '0.6';

    row.appendChild(checkbox);
    row.appendChild(info);
    row.appendChild(delBtn);

    checkbox.addEventListener('click', async () => {
      task.done = !task.done;
      task.updatedAt = Date.now();
      await TaskRepo.put(task);
      renderList();
    });

    delBtn.addEventListener('click', async () => {
      await TaskRepo.delete(task.id);
      localTasks = localTasks.filter(t => t.id !== task.id);
      renderList();
    });

    return row;
  }

  renderList();

  // Handler adicionar tarefa
  const addInput = addCard.querySelector('#new-task-input');
  const addPriority = addCard.querySelector('#new-task-priority');

  async function addTask() {
    const text = addInput.value.trim();
    if (!text) { showToast('error', 'Digite o texto da tarefa.'); return; }
    const now = Date.now();
    const task = {
      id: uuid(),
      text,
      done: false,
      priority: addPriority.value,
      dueDate: undefined,
      createdAt: now,
      updatedAt: now,
    };
    await TaskRepo.put(task);
    localTasks.unshift(task);
    addInput.value = '';
    addInput.focus();
    renderList();
    showToast('success', 'Tarefa adicionada!');
  }

  addCard.querySelector('#add-task-btn').addEventListener('click', addTask);
  addInput.addEventListener('keydown', e => { if (e.key === 'Enter') addTask(); });
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str ?? '';
  return d.innerHTML;
}
