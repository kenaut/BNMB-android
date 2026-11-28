/**
 * 签到记录（本地）：只保存学习日期字符串（YYYY-MM-DD），
 * 同步到云端 checkins 表时天然按日期去重。
 */
import { getSafeStorage, type StorageLike } from "./persistence";

export const CHECKINS_KEY = "bnmb-checkins";
const MAX_CHECKINS = 3000;

function isValidDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function loadCheckins(storage: StorageLike | null = getSafeStorage()): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(CHECKINS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter(isValidDate))].sort().slice(-MAX_CHECKINS);
  } catch {
    return [];
  }
}

export function saveCheckins(
  dates: string[],
  storage: StorageLike | null = getSafeStorage(),
): void {
  if (!storage) return;
  try {
    const unique = [...new Set(dates.filter(isValidDate))].sort().slice(-MAX_CHECKINS);
    storage.setItem(CHECKINS_KEY, JSON.stringify(unique));
  } catch {
    /* 忽略 */
  }
}

/** 记录今天已学习（幂等，同一天重复调用不会产生重复记录） */
export function recordCheckin(
  studyDate: string,
  storage: StorageLike | null = getSafeStorage(),
): void {
  const dates = loadCheckins(storage);
  if (dates.includes(studyDate)) return;
  saveCheckins([...dates, studyDate], storage);
}
