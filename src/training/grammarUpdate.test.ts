import { describe, expect, it } from "vitest";
import {
  applyGrammarSession,
  applyGrammarToProgress,
  xpForGrammarSession,
  type GrammarSessionSummary,
} from "./grammarUpdate";
import { createDefaultGrammarProgress } from "../storage/grammarProgress";
import { createDefaultProgress } from "../storage/progress";
import { xpForSession } from "./xp";

function summary(overrides: Partial<GrammarSessionSummary> = {}): GrammarSessionSummary {
  return {
    setId: "n5-1",
    setTitle: "ます形（丁寧体）",
    total: 10,
    correct: 8,
    startedAt: 1_700_000_000_000,
    endedAt: 1_700_000_600_000,
    durationMs: 600_000,
    records: [
      {
        questionId: "n5-1-q01",
        kind: "context_choice",
        prompt: "毎朝七時に（　）。",
        userAnswer: "起きます",
        answer: "起きます",
        explanation: "ます形…",
        correct: true,
      },
      {
        questionId: "n5-1-q03",
        kind: "conjugation_fill",
        prompt: "毎日日本語を（　）。",
        userAnswer: "書く",
        answer: "書きます",
        explanation: "五段动词…",
        correct: false,
      },
    ],
    ...overrides,
  };
}

describe("xpForGrammarSession", () => {
  it("与变形训练的 XP 标准一致", () => {
    const result = { total: 10, correct: 7 };
    expect(xpForGrammarSession(result)).toBe(xpForSession(result));
    expect(xpForGrammarSession({ total: 10, correct: 10 })).toBe(140);
  });
});

describe("applyGrammarSession", () => {
  it("累加独立统计并写入带解析的记录", () => {
    const state = applyGrammarSession(createDefaultGrammarProgress(), summary());
    expect(state.totalQuestions).toBe(10);
    expect(state.correctAnswers).toBe(8);
    expect(state.totalSessions).toBe(1);
    expect(state.totalElapsedMs).toBe(600_000);
    expect(state.recentResults).toHaveLength(1);
    const record = state.recentResults[0];
    expect(record.kind).toBe("grammar");
    expect(record.setId).toBe("n5-1");
    expect(record.accuracy).toBeCloseTo(0.8);
    expect(record.details?.[1].explanation).toBe("五段动词…");
    expect(record.details?.[1].correct).toBe(false);
  });

  it("保留最近记录条数上限", () => {
    let state = createDefaultGrammarProgress();
    for (let i = 0; i < 15; i += 1) {
      state = applyGrammarSession(state, summary({ endedAt: 1_700_000_000_000 + i * 1000 }));
    }
    expect(state.recentResults).toHaveLength(12);
  });
});

describe("applyGrammarToProgress", () => {
  it("只增加 XP 与连胜，不改动变形训练统计", () => {
    const progress = createDefaultProgress();
    progress.totalQuestions = 5;
    progress.correctAnswers = 4;
    const next = applyGrammarToProgress(progress, summary());
    expect(next.xp).toBe(progress.xp + xpForGrammarSession({ total: 10, correct: 8 }));
    expect(next.totalQuestions).toBe(5);
    expect(next.correctAnswers).toBe(4);
    expect(next.streak.current).toBeGreaterThanOrEqual(1);
  });
});
