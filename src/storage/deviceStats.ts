/**
 * 本设备的“累计贡献值”：只统计这台设备自己产生的练习量。
 * 同步时上传该值，服务端用「本次值 - 上次值」得到增量累加到云端聚合统计，
 * 因此多设备并发练习不会互相覆盖，重复上传也不会重复计数。
 */
import type { SessionResult } from "../training/session";
import { toLocalDate } from "../training/streak";
import { xpForSession } from "../training/xp";
import { getSafeStorage, type StorageLike } from "./persistence";
import type { Counter, UserProgress } from "./progress";

export const DEVICE_STATS_KEY = "bnmb-device-stats";

const MAX_KEYS = 2000;
/** 每日 XP 最多保留最近 60 天（月榜只需当月，留出跨月余量） */
const MAX_DAILY_DAYS = 60;

export interface ModeTotals {
  totalQuestions: number;
  correctAnswers: number;
  totalSessions: number;
  totalElapsedMs: number;
}

export interface DeviceStats {
  totalQuestions: number;
  correctAnswers: number;
  totalSessions: number;
  totalElapsedMs: number;
  /** 本设备累计贡献的 XP */
  xp: number;
  /**
   * 本设备按本地日期（YYYY-MM-DD）累计贡献的 XP。
   * 服务端按 (设备, 日期) 取较大值合并，用于排行榜的日 / 周 / 月榜。
   */
  xpDaily: Record<string, number>;
  forms: Record<string, Counter>;
  verbs: Record<string, Counter>;
  /** 本设备形辩分类训练的累计贡献 */
  classify: ModeTotals;
  /** 本设备语法活用的累计贡献 */
  grammar: ModeTotals;
}

export function emptyModeTotals(): ModeTotals {
  return { totalQuestions: 0, correctAnswers: 0, totalSessions: 0, totalElapsedMs: 0 };
}

export function emptyDeviceStats(): DeviceStats {
  return {
    totalQuestions: 0,
    correctAnswers: 0,
    totalSessions: 0,
    totalElapsedMs: 0,
    xp: 0,
    xpDaily: {},
    forms: {},
    verbs: {},
    classify: emptyModeTotals(),
    grammar: emptyModeTotals(),
  };
}

function parseModeTotals(raw: unknown): ModeTotals {
  if (!raw || typeof raw !== "object") return emptyModeTotals();
  const o = raw as Record<string, unknown>;
  return {
    totalQuestions: nonNegativeInt(o.totalQuestions),
    correctAnswers: nonNegativeInt(o.correctAnswers),
    totalSessions: nonNegativeInt(o.totalSessions),
    totalElapsedMs: nonNegativeInt(o.totalElapsedMs),
  };
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 解析每日 XP：只保留合法日期键与非负整数，并按日期截断到最近 60 天 */
function parseXpDaily(raw: unknown): Record<string, number> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!DATE_KEY_RE.test(key)) continue;
    const xp = nonNegativeInt(value);
    if (xp <= 0) continue;
    out[key] = xp;
  }
  return trimXpDaily(out);
}

/** 按日期排序后只保留最近 MAX_DAILY_DAYS 天 */
function trimXpDaily(map: Record<string, number>): Record<string, number> {
  const keys = Object.keys(map).sort();
  if (keys.length <= MAX_DAILY_DAYS) return map;
  const out: Record<string, number> = {};
  for (const key of keys.slice(keys.length - MAX_DAILY_DAYS)) out[key] = map[key];
  return out;
}

/** 为某天累加 XP（返回新的每日 map，必要时截断） */
function addDailyXp(
  daily: Record<string, number>,
  date: string,
  amount: number,
): Record<string, number> {
  if (amount <= 0) return daily;
  return trimXpDaily({ ...daily, [date]: (daily[date] ?? 0) + amount });
}

function nonNegativeInt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

function parseCounters(raw: unknown): Record<string, Counter> {
  const out: Record<string, Counter> = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_KEYS) break;
    if (!key || key.length > 100) continue;
    if (typeof value !== "object" || value === null) continue;
    const v = value as Record<string, unknown>;
    const attempts = nonNegativeInt(v.attempts);
    const correct = Math.min(nonNegativeInt(v.correct), attempts);
    if (attempts === 0 && correct === 0) continue;
    out[key] = { attempts, correct };
  }
  return out;
}

/** 读取本设备贡献值；尚未初始化时返回 null */
export function loadDeviceStats(storage: StorageLike | null = getSafeStorage()): DeviceStats | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(DEVICE_STATS_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const o = parsed as Record<string, unknown>;
    return {
      totalQuestions: nonNegativeInt(o.totalQuestions),
      correctAnswers: nonNegativeInt(o.correctAnswers),
      totalSessions: nonNegativeInt(o.totalSessions),
      totalElapsedMs: nonNegativeInt(o.totalElapsedMs),
      xp: nonNegativeInt(o.xp),
      xpDaily: parseXpDaily(o.xpDaily),
      forms: parseCounters(o.forms),
      verbs: parseCounters(o.verbs),
      classify: parseModeTotals(o.classify),
      grammar: parseModeTotals(o.grammar),
    };
  } catch {
    return null;
  }
}

export function saveDeviceStats(
  stats: DeviceStats,
  storage: StorageLike | null = getSafeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(DEVICE_STATS_KEY, JSON.stringify(stats));
  } catch {
    /* 忽略 */
  }
}

/** 由本机进度构造“完整本地聚合值”（用于覆盖云端时上传，不写入设备贡献值） */
export function deviceStatsFromProgress(
  progress: UserProgress,
  xpDaily: Record<string, number> = {},
  classify: ModeTotals = emptyModeTotals(),
  grammar: ModeTotals = emptyModeTotals(),
): DeviceStats {
  return {
    totalQuestions: progress.totalQuestions,
    correctAnswers: progress.correctAnswers,
    totalSessions: progress.totalSessions,
    totalElapsedMs: progress.totalElapsedMs,
    xp: progress.xp,
    xpDaily: { ...xpDaily },
    forms: Object.fromEntries(Object.entries(progress.forms).map(([k, v]) => [k, { ...v }])),
    verbs: Object.fromEntries(Object.entries(progress.verbs).map(([k, v]) => [k, { ...v }])),
    classify: { ...classify },
    grammar: { ...grammar },
  };
}

/** 首次启用同步时，把本机已有进度视为本设备的贡献值 */
export function initDeviceStatsFromProgress(
  progress: UserProgress,
  classify: ModeTotals = emptyModeTotals(),
  grammar: ModeTotals = emptyModeTotals(),
  storage: StorageLike | null = getSafeStorage(),
): DeviceStats {
  const stats = deviceStatsFromProgress(progress, {}, classify, grammar);
  saveDeviceStats(stats, storage);
  return stats;
}

/** 两个贡献值相加（用于账号切换时把本机贡献叠加到目标账号的设备基线上） */
export function addDeviceStats(a: DeviceStats, b: DeviceStats): DeviceStats {
  const forms: Record<string, Counter> = { ...a.forms };
  for (const [key, value] of Object.entries(b.forms)) {
    const current = forms[key] ?? { attempts: 0, correct: 0 };
    forms[key] = {
      attempts: current.attempts + value.attempts,
      correct: current.correct + value.correct,
    };
  }
  const verbs: Record<string, Counter> = { ...a.verbs };
  for (const [key, value] of Object.entries(b.verbs)) {
    const current = verbs[key] ?? { attempts: 0, correct: 0 };
    verbs[key] = {
      attempts: current.attempts + value.attempts,
      correct: current.correct + value.correct,
    };
  }
  const xpDaily: Record<string, number> = { ...a.xpDaily };
  for (const [date, xp] of Object.entries(b.xpDaily)) {
    xpDaily[date] = (xpDaily[date] ?? 0) + xp;
  }
  return {
    totalQuestions: a.totalQuestions + b.totalQuestions,
    correctAnswers: a.correctAnswers + b.correctAnswers,
    totalSessions: a.totalSessions + b.totalSessions,
    totalElapsedMs: a.totalElapsedMs + b.totalElapsedMs,
    xp: a.xp + b.xp,
    xpDaily: trimXpDaily(xpDaily),
    forms,
    verbs,
    classify: {
      totalQuestions: a.classify.totalQuestions + b.classify.totalQuestions,
      correctAnswers: a.classify.correctAnswers + b.classify.correctAnswers,
      totalSessions: a.classify.totalSessions + b.classify.totalSessions,
      totalElapsedMs: a.classify.totalElapsedMs + b.classify.totalElapsedMs,
    },
    grammar: {
      totalQuestions: a.grammar.totalQuestions + b.grammar.totalQuestions,
      correctAnswers: a.grammar.correctAnswers + b.grammar.correctAnswers,
      totalSessions: a.grammar.totalSessions + b.grammar.totalSessions,
      totalElapsedMs: a.grammar.totalElapsedMs + b.grammar.totalElapsedMs,
    },
  };
}

/**
 * 追加一笔不属于题量统计的 XP 贡献（形辩分类训练的 50% XP）。
 * 只累加 xp，不影响题数 / 局数 / 分形态 / 分动词，从而与变形训练统计分离。
 */
export function recordExtraXp(
  xp: number,
  storage: StorageLike | null = getSafeStorage(),
  now: number = Date.now(),
): void {
  const amount = Math.floor(xp);
  if (amount <= 0) return;
  const stats = loadDeviceStats(storage) ?? emptyDeviceStats();
  saveDeviceStats(
    {
      ...stats,
      xp: stats.xp + amount,
      xpDaily: addDailyXp(stats.xpDaily, toLocalDate(now), amount),
    },
    storage,
  );
}

/** 回合结束后把本局练习量累加到设备贡献值 */
export function recordDeviceContribution(
  result: SessionResult,
  storage: StorageLike | null = getSafeStorage(),
): void {
  const stats = loadDeviceStats(storage) ?? emptyDeviceStats();
  const forms = { ...stats.forms };
  const verbs = { ...stats.verbs };
  const gained = xpForSession(result);
  for (const record of result.records) {
    const form = forms[record.form] ?? { attempts: 0, correct: 0 };
    forms[record.form] = {
      attempts: form.attempts + 1,
      correct: form.correct + (record.correct ? 1 : 0),
    };
    const verb = verbs[record.verbId] ?? { attempts: 0, correct: 0 };
    verbs[record.verbId] = {
      attempts: verb.attempts + 1,
      correct: verb.correct + (record.correct ? 1 : 0),
    };
  }
  saveDeviceStats(
    {
      totalQuestions: stats.totalQuestions + result.total,
      correctAnswers: stats.correctAnswers + result.correct,
      totalSessions: stats.totalSessions + 1,
      totalElapsedMs: stats.totalElapsedMs + result.durationMs,
      xp: stats.xp + gained,
      xpDaily: addDailyXp(stats.xpDaily, toLocalDate(result.endedAt), gained),
      forms,
      verbs,
      classify: stats.classify,
      grammar: stats.grammar,
    },
    storage,
  );
}

/** 追加一笔形辩 / 语法活用的本设备累计贡献（与 XP 贡献分开记录） */
export function recordModeContribution(
  mode: "classify" | "grammar",
  summary: { total: number; correct: number; durationMs: number },
  storage: StorageLike | null = getSafeStorage(),
): void {
  const stats = loadDeviceStats(storage) ?? emptyDeviceStats();
  const current = stats[mode];
  saveDeviceStats(
    {
      ...stats,
      [mode]: {
        totalQuestions: current.totalQuestions + summary.total,
        correctAnswers: current.correctAnswers + summary.correct,
        totalSessions: current.totalSessions + 1,
        totalElapsedMs: current.totalElapsedMs + summary.durationMs,
      },
    },
    storage,
  );
}
