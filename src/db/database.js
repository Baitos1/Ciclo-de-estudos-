// ============================================================
// CAMADA DE BANCO DE DADOS — IndexedDB nativo (sem dependências)
// Schema versão 1
// ============================================================
const DB_NAME = 'StudyCycleDB';
const DB_VERSION = 1;
// Stores e seus índices
const STORES = {
    subjects: { keyPath: 'id', indexes: [['cycleId', false], ['order', false]] },
    cycles: { keyPath: 'id', indexes: [['status', false], ['createdAt', false]] },
    cycleSessions: { keyPath: 'id', indexes: [['cycleId', false], ['order', false]] },
    studyRecords: { keyPath: 'id', indexes: [
            ['cycleId', false], ['subjectId', false],
            ['startedAt', false], ['endedAt', false]
        ] },
    timerState: { keyPath: 'id', indexes: [] }, // singleton, id = 'current'
    goals: { keyPath: 'id', indexes: [['type', false], ['period', false]] },
    tasks: { keyPath: 'id', indexes: [['done', false], ['createdAt', false]] },
    settings: { keyPath: 'key', indexes: [] }, // key-value store
    calendarDays: { keyPath: 'date', indexes: [] },
};
// ---- Conexão ----
let _db = null;
export function openDB() {
    if (_db)
        return Promise.resolve(_db);
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            for (const [storeName, config] of Object.entries(STORES)) {
                if (db.objectStoreNames.contains(storeName))
                    continue;
                const store = db.createObjectStore(storeName, { keyPath: config.keyPath });
                for (const [indexName, multiEntry] of config.indexes) {
                    store.createIndex(indexName, indexName, { multiEntry });
                }
            }
        };
        req.onsuccess = (e) => {
            _db = e.target.result;
            _db.onversionchange = () => { _db?.close(); _db = null; };
            resolve(_db);
        };
        req.onerror = () => reject(req.error);
    });
}
// ---- Utilitário de transação ----
async function tx(storeNames, mode, fn) {
    const db = await openDB();
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    const transaction = db.transaction(names, mode);
    const stores = {};
    for (const name of names)
        stores[name] = transaction.objectStore(name);
    return new Promise((resolve, reject) => {
        let result;
        const run = async () => { result = await fn(stores); };
        run().catch(reject);
        transaction.oncomplete = () => resolve(result);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(new Error('Transaction aborted'));
    });
}
function req(r) {
    return new Promise((resolve, reject) => {
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
    });
}
// ================================================================
// REPOSITÓRIO: Subjects
// ================================================================
export const SubjectRepo = {
    async getAll() {
        return tx('subjects', 'readonly', async ({ subjects }) => {
            const all = await req(subjects.getAll());
            return all.sort((a, b) => a.order - b.order);
        });
    },
    async getByCycle(cycleId) {
        return tx('subjects', 'readonly', async ({ subjects }) => {
            const index = subjects.index('cycleId');
            const all = await req(index.getAll(cycleId));
            // Desempate estável por createdAt quando 'order' é igual (ex: dados
            // legados ou múltiplas matérias criadas antes da correção de order).
            return all.sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
        });
    },
    async get(id) {
        return tx('subjects', 'readonly', ({ subjects }) => req(subjects.get(id)));
    },
    async put(subject) {
        return tx('subjects', 'readwrite', async ({ subjects }) => { await req(subjects.put(subject)); });
    },
    async delete(id) {
        return tx('subjects', 'readwrite', async ({ subjects }) => { await req(subjects.delete(id)); });
    },
    async deleteByCycle(cycleId) {
        const subs = await this.getByCycle(cycleId);
        return tx('subjects', 'readwrite', async ({ subjects }) => {
            await Promise.all(subs.map(s => req(subjects.delete(s.id))));
        });
    },
};
// ================================================================
// REPOSITÓRIO: Cycles
// ================================================================
export const CycleRepo = {
    async getAll() {
        return tx('cycles', 'readonly', async ({ cycles }) => {
            const all = await req(cycles.getAll());
            return all.sort((a, b) => b.createdAt - a.createdAt);
        });
    },
    async get(id) {
        return tx('cycles', 'readonly', ({ cycles }) => req(cycles.get(id)));
    },
    async getActive() {
        return tx('cycles', 'readonly', async ({ cycles }) => {
            const index = cycles.index('status');
            const all = await req(index.getAll('active'));
            return all[0];
        });
    },
    async put(cycle) {
        return tx('cycles', 'readwrite', async ({ cycles }) => { await req(cycles.put(cycle)); });
    },
    async delete(id) {
        return tx('cycles', 'readwrite', async ({ cycles }) => { await req(cycles.delete(id)); });
    },
};
// ================================================================
// REPOSITÓRIO: CycleSessions
// ================================================================
export const CycleSessionRepo = {
    async getByCycle(cycleId) {
        return tx('cycleSessions', 'readonly', async ({ cycleSessions }) => {
            const index = cycleSessions.index('cycleId');
            const all = await req(index.getAll(cycleId));
            return all.sort((a, b) => a.order - b.order);
        });
    },
    async put(session) {
        return tx('cycleSessions', 'readwrite', async ({ cycleSessions }) => {
            await req(cycleSessions.put(session));
        });
    },
    async putMany(sessions) {
        return tx('cycleSessions', 'readwrite', async ({ cycleSessions }) => {
            await Promise.all(sessions.map(s => req(cycleSessions.put(s))));
        });
    },
    async deleteByCycle(cycleId) {
        const sessions = await this.getByCycle(cycleId);
        return tx('cycleSessions', 'readwrite', async ({ cycleSessions }) => {
            await Promise.all(sessions.map(s => req(cycleSessions.delete(s.id))));
        });
    },
};
// ================================================================
// REPOSITÓRIO: StudyRecords
// ================================================================
export const StudyRecordRepo = {
    async getAll() {
        return tx('studyRecords', 'readonly', async ({ studyRecords }) => {
            const all = await req(studyRecords.getAll());
            return all.sort((a, b) => b.startedAt - a.startedAt);
        });
    },
    async getByCycle(cycleId) {
        return tx('studyRecords', 'readonly', async ({ studyRecords }) => {
            const index = studyRecords.index('cycleId');
            return req(index.getAll(cycleId));
        });
    },
    async getBySubject(subjectId) {
        return tx('studyRecords', 'readonly', async ({ studyRecords }) => {
            const index = studyRecords.index('subjectId');
            return req(index.getAll(subjectId));
        });
    },
    async getByDateRange(from, to) {
        return tx('studyRecords', 'readonly', async ({ studyRecords }) => {
            const index = studyRecords.index('startedAt');
            const range = IDBKeyRange.bound(from, to);
            return req(index.getAll(range));
        });
    },
    async getToday() {
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const end = start + 86400000;
        return this.getByDateRange(start, end);
    },
    async put(record) {
        return tx('studyRecords', 'readwrite', async ({ studyRecords }) => {
            await req(studyRecords.put(record));
        });
    },
    async delete(id) {
        return tx('studyRecords', 'readwrite', async ({ studyRecords }) => {
            await req(studyRecords.delete(id));
        });
    },
};
// ================================================================
// REPOSITÓRIO: TimerState (singleton)
// ================================================================
const TIMER_KEY = 'current';
export const TimerStateRepo = {
    async get() {
        return tx('timerState', 'readonly', async ({ timerState }) => {
            const r = await req(timerState.get(TIMER_KEY));
            if (!r)
                return null;
            const { id: _id, ...state } = r;
            return state;
        });
    },
    async save(state) {
        return tx('timerState', 'readwrite', async ({ timerState }) => {
            await req(timerState.put({ ...state, id: TIMER_KEY }));
        });
    },
    async clear() {
        return tx('timerState', 'readwrite', async ({ timerState }) => {
            await req(timerState.delete(TIMER_KEY));
        });
    },
};
// ================================================================
// REPOSITÓRIO: Goals
// ================================================================
export const GoalRepo = {
    async getAll() {
        return tx('goals', 'readonly', async ({ goals }) => {
            const all = await req(goals.getAll());
            return all.sort((a, b) => b.createdAt - a.createdAt);
        });
    },
    async get(id) {
        return tx('goals', 'readonly', ({ goals }) => req(goals.get(id)));
    },
    async put(goal) {
        return tx('goals', 'readwrite', async ({ goals }) => { await req(goals.put(goal)); });
    },
    async delete(id) {
        return tx('goals', 'readwrite', async ({ goals }) => { await req(goals.delete(id)); });
    },
};
// ================================================================
// REPOSITÓRIO: Tasks
// ================================================================
export const TaskRepo = {
    async getAll() {
        return tx('tasks', 'readonly', async ({ tasks }) => {
            const all = await req(tasks.getAll());
            return all.sort((a, b) => b.createdAt - a.createdAt);
        });
    },
    async put(task) {
        return tx('tasks', 'readwrite', async ({ tasks }) => { await req(tasks.put(task)); });
    },
    async delete(id) {
        return tx('tasks', 'readwrite', async ({ tasks }) => { await req(tasks.delete(id)); });
    },
};
// ================================================================
// REPOSITÓRIO: Settings
// ================================================================
const DEFAULT_SETTINGS = {
    theme: 'dark',
    soundEnabled: true,
    soundVolume: 0.7,
    notificationsEnabled: true,
    autoAdvance: false,
    showNextSubject: true,
    language: 'pt-BR',
    timerTickSound: false,
};
export const SettingsRepo = {
    async get() {
        return tx('settings', 'readonly', async ({ settings }) => {
            const r = await req(settings.get('app'));
            return r?.value ?? DEFAULT_SETTINGS;
        });
    },
    async save(s) {
        return tx('settings', 'readwrite', async ({ settings }) => {
            await req(settings.put({ key: 'app', value: s }));
        });
    },
};
// ================================================================
// REPOSITÓRIO: CalendarDays
// ================================================================
export const CalendarRepo = {
    async getMonth(year, month) {
        const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
        return tx('calendarDays', 'readonly', async ({ calendarDays }) => {
            const all = await req(calendarDays.getAll());
            return all.filter(d => d.date.startsWith(prefix));
        });
    },
    async get(date) {
        return tx('calendarDays', 'readonly', ({ calendarDays }) => req(calendarDays.get(date)));
    },
    async put(day) {
        return tx('calendarDays', 'readwrite', async ({ calendarDays }) => {
            await req(calendarDays.put(day));
        });
    },
    async upsertFromRecord(record) {
        const d = new Date(record.startedAt);
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const existing = await this.get(dateStr) ?? {
            date: dateStr, totalMinutes: 0, sessions: 0, subjects: []
        };
        existing.totalMinutes += record.studiedMinutes;
        existing.sessions += 1;
        if (!existing.subjects.includes(record.subjectId)) {
            existing.subjects.push(record.subjectId);
        }
        await this.put(existing);
    },
};
export async function exportBackup() {
    const [subjects, cycles, cycleSessions, studyRecords, goals, tasks, settings] = await Promise.all([
        SubjectRepo.getAll(),
        CycleRepo.getAll(),
        tx('cycleSessions', 'readonly', async ({ cycleSessions: cs }) => req(cs.getAll())),
        StudyRecordRepo.getAll(),
        GoalRepo.getAll(),
        TaskRepo.getAll(),
        SettingsRepo.get(),
    ]);
    return {
        version: 1,
        exportedAt: Date.now(),
        subjects, cycles, cycleSessions, studyRecords, goals, tasks, settings,
    };
}
export async function importBackup(data, mode = 'replace') {
    if (data.version !== 1)
        throw new Error('Versão de backup incompatível');
    const db = await openDB();
    if (mode === 'replace') {
        // Limpar todos os stores antes de importar
        const clearStores = ['subjects', 'cycles', 'cycleSessions', 'studyRecords', 'goals', 'tasks', 'calendarDays'];
        await new Promise((resolve, reject) => {
            const t = db.transaction(clearStores, 'readwrite');
            clearStores.forEach(s => t.objectStore(s).clear());
            t.oncomplete = () => resolve();
            t.onerror = () => reject(t.error);
        });
    }
    // Inserir dados
    const writeStores = ['subjects', 'cycles', 'cycleSessions', 'studyRecords', 'goals', 'tasks', 'settings'];
    await new Promise((resolve, reject) => {
        const t = db.transaction(writeStores, 'readwrite');
        for (const s of data.subjects)
            t.objectStore('subjects').put(s);
        for (const c of data.cycles)
            t.objectStore('cycles').put(c);
        for (const cs of data.cycleSessions)
            t.objectStore('cycleSessions').put(cs);
        for (const r of data.studyRecords)
            t.objectStore('studyRecords').put(r);
        for (const g of data.goals)
            t.objectStore('goals').put(g);
        for (const tk of data.tasks)
            t.objectStore('tasks').put(tk);
        t.objectStore('settings').put({ key: 'app', value: data.settings });
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
    });
    // Reconstruir calendarDays a partir dos studyRecords
    if (mode === 'replace') {
        for (const record of data.studyRecords) {
            await CalendarRepo.upsertFromRecord(record);
        }
    }
}
