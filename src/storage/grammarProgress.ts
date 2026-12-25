/**
 * 语法活用（活用）的独立统计与记录。
 * 与变形训练、形辩训练分开存放，互不影响。
 */
import {
  getSafeStorage,
  PROGRESS_CHANGED_EVENT,
  type StorageLike,
} from "./persistence";

export const GRAMMAR_PROGRESS_KEY = "bnmb-grammar-progress";
/** 最多保留的最近记录条数 */
export const MAX_GRAMMAR_RECENT_RESULTS = 12;

/** 单题作答明细（记录里展示题目与解析） */
export interface GrammarResultQuestion {
  questionId: string;
  kind: string;
  prompt: string;
  userAnswer: string;
  answer: string;
  explanation: string;
  correct: boolean;
}

/** 一局语法活用的记录 */
export interface GrammarRecentResult {
  kind: "grammar";
  setId: string;
  setTitle: string;
  /** 本地日期时间字符串 */
  date: string;
  totalQuestions: number;
  correctAnswers: number;
  accuracy: number;
  elapsedMs: number;
  details?: GrammarResultQuestion[];
}

export interface GrammarProgress {
  totalQuestions: number;
  correctAnswers: number;
  totalSessions: number;
  totalElapsedMs: number;
  recentResults: GrammarRecentResult[];
}

export function createDefaultGrammarProgress(): GrammarProgress {
  return {
    totalQuestions: 0,
    correctAnswers: 0,
    totalSessions: 0,
    totalElapsedMs: 0,
    recentResults: [],
  };
}

function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function sanitizeDetail(raw: unknown): GrammarResultQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Partial<GrammarResultQuestion>;
  if (typeof item.questionId !== "string") return null;
  return {
    questionId: item.questionId,
    kind: typeof item.kind === "string" ? item.kind : "",
    prompt: typeof item.prompt === "string" ? item.prompt : "",
    userAnswer: typeof item.userAnswer === "string" ? item.userAnswer : "",
    answer: typeof item.answer === "string" ? item.answer : "",
    explanation: typeof item.explanation === "string" ? item.explanation : "",
    correct: item.correct === true,
  };
}

function sanitizeRecord(raw: unknown): GrammarRecentResult | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Partial<GrammarRecentResult>;
  if (typeof item.setId !== "string" || typeof item.date !== "string") return null;
  const details = Array.isArray(item.details)
    ? item.details.map(sanitizeDetail).filter((d): d is GrammarResultQuestion => d !== null)
    : [];
  return {
    kind: "grammar",
    setId: item.setId,
    setTitle: typeof item.setTitle === "string" ? item.setTitle : item.setId,
    date: item.date,
    totalQuestions: num(item.totalQuestions),
    correctAnswers: num(item.correctAnswers),
    accuracy: num(item.accuracy),
    elapsedMs: num(item.elapsedMs),
    ...(details.length > 0 ? { details } : {}),
  };
}

export function sanitizeGrammarProgress(raw: unknown): GrammarProgress {
  const empty = createDefaultGrammarProgress();
  if (!raw || typeof raw !== "object") return empty;
  const item = raw as Partial<GrammarProgress>;
  const records = Array.isArray(item.recentResults)
    ? item.recentResults
        .map(sanitizeRecord)
        .filter((r): r is GrammarRecentResult => r !== null)
        .slice(0, MAX_GRAMMAR_RECENT_RESULTS)
    : [];
  return {
    totalQuestions: Math.max(0, Math.floor(num(item.totalQuestions))),
    correctAnswers: Math.max(0, Math.floor(num(item.correctAnswers))),
    totalSessions: Math.max(0, Math.floor(num(item.totalSessions))),
    totalElapsedMs: Math.max(0, Math.floor(num(item.totalElapsedMs))),
    recentResults: records,
  };
}

export function loadGrammarProgress(
  storage: StorageLike | null = getSafeStorage(),
): GrammarProgress {
  try {
    const raw = storage?.getItem(GRAMMAR_PROGRESS_KEY) ?? null;
    return raw ? sanitizeGrammarProgress(JSON.parse(raw)) : createDefaultGrammarProgress();
  } catch {
    return createDefaultGrammarProgress();
  }
}

export function saveGrammarProgress(
  progress: GrammarProgress,
  storage: StorageLike | null = getSafeStorage(),
  options: { silent?: boolean } = {},
): void {
  try {
    storage?.setItem(GRAMMAR_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* 存储不可用时忽略 */
    return;
  }
  if (options.silent !== true && typeof window !== "undefined") {
    window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
  }
}

export function clearGrammarProgress(
  storage: StorageLike | null = getSafeStorage(),
): void {
  try {
    storage?.removeItem(GRAMMAR_PROGRESS_KEY);
  } catch {
    /* 忽略 */
  }
}
