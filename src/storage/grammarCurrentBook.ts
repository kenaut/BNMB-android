/**
 * 用户设置的当前教材（活用主页展示）。
 * 只保存书架快照，离线时主页也能显示；书架数据加载后会用最新信息覆盖展示。
 */
import {
  getSafeStorage,
  loadSyncMeta,
  PROGRESS_CHANGED_EVENT,
  saveSyncMeta,
  type StorageLike,
} from "./persistence";

export const GRAMMAR_CURRENT_BOOK_KEY = "bnmb-grammar-current-book";

/** 主页展示当前教材所需的最小信息 */
export interface GrammarCurrentBook {
  id: string;
  title: string;
  level: string;
  description: string;
  chapterCount: number;
  questionCount: number;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

/** 校验备份/同步中的当前教材；无效数据返回 null */
export function sanitizeCurrentBook(raw: unknown): GrammarCurrentBook | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = text(item.id);
  if (!id) return null;
  return {
    id,
    title: text(item.title, id),
    level: text(item.level),
    description: text(item.description),
    chapterCount: count(item.chapterCount),
    questionCount: count(item.questionCount),
  };
}

/** 读取当前教材；没有设置或数据损坏时返回 null */
export function loadCurrentBook(
  storage: StorageLike | null = getSafeStorage(),
): GrammarCurrentBook | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(GRAMMAR_CURRENT_BOOK_KEY);
    if (!raw) return null;
    return sanitizeCurrentBook(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveCurrentBook(
  book: GrammarCurrentBook,
  storage: StorageLike | null = getSafeStorage(),
  options: { silent?: boolean } = {},
): void {
  if (!storage) return;
  try {
    storage.setItem(GRAMMAR_CURRENT_BOOK_KEY, JSON.stringify(book));
  } catch {
    /* 忽略存储异常 */
    return;
  }
  if (options.silent) return;
  // 当前教材属于设置类数据，修改时刷新时间戳并触发云同步
  const meta = loadSyncMeta(storage);
  saveSyncMeta({ ...meta, settingsUpdatedAt: Date.now() }, storage);
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
  }
}

export function clearCurrentBook(
  storage: StorageLike | null = getSafeStorage(),
  options: { silent?: boolean } = {},
): void {
  try {
    storage?.removeItem(GRAMMAR_CURRENT_BOOK_KEY);
  } catch {
    /* 忽略存储异常 */
  }
  if (options.silent !== true && typeof window !== "undefined") {
    window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
  }
}
