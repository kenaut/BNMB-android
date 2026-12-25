/**
 * 本地 / 云端数据冲突的纯逻辑：概况统计与冲突检测。
 * 只描述“是否需要暂停并询问用户”，不读写存储、不发请求。
 */
import type { UserProgress } from "../storage/progress";
import type { SyncSnapshot } from "./types";

export type ConflictKind = "cross-account" | "local-vs-cloud";

/** 冲突处理动作：保留本地 / 保留云端 / 合并 */
export type ConflictResolution = "keep-local" | "keep-cloud" | "merge";

export interface DataSummary {
  totalQuestions: number;
  correctAnswers: number;
  totalSessions: number;
  checkinDays: number;
  recentCount: number;
}

export interface SyncConflictInfo {
  kind: ConflictKind;
  /** 本机数据最近归属的账号名（可能未知） */
  ownerUsername: string | null;
  local: DataSummary;
  cloud: DataSummary;
}

const EMPTY_SUMMARY: DataSummary = {
  totalQuestions: 0,
  correctAnswers: 0,
  totalSessions: 0,
  checkinDays: 0,
  recentCount: 0,
};

export function summarizeLocal(progress: UserProgress, checkins: string[]): DataSummary {
  return {
    totalQuestions: Math.max(0, progress.totalQuestions),
    correctAnswers: Math.max(0, progress.correctAnswers),
    totalSessions: Math.max(0, progress.totalSessions),
    checkinDays: new Set(checkins).size,
    recentCount: progress.recentResults.length,
  };
}

export function summarizeCloud(snapshot: SyncSnapshot): DataSummary {
  return {
    totalQuestions: Math.max(0, snapshot.stats.totalQuestions),
    correctAnswers: Math.max(0, snapshot.stats.correctAnswers),
    totalSessions: Math.max(0, snapshot.stats.totalSessions),
    checkinDays: new Set(snapshot.checkins).size,
    recentCount: snapshot.recentResults.length,
  };
}

export function hasMeaningfulLocal(
  progress: UserProgress,
  checkins: string[],
  extra: { classify?: boolean; grammar?: boolean } = {},
): boolean {
  const s = summarizeLocal(progress, checkins);
  return (
    s.totalQuestions > 0 ||
    s.totalSessions > 0 ||
    s.checkinDays > 0 ||
    s.recentCount > 0 ||
    extra.classify === true ||
    extra.grammar === true
  );
}

export function hasMeaningfulCloud(snapshot: SyncSnapshot): boolean {
  const s = summarizeCloud(snapshot);
  return (
    s.totalQuestions > 0 ||
    s.totalSessions > 0 ||
    s.checkinDays > 0 ||
    s.recentCount > 0 ||
    (snapshot.classifyProgress?.totalQuestions ?? 0) > 0 ||
    (snapshot.classifyProgress?.recentResults.length ?? 0) > 0 ||
    (snapshot.classifyWrongBook?.length ?? 0) > 0 ||
    (snapshot.grammarProgress?.totalQuestions ?? 0) > 0 ||
    (snapshot.grammarProgress?.recentResults.length ?? 0) > 0 ||
    (snapshot.grammarWrongBook?.length ?? 0) > 0
  );
}

/**
 * 判断登录当前账号时是否需要暂停同步并询问用户：
 * - 本机数据属于其他账号 → 跨账号冲突（必须确认，绝不自动上传）
 * - 本机是匿名数据，且云端已有数据 → 本地与云端冲突
 * 其余情况（同一账号、云端为空、本地为空）返回 null，可正常增量同步或下载。
 */
export function detectConflict(input: {
  ownerUserId: string | null;
  currentUserId: string;
  ownerUsername: string | null;
  local: {
    progress: UserProgress;
    checkins: string[];
    classify?: boolean;
    grammar?: boolean;
  };
  cloud: SyncSnapshot;
}): SyncConflictInfo | null {
  const { ownerUserId, currentUserId, ownerUsername, local, cloud } = input;

  if (ownerUserId && ownerUserId !== currentUserId) {
    return {
      kind: "cross-account",
      ownerUsername,
      local: summarizeLocal(local.progress, local.checkins),
      cloud: summarizeCloud(cloud),
    };
  }

  if (
    !ownerUserId &&
    hasMeaningfulLocal(local.progress, local.checkins, {
      classify: local.classify,
      grammar: local.grammar,
    }) &&
    hasMeaningfulCloud(cloud)
  ) {
    return {
      kind: "local-vs-cloud",
      ownerUsername,
      local: summarizeLocal(local.progress, local.checkins),
      cloud: summarizeCloud(cloud),
    };
  }

  return null;
}

/** 冲突概况里的空值，便于测试或占位 */
export function emptySummary(): DataSummary {
  return { ...EMPTY_SUMMARY };
}

/**
 * 该处理方式是否会用一方数据覆盖另一方（覆盖前必须二次确认）。
 * 保留本地会覆盖云端，保留云端会覆盖本机；合并不会覆盖。
 */
export function requiresOverwriteConfirm(resolution: ConflictResolution): boolean {
  return resolution === "keep-local" || resolution === "keep-cloud";
}

/** 冲突处理方式的文案（冲突弹窗与测试共用） */
export const CONFLICT_RESOLUTION_TEXT: Record<ConflictResolution, string> = {
  "keep-local": "保留本地数据",
  "keep-cloud": "保留云端数据",
  merge: "合并两边数据",
};
