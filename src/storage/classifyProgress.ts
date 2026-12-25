/**
 * 形辩（分类训练）成绩存储：与变形训练完全分开的独立 localStorage key。
 *
 * - 统计（题数 / 正确率 / 局数 / 用时）与最近记录只统计分类训练；
 * - 记录带 kind: "classification"，便于与变形训练记录区分；
 * - 数据独立进入云同步快照，与「变形训练」的统计分开合并。
 */
import {
  getSafeStorage,
  PROGRESS_CHANGED_EVENT,
  type StorageLike,
} from "./persistence";

export const CLASSIFY_PROGRESS_KEY = "bnmb-classify-progress";
export const CLASSIFY_PROGRESS_VERSION = 1;
const MAX_RECENT_RESULTS = 50;

/** 分类训练单题明细 */
export interface ClassifyResultQuestion {
  verbId: string;
  correct: boolean;
  /** 用户选择的类型标签（如「五段」），旧记录可能没有 */
  userAnswer?: string;
}

/** 分类训练的一次成绩记录 */
export interface ClassifyRecentResult {
  /** 固定为 classification，明确区分「变形训练」记录 */
  kind: "classification";
  /** 本地时间 "YYYY-MM-DD HH:mm" */
  date: string;
  totalQuestions: number;
  correctAnswers: number;
  /** 0~1 */
  accuracy: number;
  elapsedMs: number;
  /** 逐题明细（旧记录可能没有） */
  details?: ClassifyResultQuestion[];
}

/** 分类训练的本地累计数据 */
export interface ClassifyProgress {
  version: number;
  totalQuestions: number;
  correctAnswers: number;
  totalSessions: number;
  totalElapsedMs: number;
  /** 最近分类训练成绩，新的在前 */
  recentResults: ClassifyRecentResult[];
}

export function createDefaultClassifyProgress(): ClassifyProgress {
  return {
    version: CLASSIFY_PROGRESS_VERSION,
    totalQuestions: 0,
    correctAnswers: 0,
    totalSessions: 0,
    totalElapsedMs: 0,
    recentResults: [],
  };
}

function num(x: unknown): number {
  return typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : 0;
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function sanitizeDetails(x: unknown): ClassifyResultQuestion[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const out: ClassifyResultQuestion[] = [];
  for (const item of x) {
    if (out.length >= 50) break;
    if (!isRecord(item)) continue;
    const { verbId, correct, userAnswer } = item;
    if (typeof verbId !== "string" || verbId === "" || verbId.length > 100) continue;
    if (typeof correct !== "boolean") continue;
    out.push({
      verbId,
      correct,
      ...(typeof userAnswer === "string" && userAnswer !== "" && userAnswer.length <= 40
        ? { userAnswer }
        : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

function sanitizeRecentResult(x: unknown): ClassifyRecentResult | null {
  if (!isRecord(x)) return null;
  if (
    typeof x.date !== "string" ||
    typeof x.totalQuestions !== "number" ||
    typeof x.correctAnswers !== "number" ||
    typeof x.accuracy !== "number" ||
    typeof x.elapsedMs !== "number"
  ) {
    return null;
  }
  const details = sanitizeDetails(x.details);
  return {
    kind: "classification",
    date: x.date,
    totalQuestions: x.totalQuestions,
    correctAnswers: x.correctAnswers,
    accuracy: x.accuracy,
    elapsedMs: x.elapsedMs,
    ...(details ? { details } : {}),
  };
}

/** 校验并修复外部数据；结构不合法时返回默认值 */
export function sanitizeClassifyProgress(raw: unknown): ClassifyProgress {
  if (!isRecord(raw)) return createDefaultClassifyProgress();
  const recentResults = Array.isArray(raw.recentResults)
    ? raw.recentResults
        .map(sanitizeRecentResult)
        .filter((r): r is ClassifyRecentResult => r !== null)
        .slice(0, MAX_RECENT_RESULTS)
    : [];
  return {
    version: CLASSIFY_PROGRESS_VERSION,
    totalQuestions: num(raw.totalQuestions),
    correctAnswers: num(raw.correctAnswers),
    totalSessions: num(raw.totalSessions),
    totalElapsedMs: num(raw.totalElapsedMs),
    recentResults,
  };
}

export function loadClassifyProgress(
  storage: StorageLike | null = getSafeStorage(),
): ClassifyProgress {
  if (!storage) return createDefaultClassifyProgress();
  try {
    const raw = storage.getItem(CLASSIFY_PROGRESS_KEY);
    if (!raw) return createDefaultClassifyProgress();
    return sanitizeClassifyProgress(JSON.parse(raw));
  } catch {
    return createDefaultClassifyProgress();
  }
}

export function saveClassifyProgress(
  state: ClassifyProgress,
  storage: StorageLike | null = getSafeStorage(),
  options: { silent?: boolean } = {},
): void {
  if (!storage) return;
  try {
    storage.setItem(CLASSIFY_PROGRESS_KEY, JSON.stringify(state));
  } catch {
    /* 忽略：存储不可用时不影响练习 */
    return;
  }
  if (options.silent !== true && typeof window !== "undefined") {
    window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
  }
}

export function clearClassifyProgress(storage: StorageLike | null = getSafeStorage()): void {
  try {
    storage?.removeItem(CLASSIFY_PROGRESS_KEY);
  } catch {
    /* 忽略 */
  }
}

/** 最近成绩上限（供界面裁剪旧记录时复用） */
export { MAX_RECENT_RESULTS as MAX_CLASSIFY_RECENT_RESULTS };
