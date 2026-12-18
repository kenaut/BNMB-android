/**
 * 语法活用结算：纯函数，便于测试。
 *
 * - 统计与记录写入独立的 GrammarProgress（与变形 / 形辩分开）；
 * - 主进度只累加 XP（与变形训练同标准）与火花连胜，
 *   不改动变形训练的题数、正确率、分形态 / 分动词统计。
 */
import type { UserProgress } from "../storage/progress";
import {
  MAX_GRAMMAR_RECENT_RESULTS,
  type GrammarProgress,
  type GrammarResultQuestion,
} from "../storage/grammarProgress";
import { toLocalDate, toLocalDateTime, updateStreak } from "./streak";
import { xpForSession } from "./xp";

export interface GrammarAnswerRecord {
  questionId: string;
  kind: string;
  prompt: string;
  userAnswer: string;
  answer: string;
  explanation: string;
  correct: boolean;
}

/** 一次语法活用回合的结果 */
export interface GrammarSessionSummary {
  setId: string;
  setTitle: string;
  total: number;
  correct: number;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  records: GrammarAnswerRecord[];
}

/** 语法活用单局 XP：与变形训练一致（完成 + 每题 + 全对奖励） */
export function xpForGrammarSession(
  result: Pick<GrammarSessionSummary, "total" | "correct">,
): number {
  return xpForSession(result);
}

/** 把一局汇总进独立的 GrammarProgress（返回新对象） */
export function applyGrammarSession(
  state: GrammarProgress,
  summary: GrammarSessionSummary,
): GrammarProgress {
  const details: GrammarResultQuestion[] = summary.records.map((r) => ({
    questionId: r.questionId,
    kind: r.kind,
    prompt: r.prompt,
    userAnswer: r.userAnswer,
    answer: r.answer,
    explanation: r.explanation,
    correct: r.correct,
  }));
  const accuracy = summary.total === 0 ? 0 : summary.correct / summary.total;
  const entry = {
    kind: "grammar" as const,
    setId: summary.setId,
    setTitle: summary.setTitle,
    date: toLocalDateTime(summary.endedAt),
    totalQuestions: summary.total,
    correctAnswers: summary.correct,
    accuracy,
    elapsedMs: summary.durationMs,
    ...(details.length > 0 ? { details } : {}),
  };

  return {
    ...state,
    totalQuestions: state.totalQuestions + summary.total,
    correctAnswers: state.correctAnswers + summary.correct,
    totalSessions: state.totalSessions + 1,
    totalElapsedMs: state.totalElapsedMs + summary.durationMs,
    recentResults: [entry, ...state.recentResults].slice(0, MAX_GRAMMAR_RECENT_RESULTS),
  };
}

/** 只把 XP 与连胜写入主进度（不动变形训练的任何统计） */
export function applyGrammarToProgress(
  progress: UserProgress,
  summary: GrammarSessionSummary,
): UserProgress {
  return {
    ...progress,
    xp: progress.xp + xpForGrammarSession(summary),
    streak: updateStreak(progress.streak, toLocalDate(summary.endedAt)),
  };
}
