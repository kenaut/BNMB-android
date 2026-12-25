/** 本地进度 ⇄ 云同步快照 的纯函数转换（不读写存储，便于测试） */
import type { DeviceStats } from "../storage/deviceStats";
import type { WrongBookState } from "../storage/wrongbook";
import {
  createDefaultClassifyProgress,
  sanitizeClassifyProgress,
  saveClassifyProgress,
  type ClassifyProgress,
  type ClassifyRecentResult,
} from "../storage/classifyProgress";
import {
  replaceClassifyWrongBook,
  type ClassifyWrongBookState,
} from "../storage/classifyWrongbook";
import {
  clearCurrentBook,
  saveCurrentBook,
  type GrammarCurrentBook,
} from "../storage/grammarCurrentBook";
import {
  createDefaultGrammarProgress,
  sanitizeGrammarProgress,
  saveGrammarProgress,
  type GrammarProgress,
  type GrammarRecentResult,
} from "../storage/grammarProgress";
import {
  replaceGrammarWrongBook,
  type GrammarWrongBookState,
} from "../storage/grammarWrongbook";
import {
  PROGRESS_VERSION,
  sanitizeProgress,
  type RecentResult as LocalRecentResult,
  type UserProgress,
} from "../storage/progress";
import {
  MAX_CLASSIFY_RECENT_RESULTS,
  MAX_GRAMMAR_RECENT_RESULTS,
  MAX_RECENT_RESULTS,
  type ClassifySyncProgress,
  type GrammarSyncProgress,
  type RecentResult,
  type SettingsData,
  type SyncSnapshot,
} from "./types";

/** 成绩稳定 ID：同一局在任意设备上生成相同 ID，避免重复写入 */
export function recentResultId(result: LocalRecentResult): string {
  return `${result.date}|${result.elapsedMs}|${result.totalQuestions}|${result.correctAnswers}`;
}

export function classifyRecentResultId(result: ClassifyRecentResult): string {
  return `${result.date}|${result.totalQuestions}|${result.correctAnswers}|${result.elapsedMs}`;
}

export function grammarRecentResultId(result: GrammarRecentResult): string {
  return `${result.setId}|${result.date}|${result.totalQuestions}|${result.correctAnswers}|${result.elapsedMs}`;
}

export function settingsFromProgress(
  progress: UserProgress,
  currentBook: GrammarCurrentBook | null = null,
): SettingsData {
  return {
    profile: progress.profile,
    preferences: { ...progress.preferences },
    ...(progress.practiceMode ? { practiceMode: progress.practiceMode } : {}),
    theme: progress.theme,
    soundVolume: progress.soundVolume,
    ...(currentBook ? { grammarCurrentBook: { ...currentBook } } : {}),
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
  classify: ClassifyProgress = createDefaultClassifyProgress(),
  classifyWrongBook: ClassifyWrongBookState = { entries: [], deleted: {} },
  grammar: GrammarProgress = createDefaultGrammarProgress(),
  grammarWrongBook: GrammarWrongBookState = { entries: [], deleted: {} },
  currentBook: GrammarCurrentBook | null = null,
): SyncSnapshot {
  const recentResults: RecentResult[] = progress.recentResults
    .map((r) => ({ id: recentResultId(r), ...r }))
    .slice(0, MAX_RECENT_RESULTS);
  const classifyProgress: ClassifySyncProgress = {
    ...device.classify,
    recentResults: classify.recentResults
      .map((r) => ({ id: classifyRecentResultId(r), ...r }))
      .slice(0, MAX_CLASSIFY_RECENT_RESULTS),
  };
  const grammarProgress: GrammarSyncProgress = {
    ...device.grammar,
    recentResults: grammar.recentResults
      .map((r) => ({ id: grammarRecentResultId(r), ...r }))
      .slice(0, MAX_GRAMMAR_RECENT_RESULTS),
  };
  return {
    version: 1,
    settings: { data: settingsFromProgress(progress, currentBook), updatedAt: settingsUpdatedAt },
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
    classifyProgress,
    classifyWrongBook: classifyWrongBook.entries.map((e) => ({ ...e })),
    classifyWrongBookDeleted: { ...classifyWrongBook.deleted },
    grammarProgress,
    grammarWrongBook: grammarWrongBook.entries.map((e) => ({ ...e })),
    grammarWrongBookDeleted: { ...grammarWrongBook.deleted },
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

/** 把云端的形辩 / 语法活用数据整体写回本机（silent 避免同步循环） */
export function applySnapshotToExtraStores(
  snapshot: SyncSnapshot,
  storage: Parameters<typeof saveClassifyProgress>[1] = undefined,
): void {
  const cp = snapshot.classifyProgress;
  saveClassifyProgress(
    sanitizeClassifyProgress({
      totalQuestions: cp?.totalQuestions ?? 0,
      correctAnswers: cp?.correctAnswers ?? 0,
      totalSessions: cp?.totalSessions ?? 0,
      totalElapsedMs: cp?.totalElapsedMs ?? 0,
      recentResults: (cp?.recentResults ?? []).map(({ id: _id, ...rest }) => rest),
    }),
    storage,
    { silent: true },
  );
  replaceClassifyWrongBook(
    snapshot.classifyWrongBook ?? [],
    snapshot.classifyWrongBookDeleted ?? {},
    storage,
    { silent: true },
  );

  const gp = snapshot.grammarProgress;
  saveGrammarProgress(
    sanitizeGrammarProgress({
      totalQuestions: gp?.totalQuestions ?? 0,
      correctAnswers: gp?.correctAnswers ?? 0,
      totalSessions: gp?.totalSessions ?? 0,
      totalElapsedMs: gp?.totalElapsedMs ?? 0,
      recentResults: (gp?.recentResults ?? []).map(({ id: _id, ...rest }) => rest),
    }),
    storage,
    { silent: true },
  );
  replaceGrammarWrongBook(
    snapshot.grammarWrongBook ?? [],
    snapshot.grammarWrongBookDeleted ?? {},
    storage,
    { silent: true },
  );
  const currentBook = snapshot.settings.data.grammarCurrentBook;
  if (currentBook) saveCurrentBook(currentBook, storage, { silent: true });
  else clearCurrentBook(storage, { silent: true });
}
