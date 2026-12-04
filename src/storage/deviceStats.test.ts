import { describe, expect, it } from "vitest";
import type { StorageLike } from "./persistence";
import { createDefaultProgress } from "./progress";
import {
  DEVICE_STATS_KEY,
  addDeviceStats,
  emptyDeviceStats,
  initDeviceStatsFromProgress,
  loadDeviceStats,
  recordDeviceContribution,
  saveDeviceStats,
} from "./deviceStats";

function fakeStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

const result = {
  total: 4,
  correct: 3,
  accuracy: 0.75,
  durationMs: 12_000,
  averageMs: 3_000,
  startedAt: 1000,
  endedAt: 13_000,
  records: [
    { verbId: "v-1", form: "te-form", correct: true },
    { verbId: "v-1", form: "te-form", correct: true },
    { verbId: "v-2", form: "ta-form", correct: false },
    { verbId: "v-1", form: "ta-form", correct: true },
  ],
};

describe("设备贡献值", () => {
  it("未初始化时返回 null，初始化后可读写", () => {
    const storage = fakeStorage();
    expect(loadDeviceStats(storage)).toBeNull();
    const progress = { ...createDefaultProgress(), totalQuestions: 5, correctAnswers: 4 };
    const stats = initDeviceStatsFromProgress(progress, storage);
    expect(stats.totalQuestions).toBe(5);
    expect(loadDeviceStats(storage)).toEqual(stats);
  });

  it("回合结束累加总量与分形态/分动词计数", () => {
    const storage = fakeStorage();
    saveDeviceStats(emptyDeviceStats(), storage);
    recordDeviceContribution(result, storage);
    recordDeviceContribution({ ...result, correct: 4, records: result.records.map((r) => ({ ...r, correct: true })) }, storage);
    const stats = loadDeviceStats(storage)!;
    expect(stats.totalQuestions).toBe(8);
    expect(stats.correctAnswers).toBe(7);
    expect(stats.totalSessions).toBe(2);
    expect(stats.totalElapsedMs).toBe(24_000);
    expect(stats.xp).toBe(120);
    expect(stats.forms["te-form"]).toEqual({ attempts: 4, correct: 4 });
    expect(stats.forms["ta-form"]).toEqual({ attempts: 4, correct: 3 });
    expect(stats.verbs["v-1"]).toEqual({ attempts: 6, correct: 6 });
    expect(stats.verbs["v-2"]).toEqual({ attempts: 2, correct: 1 });
  });

  it("addDeviceStats 逐项相加（用于账号切换叠加基线）", () => {
    const a = {
      ...emptyDeviceStats(),
      totalQuestions: 10,
      correctAnswers: 8,
      totalSessions: 1,
      totalElapsedMs: 30_000,
      xp: 100,
      forms: { "te-form": { attempts: 10, correct: 8 } },
      verbs: { "v-1": { attempts: 10, correct: 8 } },
    };
    const b = {
      ...emptyDeviceStats(),
      totalQuestions: 5,
      correctAnswers: 4,
      totalSessions: 1,
      totalElapsedMs: 15_000,
      xp: 50,
      forms: { "te-form": { attempts: 3, correct: 2 }, "ta-form": { attempts: 2, correct: 2 } },
      verbs: { "v-2": { attempts: 5, correct: 4 } },
    };
    const sum = addDeviceStats(a, b);
    expect(sum.totalQuestions).toBe(15);
    expect(sum.correctAnswers).toBe(12);
    expect(sum.totalSessions).toBe(2);
    expect(sum.totalElapsedMs).toBe(45_000);
    expect(sum.xp).toBe(150);
    expect(sum.forms["te-form"]).toEqual({ attempts: 13, correct: 10 });
    expect(sum.forms["ta-form"]).toEqual({ attempts: 2, correct: 2 });
    expect(sum.verbs["v-1"]).toEqual({ attempts: 10, correct: 8 });
    expect(sum.verbs["v-2"]).toEqual({ attempts: 5, correct: 4 });
    // 不修改入参
    expect(a.forms["te-form"]).toEqual({ attempts: 10, correct: 8 });
  });

  it("坏数据被规范化，不产生负数或 correct > attempts", () => {
    const storage = fakeStorage();
    storage.setItem(
      DEVICE_STATS_KEY,
      JSON.stringify({
        totalQuestions: -5,
        correctAnswers: 10,
        forms: { a: { attempts: 1, correct: 9 }, b: { attempts: -1, correct: 0 } },
      }),
    );
    const stats = loadDeviceStats(storage)!;
    expect(stats.totalQuestions).toBe(0);
    expect(stats.forms.a).toEqual({ attempts: 1, correct: 1 });
    expect(stats.forms.b).toBeUndefined();
  });
});
