// ============================================================
// MAIN.JS — Entry point do Study Cycle Manager
// App modular em Vanilla JS/TS puro sem dependências de build
// ============================================================

import { openDB } from './db/database.js';
import { settingsStore, uiStore } from './store/appStore.js';
import { timerStore } from './store/timerStore.js';
import { renderApp } from './app.js';
import './pages.js'; // registra todas as páginas implementadas

async function bootstrap() {
  try {
    // 1. Abrir banco de dados
    await openDB();

    // 2. Carregar configurações (aplica tema)
    await settingsStore.load();

    // 3. Restaurar estado do timer
    await timerStore.init();

    // 4. Restaurar página ativa
    uiStore.restoreNavigation();

    // 5. Renderizar app
    renderApp(document.getElementById('root'));

    // 6. Esconder loading screen
    const loader = document.getElementById('app-loader');
    if (loader) {
      loader.classList.add('hidden');
      setTimeout(() => loader.remove(), 400);
    }

    // 7. Registrar listener de visibilidade (pausar timer ao ocultar)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        // App foi para background — persistir estado mas não pausar
        // (comportamento: continua funcionando em background)
      }
    });

    // 8. Detectar atualização de SW
    window.addEventListener('sw:update-available', () => {
      uiStore.toast('info', '🔄 Nova versão disponível! Recarregue para atualizar.', 8000);
    });

    // 9. Verificar ação da URL (shortcut PWA)
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'start') {
      uiStore.navigate('timer');
    }

  } catch (error) {
    console.error('Erro ao inicializar o app:', error);
    const loaderEl = document.getElementById('app-loader');
    if (loaderEl) {
      loaderEl.innerHTML = `
        <div style="text-align:center;padding:24px;color:#ef4444">
          <div style="font-size:48px;margin-bottom:16px">⚠️</div>
          <div style="font-size:18px;font-weight:600;margin-bottom:8px">Erro ao inicializar</div>
          <div style="font-size:14px;color:#a0a0b8;margin-bottom:20px">${error instanceof Error ? error.message : 'Erro desconhecido'}</div>
          <button onclick="location.reload()" style="
            background:linear-gradient(135deg,#6366f1,#8b5cf6);
            color:white;border:none;padding:12px 24px;
            border-radius:10px;font-size:14px;cursor:pointer
          ">Tentar novamente</button>
        </div>
      `;
    }
  }
}

bootstrap();
