/**
 * 通知与提醒配置：提醒方式（智能 / 自选 / 关闭）与自选时间列表。
 * 配置保存在 localStorage，由 native.ts 同步给安卓壳调度系统通知。
 */
import { getSafeStorage, type StorageLike } from "../storage/persistence";

export type ReminderMode = "smart" | "custom" | "off";

export interface ReminderConfig {
  mode: ReminderMode;
  /** 自选提醒时间，HH:mm，最多 MAX_REMINDER_TIMES 个 */
  times: string[];
}

/** 智能提醒的固定触发时间：晚上提醒，避免白天打扰 */
export const SMART_REMINDER_TIME = "20:30";

/** 自选提醒最多可添加的时间数量 */
export const MAX_REMINDER_TIMES = 8;

export const REMINDER_STORAGE_KEY = "bnmb-reminder-config";

export const REMINDER_MODE_LABELS: Record<ReminderMode, string> = {
  smart: "智能提醒",
  custom: "自选提醒",
  off: "不提醒",
};

const DEFAULT_CONFIG: ReminderConfig = { mode: "smart", times: ["20:30"] };

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** 校验并规范化时间列表：去重、排序、截断 */
export function normalizeTimes(times: unknown): string[] {
  if (!Array.isArray(times)) return [];
  const valid = times.filter(
    (t): t is string => typeof t === "string" && TIME_PATTERN.test(t),
  );
  return [...new Set(valid)].sort().slice(0, MAX_REMINDER_TIMES);
}

export function loadReminderConfig(
  storage: StorageLike | null = getSafeStorage(),
): ReminderConfig {
  if (!storage) return { ...DEFAULT_CONFIG, times: [...DEFAULT_CONFIG.times] };
  try {
    const raw = storage.getItem(REMINDER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG, times: [...DEFAULT_CONFIG.times] };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { ...DEFAULT_CONFIG, times: [...DEFAULT_CONFIG.times] };
    }
    const record = parsed as Record<string, unknown>;
    const mode: ReminderMode =
      record.mode === "custom" || record.mode === "off" ? record.mode : "smart";
    const times = normalizeTimes(record.times);
    // 自选模式没有有效时间时回落到默认时间，避免「选了自选却永远不提醒」
    return { mode, times: times.length > 0 ? times : [...DEFAULT_CONFIG.times] };
  } catch {
    return { ...DEFAULT_CONFIG, times: [...DEFAULT_CONFIG.times] };
  }
}

export function saveReminderConfig(
  config: ReminderConfig,
  storage: StorageLike | null = getSafeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      REMINDER_STORAGE_KEY,
      JSON.stringify({
        mode: config.mode,
        times: normalizeTimes(config.times),
      }),
    );
  } catch {
    /* 存储不可用时静默降级 */
  }
}

export interface ReminderPreview {
  title: string;
  body: string;
}

/** 通知文案（与安卓 ReminderReceiver 中的文案保持一致，可爱风） */
const SMART_BREAK_LINES: Array<(n: number) => ReminderPreview> = [
  (n) => ({
    title: "🔥 连胜火花要熄灭啦！",
    body: `已经连胜 ${n} 天啦，今天还没有练习哦～现在练几题就能续上，别让火花消失喵！`,
  }),
  (n) => ({
    title: "🥺 火花在等你回来～",
    body: `连胜 ${n} 天，今天还差一点点。花 3 分钟练几题，把火花续上吧！`,
  }),
  (n) => ({
    title: "✨ 连胜即将断掉！",
    body: `${n} 天的连胜记录在向你招手，赶紧来练一题点亮今天吧～`,
  }),
];

const SMART_START_LINES: ReminderPreview[] = [
  {
    title: "🌱 今天还没有点亮火花",
    body: "来练几道题，让今天的第一簇火花亮起来吧～",
  },
  {
    title: "🕯️ 新的一天，从一题开始",
    body: "练一题就有火花啦，今天也一起变变变吧！",
  },
];

const CUSTOM_LINES: ReminderPreview[] = [
  {
    title: "⏰ 练习时间到啦～",
    body: "说好的要一起变变变哦，今天的题目已经在等你啦 ✨",
  },
  {
    title: "📚 来练几题吧！",
    body: "休息一下，练几道日语题，火花和手感都要保住喵～",
  },
  {
    title: "🍵 小练习时间",
    body: "花 3 分钟做几题，今天也算认真学习了哦～",
  },
];

/** 按日期生成稳定的文案索引，同一天预览不跳变 */
function pickIndex(seed: string, length: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 100000;
  }
  return hash % length;
}

/** 生成设置页展示的文案预览；返回 null 表示提醒已关闭 */
export function previewReminder(
  config: ReminderConfig,
  streak: { current: number; lastStudyDate: string | null },
  today: string,
): ReminderPreview | null {
  if (config.mode === "off") return null;
  if (config.mode === "custom") {
    return CUSTOM_LINES[pickIndex(`${today}-custom`, CUSTOM_LINES.length)];
  }
  // 智能提醒：今天已经练习过则不会打扰
  if (streak.lastStudyDate === today) {
    return {
      title: "🎉 今天已经练习过啦",
      body: "火花已经点亮，今晚不会再打扰你，明天也要记得回来哦～",
    };
  }
  if (streak.current > 0) {
    return SMART_BREAK_LINES[pickIndex(`${today}-break`, SMART_BREAK_LINES.length)](
      streak.current,
    );
  }
  return SMART_START_LINES[pickIndex(`${today}-start`, SMART_START_LINES.length)];
}
