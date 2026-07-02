# Study Cycle Manager

> Progressive Web App para gerenciamento pessoal de ciclos de estudo — offline-first, sem login, dados locais.

---

## Índice

1. [Instalação e uso](#instalação-e-uso)
2. [Estrutura do projeto](#estrutura-do-projeto)
3. [Funcionamento](#funcionamento)
4. [Backup e restauração](#backup-e-restauração)
5. [Manutenção e extensão](#manutenção-e-extensão)
6. [Futuras expansões](#futuras-expansões)

---

## Instalação e uso

### Opção A — Servidor local simples (recomendado para uso diário)

O app não requer build, bundler ou Node.js instalado. Qualquer servidor HTTP estático funciona.

```bash
# Python (pré-instalado na maioria dos sistemas)
cd study-cycle
python3 -m http.server 8080

# Node.js (alternativa)
npx serve .

# VS Code: instale a extensão "Live Server" e clique em "Go Live"
```

Abra no navegador: **http://localhost:8080**

### Opção B — Arquivo direto (sem servidor)

Não funciona por limitações de segurança dos navegadores com ES Modules em `file://`. Use sempre um servidor HTTP.

### Instalação como PWA (app nativo)

1. Acesse o app pelo servidor HTTP
2. Chrome/Edge desktop: clique no ícone de instalação na barra de endereço (ou ⋮ → "Instalar Study Cycle Manager")
3. Android Chrome: toque no banner automático "Adicionar à tela inicial"
4. iOS Safari: toque em Compartilhar → "Adicionar à Tela de Início"

Após instalado, o app abre sem a barra do navegador e funciona 100% offline.

---

## Estrutura do projeto

```
study-cycle/
├── index.html                  # HTML único — todo o CSS global e bootstrap do app
├── sw.js                       # Service Worker (cache offline-first)
├── manifest.webmanifest        # Manifest PWA (nome, ícones, cores)
├── icons/                      # Ícones do app (192px e 512px)
│   ├── icon-192.png
│   ├── icon-512.png
│   └── icon.svg
├── sounds/                     # Sons do cronômetro (WAV)
│   ├── session-end.wav
│   ├── tick.wav
│   └── pause.wav
└── src/
    ├── main.js                 # Entry point — bootstrap e inicialização
    ├── app.js                  # App shell — sidebar, topbar, roteamento, eventos globais
    ├── pages.js                # Registro central de páginas
    ├── types/
    │   └── index.ts            # Tipos TypeScript (documentação, não executado)
    ├── db/
    │   └── database.js         # Banco IndexedDB — todos os repositórios + backup
    ├── store/
    │   ├── timerStore.js       # Store reativo do cronômetro (singleton)
    │   └── appStore.js         # Settings store + UI store
    ├── utils/
    │   └── index.js            # Utilitários: formatação, datas, cores, uuid, debounce
    ├── shared/
    │   └── components/
    │       └── ui.js           # Componentes de UI: icons, helpers visuais, modais
    └── modules/
        ├── timer/              # Tela principal: cronômetro, matéria atual, progresso
        │   ├── page.js
        │   ├── timerDisplay.js
        │   ├── manualRecordModal.js
        │   └── todayHistory.js
        ├── cycles/             # Gerenciamento de ciclos e sequência de sessões
        │   ├── page.js
        │   ├── cycleModal.js
        │   ├── cycleDetail.js
        │   └── sessionBuilder.js
        ├── subjects/           # Matérias: modal de criação/edição, recursos
        │   ├── subjectModal.js
        │   └── subjectResources.js
        ├── dashboard/          # Dashboard com métricas e calendário mensal
        │   └── page.js
        ├── calendar/           # Calendário interativo de histórico
        │   └── page.js
        ├── goals/              # Metas personalizadas (horas, questões, checklist)
        │   └── page.js
        ├── tasks/              # Checklist de tarefas de estudo
        │   └── page.js
        ├── reports/            # Relatórios, heatmap semanal, exportação CSV
        │   └── page.js
        ├── search/             # Pesquisa global de matérias, links e PDFs
        │   └── page.js
        └── settings/           # Configurações, backup, tema, sons
            └── page.js
```

---

## Funcionamento

### Banco de dados

Todos os dados ficam no **IndexedDB** do navegador (banco `StudyCycleDB`), organizado nas seguintes tabelas:

| Tabela | Conteúdo |
|---|---|
| `subjects` | Matérias com links, PDFs e progresso |
| `cycles` | Ciclos de estudo e status |
| `cycleSessions` | Sequência de sessões de cada ciclo |
| `studyRecords` | Histórico de todas as sessões realizadas |
| `timerState` | Estado persistido do cronômetro |
| `goals` | Metas personalizadas |
| `tasks` | Checklist de tarefas |
| `settings` | Configurações do app |
| `calendarDays` | Índice diário para o calendário |

### Ciclos de estudo

1. **Crie um ciclo** com nome e categoria em "Ciclos"
2. **Adicione matérias** ao ciclo (cor, ícone, links, PDFs)
3. **Monte a sequência** de sessões manualmente (ex: Português 1h → Matemática 2h → ...)
4. **Ative o ciclo** com o botão "Estudar este ciclo"

A sequência é **respeitada exatamente**. O sistema avança automaticamente para a próxima sessão quando a atual for concluída.

### Cronômetro

- **Iniciar/Pausar/Continuar**: controla a contagem regressiva da sessão atual
- **Finalizar Sessão**: encerra a sessão atual e avança para a próxima, independente do tempo
- **Registro manual**: registra tempo estudado sem usar o cronômetro (avança a sessão)
- **Tempo esgotado**: ao completar o tempo previsto, um popup pergunta se deseja avançar ou continuar
- **Última sessão**: ao concluir, o ciclo é marcado como concluído e um **novo ciclo idêntico é criado automaticamente**
- **Persistência**: fechar o navegador pausa o cronômetro e preserva todo o tempo decorrido

### Cronômetro — detalhes técnicos

O timer usa **timestamps absolutos** (`Date.now()`) como fonte de verdade, não apenas incremento via `setInterval`. Isso garante:
- Sem drift temporal mesmo em abas em background (navegadores desaceleram `setInterval`)
- Preservação exata do tempo ao fechar/reabrir o app
- Persistência automática a cada 10 segundos + no `beforeunload`/`visibilitychange`

---

## Backup e restauração

### Exportar backup

Acesse **Configurações → Exportar backup**. Um arquivo `.json` com todos os dados será baixado.

O arquivo contém:
```json
{
  "version": 1,
  "exportedAt": 1234567890,
  "subjects": [...],
  "cycles": [...],
  "cycleSessions": [...],
  "studyRecords": [...],
  "goals": [...],
  "tasks": [...],
  "settings": {...}
}
```

### Importar backup

Acesse **Configurações → Importar backup** e selecione o arquivo `.json`.

Opções de importação:
- **Substituir todos os dados**: apaga tudo e importa o backup (útil para restauração completa)
- **Mesclar com dados atuais**: adiciona os dados do backup sem remover os dados existentes (útil para transferir entre dispositivos)

### Exportar histórico em CSV

Acesse **Relatórios → Exportar CSV** para obter um arquivo com todas as sessões de estudo, compatível com Excel/Google Sheets.

### Transferir entre dispositivos

1. No dispositivo de origem: **Configurações → Exportar backup**
2. Transfira o arquivo JSON para o dispositivo de destino
3. No dispositivo de destino: **Configurações → Importar backup → Substituir todos os dados**

---

## Manutenção e extensão

### Adicionar uma nova página

1. Crie `src/modules/nome-modulo/page.js`
2. Importe `registerPage` de `../../app.js`
3. Registre a página: `registerPage('id-da-rota', (container) => { ... })`
4. Adicione o import em `src/pages.js`
5. Adicione o item de navegação em `src/app.js` nos arrays `NAV_ITEMS` e/ou `BOTTOM_NAV_ITEMS`

### Adicionar uma nova entidade ao banco

1. Adicione as interfaces em `src/types/index.ts` (documentação)
2. Crie o store no `src/db/database.js`:
   - Adicione o nome e índices em `STORES`
   - Incremente `DB_VERSION`
   - Adicione lógica de migration se necessário
   - Crie o repositório com os métodos CRUD
3. Adicione a entidade ao `exportBackup()` e `importBackup()`

### Alterar o esquema do banco (migration)

Incremente `DB_VERSION` em `database.js` e adicione o caso no handler `onupgradeneeded`:

```js
req.onupgradeneeded = (e) => {
  const db = e.target.result;
  const oldVersion = e.oldVersion;

  if (oldVersion < 2) {
    // Adicionar novo store ou índice para versão 2
    const store = db.createObjectStore('novaEntidade', { keyPath: 'id' });
    store.createIndex('campo', 'campo', { multiEntry: false });
  }
};
```

### Adicionar suporte a um novo tipo de recurso em matérias

Edite `src/modules/subjects/subjectModal.js` para adicionar o novo campo ao estado e ao formulário, e `src/modules/subjects/subjectResources.js` para renderizá-lo na tela do Timer.

### Depuração

Abra o DevTools do navegador (F12):
- **Console**: logs e erros
- **Application → IndexedDB → StudyCycleDB**: inspecionar todos os dados
- **Application → Service Workers**: verificar status do SW, forçar atualização

---

## Futuras expansões

### Sincronização entre dispositivos (sugestão de implementação)

O banco local pode ser sincronizado com Google Drive via API OAuth2, sem backend próprio:

1. Adicionar botão "Sincronizar com Google Drive" em Configurações
2. Usar `gapi.auth2` para autenticar o usuário
3. Chamar `exportBackup()` e salvar o JSON na pasta "App Data" do Drive
4. Na abertura, verificar se há backup mais recente no Drive e importar automaticamente

### Algoritmo de revisão espaçada (SM-2)

Adicionar uma entidade `reviews` e um store `reviewItems`:
- Ao estudar uma matéria, registrar tópicos para revisão com `dueDate`
- Implementar o algoritmo SM-2 (`interval = interval * easeFactor`)
- Exibir fila de revisão na tela do Timer com botões "Fácil / Médio / Difícil"

### Estatísticas avançadas (gráficos)

O módulo de Relatórios pode ser expandido com:
- Gráfico de barras de horas por semana (usar `<canvas>` ou SVG nativo)
- Gráfico de pizza de proporção de matérias
- Linha de tendência de progresso do ciclo ao longo do tempo
- Previsão de conclusão do ciclo com base na média diária atual

### Notificações programadas

Com `ServiceWorkerRegistration.showNotification()` e `PushManager`:
- Lembrete diário de estudo (horário configurável)
- Alertas de revisão pendente
- Celebração ao concluir um ciclo

### Suporte a múltiplos temas

Expandir o CSS em `index.html` com mais variações de tema além de dark/light:
- Adicionar tema "Amoled" (fundo preto puro para OLED)
- Tema "Sepia" (fundo amarelado para leitura noturna)
- Paleta de acento configurável pelo usuário

---

*Study Cycle Manager — 2025 — Projeto pessoal, sem dependências externas de runtime.*
