import { describe, expect, it } from "vitest";
import { createDefaultProgress, type UserProgress } from "../storage/progress";
import type { DeviceStats } from "../storage/deviceStats";
import { applySnapshotToProgress, buildSnapshot, recentResultId, settingsFromProgress } from "./snapshot";

function progress(overrides: Partial<UserProgress> = {}): UserProgress {
  return { ...createDefaultProgress(), ...overrides };
}

function deviceFromProgress(p: UserProgress): DeviceStats {
  return {
    totalQuestions: p.totalQuestions,
    correctAnswers: p.correctAnswers,
    totalSessions: p.totalSessions,
    totalElapsedMs: p.totalElapsedMs,
    xp: p.xp,
    xpDaily: {},
    forms: p.forms,
    verbs: p.verbs,
  };
}

const emptyDevice: DeviceStats = {
  totalQuestions: 0,
  correctAnswers: 0,
  totalSessions: 0,
  totalElapsedMs: 0,
  xp: 0,
  xpDaily: {},
  forms: {},
  verbs: {},
};

describe("buildSnapshot", () => {
  it("统计与分形态计数取自设备贡献值，设置取自本地进度", () => {
    const local = progress({ profile: { nickname: "小明" }, theme: "dark", soundVolume: 0.2 });
    const device: DeviceStats = {
      totalQuestions: 10,
      correctAnswers: 8,
      totalSessions: 2,
      totalElapsedMs: 30_000,
      xp: 155,
      xpDaily: { "2026-11-02": 155 },
      forms: { "te-form": { attempts: 10, correct: 8 } },
      verbs: { "v-1": { attempts: 4, correct: 3 } },
    };
    const snapshot = buildSnapshot(local, device, ["2026-11-01"], 123, 456);
    expect(snapshot.settings.data.theme).toBe("dark");
    expect(snapshot.settings.updatedAt).toBe(123);
    expect(snapshot.stats.totalQuestions).toBe(10);
    expect(snapshot.stats.totalSessions).toBe(2);
    expect(snapshot.stats.xp).toBe(155);
    expect(snapshot.forms["te-form"]).toEqual({ attempts: 10, correct: 8 });
    expect(snapshot.verbs["v-1"]).toEqual({ attempts: 4, correct: 3 });
    expect(snapshot.xpDaily).toEqual({ "2026-11-02": 155 });
  });

  it("不包含 TTS 等敏感字段", () => {
    const snapshot = buildSnapshot(progress(), emptyDevice, [], 0, 0);
    expect(JSON.stringify(snapshot)).not.toMatch(/apiKey|tts|token|password/i);
  });

  it("错题本条目与删除墓碑随快照上传", () => {
    const snapshot = buildSnapshot(progress(), emptyDevice, [], 0, 0, {
      entries: [
        {
          id: "taberu|te|forward",
          verbId: "taberu",
          form: "te",
          direction: "forward",
          kind: "input",
          wrongCount: 2,
          lastWrongAt: 1000,
        },
      ],
      deleted: { "taberu|nai|forward": 2000 },
    });
    expect(snapshot.wrongBook).toHaveLength(1);
    expect(snapshot.wrongBook[0].verbId).toBe("taberu");
    expect(snapshot.wrongBookDeleted["taberu|nai|forward"]).toBe(2000);
  });

  it("签到去重并排序，最近成绩带稳定 ID", () => {
    const snapshot = buildSnapshot(
      progress({
        recentResults: [
          { date: "2026-11-02 10:00", totalQuestions: 5, correctAnswers: 4, accuracy: 0.8, elapsedMs: 1000 },
        ],
      }),
      emptyDevice,
      ["2026-11-02", "2026-11-01", "2026-11-02"],
      0,
      0,
    );
    expect(snapshot.checkins).toEqual(["2026-11-01", "2026-11-02"]);
    expect(snapshot.recentResults[0].id).toBe(
      recentResultId({
        date: "2026-11-02 10:00",
        totalQuestions: 5,
        correctAnswers: 4,
        accuracy: 0.8,
        elapsedMs: 1000,
      }),
    );
  });
  it("最近成绩的逐题明细随快照往返保留", () => {
    const details = [
      { verbId: "taberu", form: "te", direction: "forward" as const, correct: true, userAnswer: "たべて" },
      { verbId: "iku", form: "te", direction: "reverse" as const, correct: false },
    ];
    const local = progress({
      recentResults: [
        {
          date: "2026-11-02 10:00",
          totalQuestions: 2,
          correctAnswers: 1,
          accuracy: 0.5,
          elapsedMs: 1000,
          details,
        },
      ],
    });
    const snapshot = buildSnapshot(local, emptyDevice, [], 0, 0);
    expect(snapshot.recentResults[0].details).toEqual(details);

    const applied = applySnapshotToProgress(snapshot, createDefaultProgress());
    expect(applied.recentResults[0].details).toEqual(details);
  });
});

describe("recentResultId", () => {
  it("同一局在不同设备生成相同 ID", () => {
    const a = { date: "2026-11-02 10:00", totalQuestions: 5, correctAnswers: 4, accuracy: 0.8, elapsedMs: 1000 };
    expect(recentResultId(a)).toBe(recentResultId({ ...a }));
  });
});

describe("applySnapshotToProgress", () => {
  it("应用云端聚合结果到展示进度（幂等往返）", () => {
    const original = progress({
      totalQuestions: 12,
      correctAnswers: 10,
      totalSessions: 2,
      totalElapsedMs: 45_000,
      xp: 250,
      streak: { current: 3, longest: 5, lastStudyDate: "2026-11-20" },
      forms: { "te-form": { attempts: 6, correct: 5 } },
      verbs: { "v-1": { attempts: 3, correct: 3 } },
      recentResults: [
        { date: "2026-11-20 10:00", totalQuestions: 6, correctAnswers: 5, accuracy: 0.83, elapsedMs: 20_000 },
      ],
      practiceMode: "free",
      theme: "dark",
      soundVolume: 0.3,
    });
    const snapshot = buildSnapshot(original, deviceFromProgress(original), ["2026-11-20"], 1, 1);
    expect(snapshot.stats.xp).toBe(250);
    expect(applySnapshotToProgress(snapshot, original)).toEqual(original);
  });

  it("云端聚合值覆盖本机展示值，且忽略快照中的未知/敏感字段", () => {
    const current = progress();
    const snapshot = buildSnapshot(current, emptyDevice, [], 0, 0);
    snapshot.stats.totalQuestions = 99;
    const raw = JSON.parse(JSON.stringify(snapshot)) as Record<string, unknown>;
    (raw.settings as { data: Record<string, unknown> }).data.apiKey = "sk-secret";
    const applied = applySnapshotToProgress(raw as never, current);
    expect(applied.totalQuestions).toBe(99);
    expect(JSON.stringify(applied)).not.toContain("sk-secret");
  });
});

describe("settingsFromProgress", () => {
  it("只导出设置类字段", () => {
    expect(Object.keys(settingsFromProgress(progress())).sort()).toEqual(
      ["preferences", "profile", "soundVolume", "theme"].sort(),
    );
  });
});
