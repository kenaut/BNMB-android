/**
 * 形辩（分类训练）独立错题本：按动词去重，记录被判错的动词。
 *
 * 与变形训练错题本完全分开（不同的 localStorage key），
 * 仅本地使用，不进入云同步快照。
 */
import type { Verb } from "../domain/types";
import { getSafeStorage, type StorageLike } from "./persistence";

export const CLASSIFY_WRONG_BOOK_KEY = "bnmb-classify-wrongbook";
const MAX_ENTRIES = 500;

export interface ClassifyWrongEntry {
  /** 去重键 = 动词 id */
  verbId: string;
  /** 累计判错次数 */
  wrongCount: number;
  /** 最近一次判错时间（毫秒） */
  lastWrongAt: number;
}

function sanitizeEntry(value: unknown): ClassifyWrongEntry | null {
  if (typeof value !== "object" || value === null) return null;
  const o = value as Record<string, unknown>;
  if (typeof o.verbId !== "string" || o.verbId === "" || o.verbId.length > 100) return null;
  return {
    verbId: o.verbId,
    wrongCount:
      typeof o.wrongCount === "number" && Number.isFinite(o.wrongCount) && o.wrongCount > 0
        ? Math.floor(o.wrongCount)
        : 1,
    lastWrongAt:
      typeof o.lastWrongAt === "number" && Number.isFinite(o.lastWrongAt) ? o.lastWrongAt : 0,
  };
}

/** 校验并去重错题条目（导入 / 旧存档共用） */
export function sanitizeClassifyWrongEntries(raw: unknown): ClassifyWrongEntry[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, ClassifyWrongEntry>();
  for (const item of raw) {
    const entry = sanitizeEntry(item);
    if (!entry) continue;
    const prev = byId.get(entry.verbId);
    if (prev) {
      prev.wrongCount += entry.wrongCount;
      prev.lastWrongAt = Math.max(prev.lastWrongAt, entry.lastWrongAt);
    } else {
      byId.set(entry.verbId, entry);
    }
  }
  return [...byId.values()].slice(-MAX_ENTRIES);
}

export function loadClassifyWrongEntries(
  storage: StorageLike | null = getSafeStorage(),
): ClassifyWrongEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(CLASSIFY_WRONG_BOOK_KEY);
    if (!raw) return [];
    return sanitizeClassifyWrongEntries(JSON.parse(raw));
  } catch {
    return [];
  }
}

function saveEntries(
  entries: ClassifyWrongEntry[],
  storage: StorageLike | null,
): void {
  if (!storage) return;
  try {
    storage.setItem(CLASSIFY_WRONG_BOOK_KEY, JSON.stringify(entries.slice(-MAX_ENTRIES)));
  } catch {
    /* 忽略 */
  }
}

/** 用导入数据整体替换（导入备份时使用） */
export function replaceClassifyWrongEntries(
  raw: unknown,
  storage: StorageLike | null = getSafeStorage(),
): void {
  saveEntries(sanitizeClassifyWrongEntries(raw), storage);
}

/** 收录一次判错的动词；已存在时只累加错误次数 */
export function addClassifyWrongEntry(
  verb: Verb,
  storage: StorageLike | null = getSafeStorage(),
  now: number = Date.now(),
): void {
  const entries = loadClassifyWrongEntries(storage);
  const existing = entries.find((e) => e.verbId === verb.id);
  if (existing) {
    existing.wrongCount += 1;
    existing.lastWrongAt = now;
  } else {
    entries.push({ verbId: verb.id, wrongCount: 1, lastWrongAt: now });
  }
  saveEntries(entries, storage);
}

/** 用户手动删除一条分类错题 */
export function removeClassifyWrongEntry(
  verbId: string,
  storage: StorageLike | null = getSafeStorage(),
): void {
  const entries = loadClassifyWrongEntries(storage);
  const next = entries.filter((e) => e.verbId !== verbId);
  if (next.length === entries.length) return;
  saveEntries(next, storage);
}

export function clearClassifyWrongBook(storage: StorageLike | null = getSafeStorage()): void {
  try {
    storage?.removeItem(CLASSIFY_WRONG_BOOK_KEY);
  } catch {
    /* 忽略 */
  }
}
