/**
 * 形辩（分类训练）独立错题本（本地 + 云同步）：按动词去重，记录被判错的动词。
 * 与变形训练错题本完全分开（不同的 localStorage key），删除采用墓碑避免跨设备复活。
 */
import type { Verb } from "../domain/types";
import {
  getSafeStorage,
  PROGRESS_CHANGED_EVENT,
  type StorageLike,
} from "./persistence";

export const CLASSIFY_WRONG_BOOK_KEY = "bnmb-classify-wrongbook";
const MAX_ENTRIES = 500;
const MAX_DELETED = 1000;

export interface ClassifyWrongEntry {
  /** 去重键 = 动词 id */
  verbId: string;
  /** 累计判错次数 */
  wrongCount: number;
  /** 最近一次判错时间（毫秒） */
  lastWrongAt: number;
}

export interface ClassifyWrongBookState {
  entries: ClassifyWrongEntry[];
  deleted: Record<string, number>;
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

function sanitizeDeleted(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const items: Array<[string, number]> = [];
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || key.length > 200) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) continue;
    items.push([key, Math.floor(value)]);
  }
  items.sort((a, b) => a[1] - b[1]);
  return Object.fromEntries(items.slice(-MAX_DELETED));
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
      prev.wrongCount = Math.max(prev.wrongCount, entry.wrongCount);
      prev.lastWrongAt = Math.max(prev.lastWrongAt, entry.lastWrongAt);
    } else {
      byId.set(entry.verbId, entry);
    }
  }
  return [...byId.values()].slice(-MAX_ENTRIES);
}

export function sanitizeClassifyWrongBook(
  entries: unknown,
  deleted: unknown,
): ClassifyWrongBookState {
  return {
    entries: sanitizeClassifyWrongEntries(entries),
    deleted: sanitizeDeleted(deleted),
  };
}

/** 读取完整状态；兼容旧版纯数组存档 */
export function loadClassifyWrongBook(
  storage: StorageLike | null = getSafeStorage(),
): ClassifyWrongBookState {
  if (!storage) return { entries: [], deleted: {} };
  try {
    const raw = storage.getItem(CLASSIFY_WRONG_BOOK_KEY);
    if (!raw) return { entries: [], deleted: {} };
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { entries: sanitizeClassifyWrongEntries(parsed), deleted: {} };
    }
    if (!parsed || typeof parsed !== "object") return { entries: [], deleted: {} };
    const o = parsed as Record<string, unknown>;
    return sanitizeClassifyWrongBook(o.entries, o.deleted);
  } catch {
    return { entries: [], deleted: {} };
  }
}

export function loadClassifyWrongEntries(
  storage: StorageLike | null = getSafeStorage(),
): ClassifyWrongEntry[] {
  return loadClassifyWrongBook(storage).entries;
}

function dispatchChanged(): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
}

function saveEntries(
  entries: ClassifyWrongEntry[],
  deleted: Record<string, number>,
  storage: StorageLike | null,
  silent: boolean,
): void {
  if (!storage) return;
  try {
    storage.setItem(
      CLASSIFY_WRONG_BOOK_KEY,
      JSON.stringify({
        entries: sanitizeClassifyWrongEntries(entries).slice(-MAX_ENTRIES),
        deleted,
      }),
    );
  } catch {
    /* 忽略 */
    return;
  }
  if (!silent) dispatchChanged();
}

/** 用导入 / 云端数据整体替换（同步应用时 silent=true） */
export function replaceClassifyWrongBook(
  entries: unknown,
  deleted: unknown = {},
  storage: StorageLike | null = getSafeStorage(),
  options: { silent?: boolean } = {},
): void {
  const state = sanitizeClassifyWrongBook(entries, deleted);
  saveEntries(state.entries, state.deleted, storage, options.silent === true);
}

/** 兼容旧调用：只替换有效条目 */
export function replaceClassifyWrongEntries(
  raw: unknown,
  storage: StorageLike | null = getSafeStorage(),
  options: { silent?: boolean } = {},
): void {
  replaceClassifyWrongBook(raw, loadClassifyWrongBook(storage).deleted, storage, options);
}

/** 收录一次判错的动词；已存在时只累加错误次数 */
export function addClassifyWrongEntry(
  verb: Verb,
  storage: StorageLike | null = getSafeStorage(),
  now: number = Date.now(),
): void {
  const state = loadClassifyWrongBook(storage);
  delete state.deleted[verb.id];
  const existing = state.entries.find((e) => e.verbId === verb.id);
  if (existing) {
    existing.wrongCount += 1;
    existing.lastWrongAt = now;
  } else {
    state.entries.push({ verbId: verb.id, wrongCount: 1, lastWrongAt: now });
  }
  saveEntries(state.entries, state.deleted, storage, false);
}

/** 用户手动删除一条分类错题（记录墓碑，同步后不会复活） */
export function removeClassifyWrongEntry(
  verbId: string,
  storage: StorageLike | null = getSafeStorage(),
  now: number = Date.now(),
): void {
  const state = loadClassifyWrongBook(storage);
  const next = state.entries.filter((e) => e.verbId !== verbId);
  if (next.length === state.entries.length) return;
  saveEntries(
    next,
    sanitizeDeleted({ ...state.deleted, [verbId]: now }),
    storage,
    false,
  );
}

export function clearClassifyWrongBook(storage: StorageLike | null = getSafeStorage()): void {
  try {
    storage?.removeItem(CLASSIFY_WRONG_BOOK_KEY);
  } catch {
    /* 忽略 */
  }
  dispatchChanged();
}
