// ============================================================
// TIPOS CENTRAIS DO DOMÍNIO — Study Cycle Manager
// ============================================================

export type Priority = 'high' | 'medium' | 'low';
export type TimerMode = 'idle' | 'running' | 'paused' | 'finished';
export type CycleStatus = 'active' | 'paused' | 'completed';
export type GoalType = 'hours' | 'questions' | 'subject' | 'checklist';
export type GoalPeriod = 'daily' | 'weekly' | 'monthly' | 'cycle';

// ------ Matéria ------
export interface Subject {
  id: string;
  cycleId: string;
  name: string;
  color: string;        // hex
  icon?: string;        // emoji
  plannedMinutes: number;
  studiedMinutes: number;
  lessonLinks: Link[];
  questionLinks: Link[];
  pdfs: PDFResource[];
  order: number;        // posição dentro do ciclo
  createdAt: number;
  updatedAt: number;
}

export interface Link {
  id: string;
  label: string;
  url: string;
}

export interface PDFResource {
  id: string;
  name: string;
  // 'upload' = base64 stored; 'link' = external url
  type: 'upload' | 'link';
  data: string;  // base64 ou url
  size?: number; // bytes, apenas para upload
  createdAt: number;
}

// ------ Sessão do Ciclo (sequência definida pelo usuário) ------
export interface CycleSession {
  id: string;
  cycleId: string;
  subjectId: string;
  plannedMinutes: number;  // tempo previsto para essa sessão
  order: number;           // posição na sequência
}

// ------ Ciclo de Estudo ------
export interface Cycle {
  id: string;
  name: string;
  category: string;
  description?: string;
  totalPlannedMinutes: number;  // soma de todas as sessões
  status: CycleStatus;
  currentSessionIndex: number;  // índice da sessão em andamento
  generation: number;           // qual "volta" do ciclo (1ª, 2ª, 3ª...)
  parentCycleId?: string;       // ciclo original do qual foi clonado
  completedAt?: number;
  createdAt: number;
  updatedAt: number;
}

// ------ Registro de sessão de estudo realizada ------
export interface StudyRecord {
  id: string;
  cycleId: string;
  subjectId: string;
  cycleSessionId: string;
  sessionIndex: number;
  plannedMinutes: number;
  studiedMinutes: number;      // tempo real estudado
  extraMinutes: number;        // tempo além do previsto
  isManual: boolean;           // registro manual (não cronômetro)
  startedAt: number;
  endedAt: number;
  notes?: string;
}

// ------ Estado persistido do cronômetro ------
export interface TimerState {
  cycleId: string | null;
  sessionIndex: number;
  subjectId: string | null;
  cycleSessionId: string | null;
  plannedMinutes: number;
  elapsedSeconds: number;       // segundos já estudados nesta sessão
  mode: TimerMode;
  startedAt: number | null;     // timestamp de quando foi iniciado/retomado
  lastPausedAt: number | null;  // timestamp da última pausa
}

// ------ Meta ------
export interface Goal {
  id: string;
  type: GoalType;
  period: GoalPeriod;
  label: string;
  targetValue: number;     // horas, questões, etc.
  currentValue: number;
  unit: string;            // 'horas', 'questões', etc.
  subjectId?: string;      // meta específica por matéria
  cycleId?: string;
  checklist?: ChecklistItem[];
  completedAt?: number;
  dueDate?: number;
  createdAt: number;
  updatedAt: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

// ------ Tarefa ------
export interface Task {
  id: string;
  text: string;
  done: boolean;
  dueDate?: number;
  subjectId?: string;
  priority: Priority;
  createdAt: number;
  updatedAt: number;
}

// ------ Configurações do app ------
export interface AppSettings {
  theme: 'dark' | 'light';
  soundEnabled: boolean;
  soundVolume: number;            // 0-1
  notificationsEnabled: boolean;
  autoAdvance: boolean;           // avançar automaticamente após confirmar pop-up
  showNextSubject: boolean;
  language: 'pt-BR';
  timerTickSound: boolean;
  lastBackupAt?: number;
}

// ------ Evento do calendário ------
export interface CalendarDay {
  date: string;         // YYYY-MM-DD
  totalMinutes: number;
  sessions: number;
  subjects: string[];   // ids das matérias estudadas
}

// ------ Resultado de pesquisa ------
export interface SearchResult {
  type: 'subject' | 'link' | 'pdf' | 'cycle' | 'task';
  id: string;
  title: string;
  subtitle?: string;
  cycleId?: string;
  subjectId?: string;
  url?: string;
}
