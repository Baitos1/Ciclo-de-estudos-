// ============================================================
// APP STORE — estado global reativo sem dependências externas
// Padrão: pub/sub simples com snapshot imutável
// ============================================================
import { SettingsRepo } from '../db/database.js';
// Store genérico reativo
class ReactiveStore {
    constructor(initialState) {
        this.listeners = new Set();
        this.state = { ...initialState };
    }
    getState() {
        return this.state;
    }
    setState(partial) {
        this.state = { ...this.state, ...partial };
        this.notify();
    }
    subscribe(listener) {
        this.listeners.add(listener);
        listener(this.state); // emitir estado atual imediatamente
        return () => this.listeners.delete(listener);
    }
    notify() {
        const snapshot = this.state;
        this.listeners.forEach(l => l(snapshot));
    }
}
// ---- Settings Store ----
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
class SettingsStore extends ReactiveStore {
    constructor() {
        super(DEFAULT_SETTINGS);
        this.loaded = false;
    }
    async load() {
        if (this.loaded)
            return;
        const settings = await SettingsRepo.get();
        this.setState(settings);
        this.applyTheme(settings.theme);
        this.loaded = true;
    }
    async update(partial) {
        const newSettings = { ...this.state, ...partial };
        this.setState(newSettings);
        await SettingsRepo.save(newSettings);
        if (partial.theme)
            this.applyTheme(partial.theme);
    }
    applyTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) {
            metaTheme.setAttribute('content', theme === 'dark' ? '#0a0a0f' : '#f8f8ff');
        }
    }
}
class UIStore extends ReactiveStore {
    constructor() {
        super({
            activePage: 'timer',
            sidebarOpen: false,
            modalOpen: null,
            toasts: [],
            isLoading: false,
            searchQuery: '',
        });
        this.toastTimers = new Map();
    }
    navigate(page) {
        this.setState({ activePage: page, sidebarOpen: false });
        // Persist para restauração
        localStorage.setItem('scm:activePage', page);
    }
    restoreNavigation() {
        const saved = localStorage.getItem('scm:activePage');
        if (saved)
            this.setState({ activePage: saved });
    }
    toggleSidebar() {
        this.setState({ sidebarOpen: !this.state.sidebarOpen });
    }
    closeSidebar() {
        this.setState({ sidebarOpen: false });
    }
    openModal(id) {
        this.setState({ modalOpen: id });
    }
    closeModal() {
        this.setState({ modalOpen: null });
    }
    setLoading(v) {
        this.setState({ isLoading: v });
    }
    setSearch(query) {
        this.setState({ searchQuery: query });
    }
    toast(type, message, duration = 3500) {
        const id = Math.random().toString(36).slice(2);
        const toast = { id, type, message, duration };
        this.setState({ toasts: [...this.state.toasts, toast] });
        const timer = setTimeout(() => this.dismissToast(id), duration);
        this.toastTimers.set(id, timer);
    }
    dismissToast(id) {
        clearTimeout(this.toastTimers.get(id));
        this.toastTimers.delete(id);
        this.setState({ toasts: this.state.toasts.filter(t => t.id !== id) });
    }
}
// ---- Exportações singleton ----
export const settingsStore = new SettingsStore();
export const uiStore = new UIStore();
