// ============================================================
// UTILITÁRIOS GLOBAIS
// ============================================================
/** Gera UUID v4 sem dependências externas */
export function uuid() {
    return crypto.randomUUID
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
            const r = Math.random() * 16 | 0;
            return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
        });
}
/** Formata segundos → "MM:SS" */
export function formatTime(totalSeconds) {
    const sign = totalSeconds < 0 ? '-' : '';
    const abs = Math.abs(Math.floor(totalSeconds));
    const m = Math.floor(abs / 60);
    const s = abs % 60;
    return `${sign}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
/** Formata minutos → "Xh Ymin" */
export function formatMinutes(totalMinutes) {
    if (totalMinutes < 0)
        return '0min';
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (h === 0)
        return `${m}min`;
    if (m === 0)
        return `${h}h`;
    return `${h}h ${m}min`;
}
/** Formata minutos → "Xh Ymin" resumido */
export function formatMinutesShort(totalMinutes) {
    if (totalMinutes < 60)
        return `${Math.round(totalMinutes)}min`;
    const h = (totalMinutes / 60).toFixed(1);
    return `${h}h`;
}
/** Data ISO YYYY-MM-DD */
export function toDateStr(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Início do dia em ms */
export function startOfDay(ts) {
    const d = ts ? new Date(ts) : new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
/** Início da semana (segunda-feira) */
export function startOfWeek(ts) {
    const d = ts ? new Date(ts) : new Date();
    const day = d.getDay(); // 0 = dom
    const diff = (day === 0 ? -6 : 1 - day);
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
    return monday.getTime();
}
/** Nomes dos meses em PT-BR */
export const MONTHS_PT = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];
export const WEEKDAYS_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAYS_PT = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
/** Formato de data legível */
export function formatDate(ts) {
    const d = new Date(ts);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
/** Formato datetime */
export function formatDateTime(ts) {
    const d = new Date(ts);
    return `${formatDate(ts)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
/** Clamp numérico */
export function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}
/** Porcentagem segura */
export function pct(current, total) {
    if (total <= 0)
        return 0;
    return clamp(Math.round((current / total) * 100), 0, 100);
}
/** Cor hex → rgb components para opacity */
export function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
    } : null;
}
/** Retorna variante com opacidade de uma cor hex */
export function hexWithAlpha(hex, alpha) {
    const rgb = hexToRgb(hex);
    if (!rgb)
        return hex;
    return `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
}
/** Deep clone simples (JSON-safe) */
export function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
}
/** Embaralha array (Fisher-Yates) */
export function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}
/** Debounce */
export function debounce(fn, ms) {
    let timer;
    return ((...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), ms);
    });
}
/** Valida URL */
export function isValidUrl(url) {
    try {
        new URL(url);
        return true;
    }
    catch {
        return false;
    }
}
/** Tamanho de arquivo legível */
export function formatFileSize(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
/** Arquivo para base64 */
export function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}
/** Paleta de cores padrão para matérias */
export const SUBJECT_COLORS = [
    '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e',
    '#f97316', '#eab308', '#22c55e', '#14b8a6',
    '#06b6d4', '#3b82f6', '#a855f7', '#d946ef',
];
/** Emojis sugeridos para matérias */
export const SUBJECT_ICONS = [
    '📚', '📖', '📝', '✏️', '🔢', '🔭', '🧪', '🌍', '🎨', '💻', '⚖️', '📐',
    '🧬', '🏛️', '📊', '🎵', '🗣️', '🧮', '🌱', '🏃', '🧠', '📜', '🔬', '💡',
];
