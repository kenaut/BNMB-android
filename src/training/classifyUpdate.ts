/**
 * 形辩（分类训练）结算：纯函数，便于测试。
 *
 * - 统计与记录写入独立的 ClassifyProgress（与变形训练分开）；
 * - 只在主进度上累加 XP（恒为同局变形训练的 50%）与火花连胜，
 *   不触碰变形训练的题数、正确率、分形态 / 分动词统计。
 */
import type { UserProgress } from "../storage/progress";
import {
  MAX_CLASSIFY_RECENT_RESULTS,
  type ClassifyProgress,
} from "../storage/classifyProgress";
import { toLocalDate, toLocalDateTime, updateStreak } from "./streak";
import { xpForSession } from "./xp";

/** 分类训练 XP 相对变形训练的比率 */
export const XP_CLASSIFY_RATE = 0.5;

export interface ClassifyAnswerRecord {
  verbId: string;
  correct: boolean;
  /** 用户选择的类型标签 */
  userAnswer?: string;
}

/** 一次分类训练回合的结果 */
export interface ClassifySessionSummary {
  total: number;
  correct: number;
  accuracy: number;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  records: ClassifyAnswerRecord[];
}

/** 分类训练单局 XP：同局变形训练 XP 的 50%（向下取整） */
export function xpForClassifySession(
  result: Pick<ClassifySessionSummary, "total" | "correct">,
): number {
  return Math.floor(xpForSession(result) * XP_CLASSIFY_RATE);
}

/** 把一次分类训练回合汇总进 ClassifyProgress（返回新对象） */
export function applyClassifySession(
  state: ClassifyProgress,
  summary: ClassifySessionSummary,
): ClassifyProgress {
  const details = summary.records.map((r) => ({
    verbId: r.verbId,
    correct: r.correct,
    ...(r.userAnswer ? { userAnswer: r.userAnswer } : {}),
  }));
  const entry = {
    kind: "classification" as const,
    date: toLocalDateTime(summary.endedAt),
    totalQuestions: summary.total,
    correctAnswers: summary.correct,
    accuracy: summary.accuracy,
    elapsedMs: summary.durationMs,
    ...(details.length > 0 ? { details } : {}),
  };

  return {
    ...state,
    totalQuestions: state.totalQuestions + summary.total,
    correctAnswers: state.correctAnswers + summary.correct,
    totalSessions: state.totalSessions + 1,
    totalElapsedMs: state.totalElapsedMs + summary.durationMs,
    recentResults: [entry, ...state.recentResults].slice(0, MAX_CLASSIFY_RECENT_RESULTS),
  };
}

/** 只把 XP 与连胜写入主进度（不动变形训练的任何统计） */
export function applyClassifyToProgress(
  progress: UserProgress,
  summary: ClassifySessionSummary,
): UserProgress {
  return {
    ...progress,
    xp: progress.xp + xpForClassifySession(summary),
    streak: updateStreak(progress.streak, toLocalDate(summary.endedAt)),
  };
}
