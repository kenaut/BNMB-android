import { describe, expect, it } from "vitest";
import { createDefaultProgress, type UserProgress } from "../storage/progress";
import {
  CONFLICT_RESOLUTION_TEXT,
  detectConflict,
  hasMeaningfulCloud,
  hasMeaningfulLocal,
  requiresOverwriteConfirm,
  summarizeCloud,
  summarizeLocal,
} from "./conflict";
import type { SyncSnapshot } from "./types";

function progress(overrides: Partial<UserProgress> = {}): UserProgress {
  return { ...createDefaultProgress(), ...overrides };
}

function cloud(overrides: Partial<SyncSnapshot> = {}): SyncSnapshot {
  return {
    version: 1,
    settings: {
      data: {
        profile: { nickname: "云端用户" },
        preferences: { showFurigana: true, showFormLabel: true, showVerbType: true, showSpecialTag: true, showGrammarTranslation: true },
        theme: "system",
        soundVolume: 0.5,
      },
      updatedAt: 0,
    },
    stats: { totalQuestions: 0, correctAnswers: 0, totalSessions: 0, totalElapsedMs: 0, xp: 0, streak: { current: 0, longest: 0, lastStudyDate: null }, updatedAt: 0 },
    forms: {},
    verbs: {},
    checkins: [],
    recentResults: [],
    wrongBook: [],
    wrongBookDeleted: {},
    ...overrides,
  };
}

const emptyCloud = cloud();

const localWithData = progress({
  totalQuestions: 10,
  correctAnswers: 8,
  totalSessions: 1,
  recentResults: [
    { date: "2026-11-01 10:00", totalQuestions: 10, correctAnswers: 8, accuracy: 0.8, elapsedMs: 1000 },
  ],
});
const localCheckins = ["2026-11-01", "2026-11-02", "2026-11-02"];

const cloudWithData = cloud({
  stats: {
    totalQuestions: 20,
    correctAnswers: 15,
    totalSessions: 3,
    totalElapsedMs: 9000,
    xp: 340,
    streak: { current: 2, longest: 2, lastStudyDate: "2026-11-02" },
    updatedAt: 1,
  },
  checkins: ["2026-11-02", "2026-11-03"],
  recentResults: [
    { id: "2026-11-02 10:00|1000|10|8", date: "2026-11-02 10:00", totalQuestions: 10, correctAnswers: 8, accuracy: 0.8, elapsedMs: 1000 },
  ],
});

describe("数据概况统计", () => {
  it("本地概况统计题数、签到去重与最近成绩条数", () => {
    const summary = summarizeLocal(localWithData, localCheckins);
    expect(summary.totalQuestions).toBe(10);
    expect(summary.correctAnswers).toBe(8);
    expect(summary.checkinDays).toBe(2);
    expect(summary.recentCount).toBe(1);
  });

  it("云端概况来自快照", () => {
    const summary = summarizeCloud(cloudWithData);
    expect(summary.totalQuestions).toBe(20);
    expect(summary.checkinDays).toBe(2);
    expect(summary.recentCount).toBe(1);
  });

  it("空数据不算有意义的本地 / 云端数据", () => {
    expect(hasMeaningfulLocal(progress(), [])).toBe(false);
    expect(hasMeaningfulCloud(emptyCloud)).toBe(false);
    expect(hasMeaningfulLocal(localWithData, localCheckins)).toBe(true);
    expect(hasMeaningfulCloud(cloudWithData)).toBe(true);
  });
});

describe("冲突检测", () => {
  it("本机数据属于其他账号时判定为跨账号冲突", () => {
    const info = detectConflict({
      ownerUserId: "user-a",
      currentUserId: "user-b",
      ownerUsername: "alice",
      local: { progress: localWithData, checkins: localCheckins },
      cloud: cloudWithData,
    });
    expect(info?.kind).toBe("cross-account");
    expect(info?.ownerUsername).toBe("alice");
    expect(info?.local.totalQuestions).toBe(10);
    expect(info?.cloud.totalQuestions).toBe(20);
  });

  it("匿名本地数据与已有云端数据不一致时判定为本地/云端冲突", () => {
    const info = detectConflict({
      ownerUserId: null,
      currentUserId: "user-b",
      ownerUsername: null,
      local: { progress: localWithData, checkins: localCheckins },
      cloud: cloudWithData,
    });
    expect(info?.kind).toBe("local-vs-cloud");
  });

  it("同一账号正常同步，不产生冲突", () => {
    const info = detectConflict({
      ownerUserId: "user-a",
      currentUserId: "user-a",
      ownerUsername: "alice",
      local: { progress: localWithData, checkins: localCheckins },
      cloud: cloudWithData,
    });
    expect(info).toBeNull();
  });

  it("云端为空时匿名本地数据可直接上传", () => {
    const info = detectConflict({
      ownerUserId: null,
      currentUserId: "user-b",
      ownerUsername: null,
      local: { progress: localWithData, checkins: localCheckins },
      cloud: emptyCloud,
    });
    expect(info).toBeNull();
  });

  it("本地为空时不打扰用户", () => {
    const info = detectConflict({
      ownerUserId: null,
      currentUserId: "user-b",
      ownerUsername: null,
      local: { progress: progress(), checkins: [] },
      cloud: cloudWithData,
    });
    expect(info).toBeNull();
  });

  it("跨账号即使云端为空也必须暂停确认", () => {
    const info = detectConflict({
      ownerUserId: "user-a",
      currentUserId: "user-b",
      ownerUsername: "alice",
      local: { progress: localWithData, checkins: localCheckins },
      cloud: emptyCloud,
    });
    expect(info?.kind).toBe("cross-account");
  });
});

describe("冲突处理方式", () => {
  it("保留本地与保留云端属于覆盖操作，需要二次确认", () => {
    expect(requiresOverwriteConfirm("keep-local")).toBe(true);
    expect(requiresOverwriteConfirm("keep-cloud")).toBe(true);
    expect(requiresOverwriteConfirm("merge")).toBe(false);
  });

  it("三种处理方式都有文案", () => {
    expect(CONFLICT_RESOLUTION_TEXT["keep-local"]).toBeTruthy();
    expect(CONFLICT_RESOLUTION_TEXT["keep-cloud"]).toBeTruthy();
    expect(CONFLICT_RESOLUTION_TEXT.merge).toBeTruthy();
  });
});
