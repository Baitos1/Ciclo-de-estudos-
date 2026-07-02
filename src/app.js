// ============================================================
// APP.JS — App Shell: layout, roteamento e navegação
// ============================================================

import { uiStore, settingsStore } from './store/appStore.js';
import { timerStore } from './store/timerStore.js';
import { Icons, showToast } from './shared/components/ui.js';
import { CycleRepo } from './db/database.js';

// Registro de páginas — cada módulo se registra aqui via registerPage()
const pageRegistry = new Map();

export function registerPage(id, renderFn) {
  pageRegistry.set(id, renderFn);
}

// Registro de "resetters" de sub-rota: módulos como cycles podem ter uma
// sub-navegação interna (lista -> detalhe). Quando o usuário clica de novo
// no item do menu principal, queremos voltar à raiz daquele módulo.
const subRouteResetters = new Map();

export function registerSubRouteReset(pageId, resetFn) {
  subRouteResetters.set(pageId, resetFn);
}

// Itens de navegação (ordem fixa)
const NAV_ITEMS = [
  { id: 'timer',     label: 'Matéria Atual', icon: Icons.timer },
  { id: 'dashboard',  label: 'Dashboard',     icon: Icons.dashboard },
  { id: 'cycles',     label: 'Ciclos',        icon: Icons.cycles },
  { id: 'calendar',   label: 'Calendário',    icon: Icons.calendar },
  { id: 'goals',      label: 'Metas',         icon: Icons.goals },
  { id: 'tasks',      label: 'Tarefas',       icon: Icons.tasks },
  { id: 'reports',    label: 'Relatórios',    icon: Icons.report },
];

// Itens da bottom nav mobile (subset priorizado conforme especificação)
const BOTTOM_NAV_ITEMS = [
  { id: 'timer',     label: 'Estudo',  icon: Icons.timer },
  { id: 'cycles',    label: 'Ciclos',  icon: Icons.cycles },
  { id: 'dashboard', label: 'Painel',  icon: Icons.dashboard },
  { id: 'goals',     label: 'Metas',   icon: Icons.goals },
  { id: 'settings',  label: 'Config',  icon: Icons.settings },
];

const PAGE_TITLES = {
  timer: 'Matéria Atual',
  dashboard: 'Dashboard',
  cycles: 'Ciclos de Estudo',
  calendar: 'Calendário',
  goals: 'Metas',
  tasks: 'Tarefas',
  reports: 'Relatórios',
  settings: 'Configurações',
  search: 'Pesquisar',
};

let rootEl = null;
let pageContentEl = null;
let currentCleanup = null; // função de limpeza da página atual (remove listeners)

export function renderApp(root) {
  rootEl = root;
  root.innerHTML = '';

  const layout = document.createElement('div');
  layout.className = 'app-layout';

  // ---- Sidebar Overlay (mobile) ----
  const overlay = document.createElement('div');
  overlay.className = 'sidebar-overlay';
  overlay.addEventListener('click', () => uiStore.closeSidebar());

  // ---- Sidebar ----
  const sidebar = buildSidebar();

  // ---- Main content ----
  const main = document.createElement('div');
  main.className = 'main-content';

  const topbar = buildTopbar();
  pageContentEl = document.createElement('div');
  pageContentEl.className = 'page-content';
  pageContentEl.id = 'page-content';

  main.appendChild(topbar);
  main.appendChild(pageContentEl);

  // ---- Bottom Nav (mobile) ----
  const bottomNav = buildBottomNav();

  layout.appendChild(overlay);
  layout.appendChild(sidebar);
  layout.appendChild(main);
  root.appendChild(layout);
  root.appendChild(bottomNav);

  // ---- Reatividade: sidebar abre/fecha ----
  uiStore.subscribe(state => {
    sidebar.classList.toggle('open', state.sidebarOpen);
    overlay.classList.toggle('visible', state.sidebarOpen);
  });

  // ---- Reatividade: navegação ----
  uiStore.subscribe(state => {
    updateActiveNav(sidebar, bottomNav, state.activePage);
    updateTopbarTitle(topbar, state.activePage);
  });

  // ---- Renderizar página inicial ----
  renderCurrentPage();
  uiStore.subscribe(() => renderCurrentPage());

  // ---- Toasts reativos ----
  setupToastBridge();

  // ---- Listeners de eventos globais do timer ----
  setupGlobalTimerListeners();
}

let lastRenderedPage = null;

function renderCurrentPage() {
  const { activePage } = uiStore.getState();
  if (activePage === lastRenderedPage) return; // evita re-render redundante
  lastRenderedPage = activePage;

  if (currentCleanup) {
    try { currentCleanup(); } catch { /* noop */ }
    currentCleanup = null;
  }

  pageContentEl.innerHTML = '';
  const renderFn = pageRegistry.get(activePage);

  if (!renderFn) {
    pageContentEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🚧</div>
        <div class="empty-state-title">Módulo em construção</div>
        <div class="empty-state-desc">A página "${activePage}" ainda será implementada nas próximas etapas do projeto.</div>
      </div>
    `;
    return;
  }

  const result = renderFn(pageContentEl);
  if (typeof result === 'function') currentCleanup = result;
}

// Permite forçar re-render da página atual (ex: após navegação para a mesma página com novo contexto)
export function refreshCurrentPage() {
  lastRenderedPage = null;
  renderCurrentPage();
}

function buildSidebar() {
  const sidebar = document.createElement('aside');
  sidebar.className = 'sidebar';

  sidebar.innerHTML = `
    <div class="sidebar-logo">
      <div class="sidebar-logo-icon">📚</div>
      <div>
        <div class="sidebar-logo-text">Study Cycle</div>
        <div class="sidebar-logo-sub">Manager</div>
      </div>
    </div>
    <nav class="sidebar-nav" id="sidebar-nav-list"></nav>
    <div class="sidebar-bottom">
      <div class="nav-item" data-nav="settings">
        ${Icons.settings}
        <span>Configurações</span>
      </div>
    </div>
  `;

  const navList = sidebar.querySelector('#sidebar-nav-list');
  NAV_ITEMS.forEach(item => {
    const navItem = document.createElement('div');
    navItem.className = 'nav-item';
    navItem.dataset.nav = item.id;
    navItem.innerHTML = `${item.icon}<span>${item.label}</span>`;
    navItem.addEventListener('click', () => handleNavClick(item.id));
    navList.appendChild(navItem);
  });

  sidebar.querySelector('[data-nav="settings"]').addEventListener('click', () => {
    handleNavClick('settings');
  });

  return sidebar;
}

function handleNavClick(pageId) {
  const { activePage } = uiStore.getState();
  if (activePage === pageId) {
    // Já está nesta página: resetar sub-rota interna (ex: voltar de detalhe -> lista)
    const reset = subRouteResetters.get(pageId);
    if (reset) reset();
    refreshCurrentPage();
  } else {
    uiStore.navigate(pageId);
  }
}

function buildBottomNav() {
  const nav = document.createElement('nav');
  nav.className = 'bottom-nav';

  BOTTOM_NAV_ITEMS.forEach(item => {
    const navItem = document.createElement('div');
    navItem.className = 'bottom-nav-item';
    navItem.dataset.nav = item.id;
    navItem.innerHTML = `${item.icon}<span>${item.label}</span>`;
    navItem.addEventListener('click', () => handleNavClick(item.id));
    nav.appendChild(navItem);
  });

  return nav;
}

function buildTopbar() {
  const topbar = document.createElement('div');
  topbar.className = 'topbar';

  topbar.innerHTML = `
    <button class="topbar-menu-btn" id="menu-btn">${Icons.menu}</button>
    <div class="topbar-title" id="topbar-title">Matéria Atual</div>
    <div class="topbar-actions">
      <button class="btn btn-icon btn-ghost" id="search-btn" title="Pesquisar">${Icons.search}</button>
    </div>
  `;

  topbar.querySelector('#menu-btn').addEventListener('click', () => uiStore.toggleSidebar());
  topbar.querySelector('#search-btn').addEventListener('click', () => uiStore.navigate('search'));

  return topbar;
}

function updateActiveNav(sidebar, bottomNav, activePage) {
  sidebar.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.nav === activePage);
  });
  bottomNav.querySelectorAll('.bottom-nav-item').forEach(item => {
    item.classList.toggle('active', item.dataset.nav === activePage);
  });
}

function updateTopbarTitle(topbar, activePage) {
  const titleEl = topbar.querySelector('#topbar-title');
  if (titleEl) titleEl.textContent = PAGE_TITLES[activePage] || 'Study Cycle';
}

// ---- Toast bridge: conecta uiStore.toast() ao DOM ----
function setupToastBridge() {
  let lastToastIds = new Set();
  uiStore.subscribe(state => {
    const currentIds = new Set(state.toasts.map(t => t.id));
    // Renderizar novos toasts
    state.toasts.forEach(toast => {
      if (!lastToastIds.has(toast.id)) {
        renderToastDOM(toast);
      }
    });
    lastToastIds = currentIds;
  });
}

function renderToastDOM(toast) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };

  const el = document.createElement('div');
  el.className = `toast toast-${toast.type}`;
  el.innerHTML = `
    <span style="font-size:16px">${icons[toast.type]}</span>
    <span style="flex:1;font-size:14px">${toast.message}</span>
    <button style="background:none;border:none;color:var(--text-muted);cursor:pointer;padding:2px;font-size:16px;line-height:1">×</button>
  `;
  el.querySelector('button').addEventListener('click', () => {
    uiStore.dismissToast(toast.id);
    el.remove();
  });
  container.appendChild(el);

  setTimeout(() => {
    el.classList.add('removing');
    setTimeout(() => el.remove(), 300);
  }, toast.duration || 3500);
}

// ---- Listeners globais de eventos do timer (cross-module) ----
function setupGlobalTimerListeners() {
  window.addEventListener('session:timeup', () => {
    const settings = settingsStore.getState();
    if (settings.autoAdvance) {
      // Avançar automaticamente sem mostrar popup
      timerStore.finishSession().then(() => {
        showToast('success', 'Sessão concluída! Avançando automaticamente.');
      });
    } else {
      showSessionTimeUpPopup();
    }
  });

  window.addEventListener('cycle:completed', (e) => {
    showCycleCompletedPopup(e.detail);
  });

  // Tick sound: escuta notificações do store a cada segundo quando habilitado
  timerStore.subscribe(() => {
    const s = timerStore.getState();
    const settings = settingsStore.getState();
    if (s.mode === 'running' && settings.timerTickSound && settings.soundEnabled) {
      playTickSound(settings.soundVolume);
    }
  });
}

// Som de tick leve (Web Audio API)
let _tickCtx = null;
function playTickSound(volume) {
  try {
    if (!_tickCtx) _tickCtx = new AudioContext();
    if (_tickCtx.state === 'suspended') _tickCtx.resume();
    const osc = _tickCtx.createOscillator();
    const gain = _tickCtx.createGain();
    osc.connect(gain);
    gain.connect(_tickCtx.destination);
    osc.frequency.value = 1000;
    osc.type = 'sine';
    const t = _tickCtx.currentTime;
    gain.gain.setValueAtTime(volume * 0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.start(t);
    osc.stop(t + 0.05);
  } catch { /* ignorar erros de áudio */ }
}

function showSessionTimeUpPopup() {
  const state = timerStore.getState();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box" style="max-width:420px;text-align:center">
      <div style="font-size:56px;margin-bottom:16px">⏰</div>
      <h2 class="modal-title">Tempo de sessão concluído!</h2>
      <p class="modal-subtitle">
        Você completou o tempo previsto para <strong style="color:var(--text-primary)">${state.currentSubject?.name ?? 'esta matéria'}</strong>.
        Deseja continuar estudando ou avançar para a próxima sessão?
      </p>
      <div class="modal-footer" style="justify-content:center">
        <button class="btn btn-secondary" id="continue-studying">Continuar estudando</button>
        <button class="btn btn-primary" id="advance-session">Avançar sessão</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('#continue-studying').addEventListener('click', () => {
    overlay.remove();
  });

  overlay.querySelector('#advance-session').addEventListener('click', async () => {
    overlay.remove();
    await timerStore.finishSession();
    showToast('success', 'Sessão concluída! Avançando para a próxima matéria.');
  });
}

function showCycleCompletedPopup(detail) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-box" style="max-width:440px;text-align:center">
      <div style="font-size:64px;margin-bottom:16px">🎉</div>
      <h2 class="modal-title">Ciclo concluído!</h2>
      <p class="modal-subtitle">
        Parabéns! Você concluiu todas as sessões deste ciclo de estudos.
        Um novo ciclo idêntico foi criado automaticamente e já está ativo.
      </p>
      <div class="modal-footer" style="justify-content:center">
        <button class="btn btn-primary" id="ok-btn">Continuar estudando</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('#ok-btn').addEventListener('click', () => {
    overlay.remove();
    refreshCurrentPage();
  });
}
