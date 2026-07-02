// ============================================================
// STORE DO CRONÔMETRO — lógica central de estado do timer
// Singleton: apenas um timer pode existir por vez.
// ============================================================
import { TimerStateRepo, StudyRecordRepo, CycleRepo, CycleSessionRepo, SubjectRepo, CalendarRepo } from '../db/database.js';
import { uuid } from '../utils/index.js';
class TimerStore {
    constructor() {
        this.state = this.defaultState();
        this.listeners = new Set();
        this.interval = null;
        this.saveTimeout = null;
        this.audioCtx = null;
        // Controla se o evento 'session:timeup' já foi disparado para a
        // sessão/corrida atual, evitando disparo duplicado causado pela
        // consolidação periódica de elapsedSeconds (que reseta startedAt
        // e pode fazer o cálculo de displayedSeconds bater o valor exato
        // do tempo previsto em dois ticks consecutivos).
        this.timeUpFired = false;
    }
    defaultState() {
        return {
            cycleId: null,
            sessionIndex: 0,
            subjectId: null,
            cycleSessionId: null,
            plannedMinutes: 0,
            elapsedSeconds: 0,
            mode: 'idle',
            startedAt: null,
            lastPausedAt: null,
            currentCycle: null,
            currentSession: null,
            currentSubject: null,
            nextSession: null,
            nextSubject: null,
            sessions: [],
            subjects: new Map(),
        };
    }
    // ---- Subscrição reativa ----
    subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    notify() {
        this.listeners.forEach(l => l());
    }
    getState() {
        return this.state;
    }
    // ---- Inicialização: restaurar estado do IndexedDB ----
    async init() {
        const saved = await TimerStateRepo.get();
        if (!saved || !saved.cycleId)
            return;
        // Requisito de produto: "Ao fechar o navegador: o cronômetro deverá
        // ser pausado automaticamente. Ao reabrir: deverá retornar exatamente
        // ao estado anterior." Isso significa preservar o tempo decorrido até
        // o momento do fechamento, e não simplesmente descartá-lo.
        if (saved.mode === 'running' && saved.startedAt) {
            // Calcula quanto tempo passou desde o último startedAt salvo até
            // agora. Como o tick persiste a cada 10s, o pior caso de perda é
            // de ~9 segundos (aceitável); o restante é recuperado aqui.
            const elapsedSinceLastStart = Math.floor((Date.now() - saved.startedAt) / 1000);
            saved.elapsedSeconds += Math.max(0, elapsedSinceLastStart);
            saved.mode = 'paused';
            saved.lastPausedAt = Date.now();
            saved.startedAt = null;
        }
        await this.loadCycleData(saved.cycleId);
        this.state = {
            ...this.state,
            ...saved,
        };
        // Persistir o estado consolidado imediatamente para não depender
        // de uma futura pausa/play para gravar o tempo recuperado.
        await this.persistTimer();
        this.notify();
    }
    // ---- Carregar dados do ciclo ativo ----
    async loadCycleData(cycleId) {
        const [cycle, sessions] = await Promise.all([
            CycleRepo.get(cycleId),
            CycleSessionRepo.getByCycle(cycleId),
        ]);
        if (!cycle)
            return;
        const subjectIds = [...new Set(sessions.map(s => s.subjectId))];
        const subjectsArr = await Promise.all(subjectIds.map(id => SubjectRepo.get(id)));
        const subjects = new Map();
        subjectsArr.forEach(s => { if (s)
            subjects.set(s.id, s); });
        const sessionIndex = cycle.currentSessionIndex;
        const currentSession = sessions[sessionIndex] ?? null;
        const currentSubject = currentSession ? (subjects.get(currentSession.subjectId) ?? null) : null;
        const nextSession = sessions[sessionIndex + 1] ?? null;
        const nextSubject = nextSession ? (subjects.get(nextSession.subjectId) ?? null) : null;
        this.state = {
            ...this.state,
            currentCycle: cycle,
            sessions,
            subjects,
            currentSession,
            currentSubject,
            nextSession,
            nextSubject,
            cycleId,
            sessionIndex,
            subjectId: currentSubject?.id ?? null,
            cycleSessionId: currentSession?.id ?? null,
            plannedMinutes: currentSession?.plannedMinutes ?? 0,
        };
    }
    // ---- Ativar um ciclo no timer ----
    async activateCycle(cycleId) {
        await this.stopInterval();
        this.state = this.defaultState();
        this.timeUpFired = false;
        await this.loadCycleData(cycleId);
        this.state.cycleId = cycleId;
        this.state.sessionIndex = this.state.currentCycle?.currentSessionIndex ?? 0;
        this.state.mode = 'idle';
        this.state.elapsedSeconds = 0;
        this.state.startedAt = null;
        this.state.lastPausedAt = null;
        await this.persistTimer();
        this.notify();
    }
    // ---- Iniciar / Retomar ----
    async start() {
        if (this.state.mode === 'running')
            return;
        if (!this.state.cycleId)
            return;
        // Ao retomar após uma pausa que ainda não atingiu o tempo previsto,
        // o timeUpFired deve ser false (já estava false). Porém se por algum
        // motivo reiniciar uma sessão já concluída, resetamos o flag.
        const alreadyDone = this.state.elapsedSeconds >= this.state.plannedMinutes * 60;
        if (!alreadyDone) this.timeUpFired = false;
        this.state.mode = 'running';
        this.state.startedAt = Date.now();
        this.state.lastPausedAt = null;
        this.startInterval();
        await this.persistTimer();
        this.notify();
    }
    // ---- Pausar ----
    async pause() {
        if (this.state.mode !== 'running')
            return;
        // Consolidar o tempo decorrido nesta corrida antes de pausar,
        // usando timestamp absoluto (resiliente a drift do setInterval).
        this.commitElapsedFromTimestamp();
        this.stopInterval();
        this.state.mode = 'paused';
        this.state.lastPausedAt = Date.now();
        this.state.startedAt = null;
        await this.persistTimer();
        this.playSound('pause');
        this.notify();
    }
    // ---- Consolida elapsedSeconds com base no timestamp real (startedAt) ----
    // Evita perda/drift de tempo causada por setInterval ou fechamento abrupto.
    commitElapsedFromTimestamp() {
        if (this.state.mode === 'running' && this.state.startedAt) {
            const realElapsed = Math.floor((Date.now() - this.state.startedAt) / 1000);
            this.state.elapsedSeconds += Math.max(0, realElapsed);
            this.state.startedAt = Date.now(); // reinicia a base para não contar duas vezes
        }
    }
    // ---- Finalizar sessão manualmente ----
    async finishSession(overrideMinutes) {
        // Consolida o tempo real decorrido antes de qualquer cálculo,
        // garantindo que segundos "em andamento" não sejam perdidos.
        this.commitElapsedFromTimestamp();
        this.stopInterval();
        const studiedMinutes = overrideMinutes !== undefined
            ? overrideMinutes
            : Math.floor(this.state.elapsedSeconds / 60);
        await this.recordAndAdvance(studiedMinutes, overrideMinutes !== undefined);
    }
    // ---- Registro manual de estudo ----
    async recordManual(hours, minutes) {
        const totalMinutes = hours * 60 + minutes;
        if (totalMinutes <= 0)
            return;
        await this.recordAndAdvance(totalMinutes, true);
    }
    // ---- Lógica central: registrar e avançar sessão ----
    async recordAndAdvance(studiedMinutes, isManual) {
        const { currentCycle, currentSession, currentSubject, sessionIndex, sessions } = this.state;
        if (!currentCycle || !currentSession || !currentSubject)
            return;
        const plannedMinutes = currentSession.plannedMinutes;
        const extraMinutes = Math.max(0, studiedMinutes - plannedMinutes);
        const now = Date.now();
        // Salvar registro de estudo
        const record = {
            id: uuid(),
            cycleId: currentCycle.id,
            subjectId: currentSubject.id,
            cycleSessionId: currentSession.id,
            sessionIndex,
            plannedMinutes,
            studiedMinutes: Math.min(studiedMinutes, plannedMinutes), // apenas o previsto conta para progresso
            extraMinutes,
            isManual,
            startedAt: this.state.startedAt ?? now - studiedMinutes * 60000,
            endedAt: now,
        };
        await StudyRecordRepo.put(record);
        await CalendarRepo.upsertFromRecord(record);
        // Atualizar minutos estudados na matéria
        const updatedSubject = {
            ...currentSubject,
            studiedMinutes: currentSubject.studiedMinutes + studiedMinutes,
            updatedAt: now,
        };
        await SubjectRepo.put(updatedSubject);
        this.state.subjects.set(updatedSubject.id, updatedSubject);
        // Verificar se é a última sessão do ciclo
        const isLastSession = sessionIndex >= sessions.length - 1;
        if (isLastSession) {
            await this.completeCycle(currentCycle);
        }
        else {
            // Avançar para a próxima sessão
            const nextIndex = sessionIndex + 1;
            const updatedCycle = {
                ...currentCycle,
                currentSessionIndex: nextIndex,
                updatedAt: now,
            };
            await CycleRepo.put(updatedCycle);
            // Recarregar dados do ciclo com novo índice
            await this.loadCycleData(currentCycle.id);
            this.state.mode = 'idle';
            this.state.elapsedSeconds = 0;
            this.state.startedAt = null;
            this.state.lastPausedAt = null;
            // Resetar o flag para a nova sessão poder disparar seu próprio evento de tempo esgotado
            this.timeUpFired = false;
            await this.persistTimer();
            this.notify();
            // Disparar evento de conclusão de sessão
            window.dispatchEvent(new CustomEvent('session:completed', {
                detail: { studiedMinutes, plannedMinutes, extraMinutes, record }
            }));
        }
    }
    // ---- Completar ciclo e criar novo automaticamente ----
    async completeCycle(cycle) {
        const now = Date.now();
        // Marcar ciclo atual como concluído
        const completedCycle = {
            ...cycle,
            status: 'completed',
            completedAt: now,
            updatedAt: now,
        };
        await CycleRepo.put(completedCycle);
        // Clonar ciclo para criar um novo idêntico
        const sessions = await CycleSessionRepo.getByCycle(cycle.id);
        const subjects = await SubjectRepo.getByCycle(cycle.id);
        const newCycleId = uuid();
        const newCycle = {
            ...cycle,
            id: newCycleId,
            status: 'active',
            currentSessionIndex: 0,
            generation: (cycle.generation ?? 1) + 1,
            parentCycleId: cycle.parentCycleId ?? cycle.id,
            completedAt: undefined,
            createdAt: now,
            updatedAt: now,
        };
        await CycleRepo.put(newCycle);
        // Clonar sessões do ciclo
        const newSessions = sessions.map((s, i) => ({
            ...s,
            id: uuid(),
            cycleId: newCycleId,
            order: i,
        }));
        await CycleSessionRepo.putMany(newSessions);
        // Clonar matérias zerando tempo estudado
        const subjectIdMap = new Map(); // oldId -> newId
        for (const subject of subjects) {
            const newSubjectId = uuid();
            subjectIdMap.set(subject.id, newSubjectId);
            const newSubject = {
                ...subject,
                id: newSubjectId,
                cycleId: newCycleId,
                studiedMinutes: 0,
                createdAt: now,
                updatedAt: now,
            };
            await SubjectRepo.put(newSubject);
        }
        // Atualizar subjectId nas novas sessões
        for (const session of newSessions) {
            const mappedId = subjectIdMap.get(session.subjectId);
            if (mappedId) {
                session.subjectId = mappedId;
                await CycleSessionRepo.put(session);
            }
        }
        // Ativar o novo ciclo no timer
        await this.activateCycle(newCycleId);
        window.dispatchEvent(new CustomEvent('cycle:completed', {
            detail: { completedCycle, newCycleId }
        }));
    }
    // ---- Ticker interno ----
    startInterval() {
        this.stopInterval();
        this.interval = setInterval(() => this.tick(), 1000);
    }
    stopInterval() {
        if (this.interval !== null) {
            clearInterval(this.interval);
            this.interval = null;
        }
    }
    async tick() {
        if (this.state.mode !== 'running')
            return;
        // Calcula o tempo real decorrido a partir do timestamp absoluto,
        // em vez de simplesmente incrementar +1 (evita drift de setInterval
        // quando a aba fica em background e o navegador desacelera timers).
        const realElapsed = this.state.startedAt
            ? Math.floor((Date.now() - this.state.startedAt) / 1000)
            : 0;
        const displayedSeconds = this.state.elapsedSeconds + realElapsed;
        const plannedSeconds = this.state.plannedMinutes * 60;
        // Disparar evento de tempo esgotado uma única vez por sessão.
        // Usamos '>=' (em vez de '===') como salvaguarda: se a aba ficar em
        // background e o navegador atrasar o setInterval, é possível que o
        // tick "pule" o segundo exato — '>=' garante que o evento ainda
        // dispare. A flag timeUpFired garante que dispare só uma vez.
        if (displayedSeconds >= plannedSeconds && !this.timeUpFired) {
            this.timeUpFired = true;
            this.playSound('complete');
            window.dispatchEvent(new CustomEvent('session:timeup', {
                detail: { plannedMinutes: this.state.plannedMinutes }
            }));
        }
        // Persistir a cada 10 segundos (consolidando o tempo real) para não
        // sobrecarregar o IndexedDB com escritas a cada tick.
        if (realElapsed > 0 && realElapsed % 10 === 0) {
            this.commitElapsedFromTimestamp();
            await this.persistTimer();
        }
        this.notify();
    }
    // ---- Sons via Web Audio API ----
    async playSound(type) {
        try {
            if (!this.audioCtx) {
                this.audioCtx = new AudioContext();
            }
            const ctx = this.audioCtx;
            if (ctx.state === 'suspended')
                await ctx.resume();
            if (type === 'complete') {
                // 3 beeps ascendentes
                const freqs = [880, 1100, 1320];
                freqs.forEach((freq, i) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.frequency.value = freq;
                    osc.type = 'sine';
                    const t = ctx.currentTime + i * 0.28;
                    gain.gain.setValueAtTime(0, t);
                    gain.gain.linearRampToValueAtTime(0.3, t + 0.02);
                    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
                    osc.start(t);
                    osc.stop(t + 0.25);
                });
            }
            else {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.frequency.value = 440;
                osc.type = 'sine';
                const t = ctx.currentTime;
                gain.gain.setValueAtTime(0.2, t);
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
                osc.start(t);
                osc.stop(t + 0.2);
            }
        }
        catch {
            // Ignorar erros de áudio (browser policies)
        }
    }
    // ---- Persistência ----
    async persistTimer() {
        const { currentCycle: _cc, currentSession: _cs, currentSubject: _csu, nextSession: _ns, nextSubject: _nsu, sessions: _s, subjects: _su, ...timerState } = this.state;
        await TimerStateRepo.save(timerState);
    }
    // ---- Tempo real decorrido (consolidado + em andamento) ----
    // Esta é a fonte de verdade para a UI: soma o tempo já consolidado
    // (elapsedSeconds) com o tempo decorrido desde o último startedAt,
    // se o timer estiver rodando agora.
    getDisplayedElapsedSeconds() {
        if (this.state.mode === 'running' && this.state.startedAt) {
            const realElapsed = Math.floor((Date.now() - this.state.startedAt) / 1000);
            return this.state.elapsedSeconds + Math.max(0, realElapsed);
        }
        return this.state.elapsedSeconds;
    }
    // ---- Getters derivados ----
    get remainingSeconds() {
        const planned = this.state.plannedMinutes * 60;
        return Math.max(0, planned - this.getDisplayedElapsedSeconds());
    }
    get isOvertime() {
        return this.getDisplayedElapsedSeconds() > this.state.plannedMinutes * 60;
    }
    get progressPct() {
        const planned = this.state.plannedMinutes * 60;
        if (planned <= 0)
            return 0;
        return Math.min(100, Math.round((this.getDisplayedElapsedSeconds() / planned) * 100));
    }
    // ---- Cleanup ----
    destroy() {
        this.stopInterval();
        this.listeners.clear();
    }
}
// Singleton global
export const timerStore = new TimerStore();

// ---- Persistência forçada ao fechar/ocultar a aba ----
// Garante que o tempo decorrido não seja perdido se o usuário fechar
// o navegador abruptamente enquanto o cronômetro está rodando.
// O requisito de produto é: ao fechar, o cronômetro deve ficar pausado
// e, ao reabrir, retornar exatamente ao estado anterior (tempo preservado).
if (typeof window !== 'undefined') {
    const persistOnExit = () => {
        const state = timerStore.getState();
        if (state.mode === 'running') {
            timerStore.commitElapsedFromTimestamp();
            // Persistência síncrona best-effort: IndexedDB é assíncrono e
            // pode não completar a tempo do unload, mas o commit acima já
            // atualiza o estado em memória; o próximo evento (visibilitychange
            // ou periodic tick) tende a já ter persistido nos últimos 10s.
            timerStore.persistTimer();
        }
    };
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) persistOnExit();
    });
    window.addEventListener('beforeunload', persistOnExit);
    window.addEventListener('pagehide', persistOnExit);
}
