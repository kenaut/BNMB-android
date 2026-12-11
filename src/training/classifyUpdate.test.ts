import { describe, expect, it } from "vitest";
import { createDefaultProgress } from "../storage/progress";
import { createDefaultClassifyProgress } from "../storage/classifyProgress";
import { xpForSession } from "./xp";
import {
  XP_CLASSIFY_RATE,
  applyClassifySession,
  applyClassifyToProgress,
  xpForClassifySession,
  type ClassifySessionSummary,
} from "./classifyUpdate";

const summary: ClassifySessionSummary = {
  total: 10,
  correct: 8,
  accuracy: 0.8,
  startedAt: Date.UTC(2026, 0, 2, 3, 0, 0),
  endedAt: Date.UTC(2026, 0, 2, 3, 5, 0),
  durationMs: 300_000,
  records: [
    { verbId: "kaku", correct: true, userAnswer: "五段" },
    { verbId: "taberu", correct: false, userAnswer: "五段" },
  ],
};

describe("xpForClassifySession", () => {
  it("恒为同局变形训练 XP 的 50%（向下取整）", () => {
    const expected = Math.floor(xpForSession(summary) * XP_CLASSIFY_RATE);
    expect(xpForClassifySession(summary)).toBe(expected);
    expect(xpForClassifySession(summary)).toBeLessThan(xpForSession(summary));
  });

  it("零题不发 XP", () => {
    expect(xpForClassifySession({ total: 0, correct: 0 })).toBe(0);
  });
});

describe("applyClassifySession", () => {
  it("累加独立统计并写入带 classification 标记的记录", () => {
    const next = applyClassifySession(createDefaultClassifyProgress(), summary);
    expect(next.totalSessions).toBe(1);
    expect(next.totalQuestions).toBe(10);
    expect(next.correctAnswers).toBe(8);
    expect(next.totalElapsedMs).toBe(300_000);
    expect(next.recentResults).toHaveLength(1);
    const recent = next.recentResults[0];
    expect(recent.kind).toBe("classification");
    expect(recent.correctAnswers).toBe(8);
    expect(recent.totalQuestions).toBe(10);
    expect(recent.details).toHaveLength(2);
    expect(recent.details?.[0].verbId).toBe("kaku");
    expect(recent.details?.[0].userAnswer).toBe("五段");
    expect(recent.details?.[1].correct).toBe(false);
  });

  it("记录按新在前累积", () => {
    const first = applyClassifySession(createDefaultClassifyProgress(), summary);
    const second = applyClassifySession(first, { ...summary, correct: 10, accuracy: 1 });
    expect(second.totalSessions).toBe(2);
    expect(second.recentResults).toHaveLength(2);
    expect(second.recentResults[0].correctAnswers).toBe(10);
  });
});

describe("applyClassifyToProgress", () => {
  it("只增加 XP 与连胜，不改变变形训练的题数/正确数", () => {
    const progress = createDefaultProgress();
    const next = applyClassifyToProgress(progress, summary);
    expect(next.xp).toBe(progress.xp + xpForClassifySession(summary));
    expect(next.totalQuestions).toBe(progress.totalQuestions);
    expect(next.correctAnswers).toBe(progress.correctAnswers);
    expect(next.totalSessions).toBe(progress.totalSessions);
    expect(next.forms).toEqual(progress.forms);
    expect(next.verbs).toEqual(progress.verbs);
    // 分类训练计入火花连胜：最后学习日期已更新
    expect(next.streak.lastStudyDate).not.toBeNull();
  });
});
