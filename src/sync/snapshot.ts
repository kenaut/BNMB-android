/** 本地进度 ⇄ 云同步快照 的纯函数转换（不读写存储，便于测试） */
import type { DeviceStats } from "../storage/deviceStats";
import type { WrongBookState } from "../storage/wrongbook";
import {
  PROGRESS_VERSION,
  sanitizeProgress,
  type RecentResult as LocalRecentResult,
  type UserProgress,
} from "../storage/progress";
import type { RecentResult, SettingsData, SyncSnapshot } from "./types";
import { MAX_RECENT_RESULTS } from "./types";

/** 成绩稳定 ID：同一局在任意设备上生成相同 ID，避免重复写入 */
export function recentResultId(result: LocalRecentResult): string {
  return `${result.date}|${result.elapsedMs}|${result.totalQuestions}|${result.correctAnswers}`;
}

export function settingsFromProgress(progress: UserProgress): SettingsData {
  return {
    profile: progress.profile,
    preferences: { ...progress.preferences },
    ...(progress.practiceMode ? { practiceMode: progress.practiceMode } : {}),
    theme: progress.theme,
    soundVolume: progress.soundVolume,
  };
}

/**
 * 由本地进度构建上传快照。
 * 统计与分形态/分动词计数取自「本设备贡献值」，不是聚合后的展示值，
 * 服务端据此计算设备增量；TTS 配置不在此结构中，天然被排除。
 */
export function buildSnapshot(
  progress: UserProgress,
  device: DeviceStats,
  checkins: string[],
  settingsUpdatedAt: number,
  now: number,
  wrongBook: WrongBookState = { entries: [], deleted: {} },
): SyncSnapshot {
  const recentResults: RecentResult[] = progress.recentResults
    .map((r) => ({ id: recentResultId(r), ...r }))
    .slice(0, MAX_RECENT_RESULTS);
  return {
    version: 1,
    settings: { data: settingsFromProgress(progress), updatedAt: settingsUpdatedAt },
    stats: {
      totalQuestions: device.totalQuestions,
      correctAnswers: device.correctAnswers,
      totalSessions: device.totalSessions,
      totalElapsedMs: device.totalElapsedMs,
      xp: device.xp,
      streak: { ...progress.streak },
      updatedAt: now,
    },
    forms: Object.fromEntries(Object.entries(device.forms).map(([k, v]) => [k, { ...v }])),
    verbs: Object.fromEntries(Object.entries(device.verbs).map(([k, v]) => [k, { ...v }])),
    checkins: [...new Set(checkins)].sort(),
    recentResults,
    wrongBook: wrongBook.entries.map((e) => ({ ...e })),
    wrongBookDeleted: { ...wrongBook.deleted },
    xpDaily: { ...device.xpDaily },
  };
}

/** 把合并后的快照写回本地进度结构（经 sanitizeProgress 校验，坏数据不会进入应用） */
export function applySnapshotToProgress(
  snapshot: SyncSnapshot,
  current: UserProgress,
): UserProgress {
  const { data } = snapshot.settings;
  const raw: Record<string, unknown> = {
    version: PROGRESS_VERSION,
    profile: data.profile,
    preferences: data.preferences,
    totalQuestions: snapshot.stats.totalQuestions,
    correctAnswers: snapshot.stats.correctAnswers,
    totalSessions: snapshot.stats.totalSessions,
    totalElapsedMs: snapshot.stats.totalElapsedMs,
    xp: snapshot.stats.xp,
    streak: snapshot.stats.streak,
    forms: snapshot.forms,
    verbs: snapshot.verbs,
    recentResults: snapshot.recentResults.map(({ id: _id, ...rest }) => rest),
    theme: data.theme,
    soundVolume: data.soundVolume,
    ...(data.practiceMode ? { practiceMode: data.practiceMode } : {}),
  };
  return sanitizeProgress(raw) ?? current;
}
