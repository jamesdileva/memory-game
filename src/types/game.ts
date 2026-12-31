export type Mode =
  | "sprint_3"
  | "sprint_4"
  | "sprint_5"
  | "ladder"
  | "highway"
  | "warmup";

export type InputStyle = "prefix" | "full_type" | "tap_grid" | "voice";

export type ErrorType =
  | "none"
  | "dropped"
  | "carryover"
  | "semantic_swap"
  | "order_swap";

export type Drill = "names" | "errands" | "instructions" | "numbers";

export interface WordEntry {
  id: number;
  word: string;
  category: string;
  onset: string;
  rhyme: string;
  length: number;
  prefix3: string;
}

export interface WordBank {
  version: string;
  description: string;
  total_words: number;
  categories: string[];
  words: WordEntry[];
}

export interface SlotResult {
  slotIndex: number;
  target: string;
  recalled: string | null;
  correct: boolean;
  errorType: ErrorType;
}

export interface AppSettings {
  preferredInputStyle: InputStyle;
  studySecondsPerWord: number;
  lookAwaySeconds: number;
  sayAloudPrompt: boolean;
  pairGroupingGuides: boolean;
}

export interface LadderState {
  currentLevel: number;
  streakAtLevel: number;
  secondChanceActive: boolean;
  highestLevel: number;
}

export interface SessionRecord {
  id: number;
  startedAt: string;
  endedAt: string | null;
  mode: Mode;
  inputStyle: InputStyle;
  roundsPlayed: number;
  cleanSweeps: number;
}

export interface RoundRecord {
  id: number;
  sessionId: number;
  playedAt: string;
  mode: Mode;
  wordCount: number;
  isRetry: boolean;
  targetWords: string[];
  userWords: (string | null)[];
  correctCount: number;
  isCleanSweep: boolean;
  recallMs: number | null;
  score: number;
}

export interface NewRound {
  sessionId: number;
  mode: Mode;
  wordCount: number;
  isRetry: boolean;
  targetWords: string[];
  userWords: (string | null)[];
  slotResults: SlotResult[];
  correctCount: number;
  isCleanSweep: boolean;
  recallMs: number | null;
  score: number;
}

export interface SlotAccuracy {
  front: { correct: number; total: number };
  middle: { correct: number; total: number };
  tail: { correct: number; total: number };
}

export interface LifetimeStats {
  totalRounds: number;
  cleanSweeps: number;
  accuracy: number;
  highestLevel: number;
}

export interface ReviewItemRow {
  id: number;
  drill: Drill;
  prompt: string;
  answer: string;
  intervalDays: number;
  dueAt: string;
  lapses: number;
}