/**
 * 用户设置的当前教材（活用主页展示）。
 * 只保存书架快照，离线时主页也能显示；书架数据加载后会用最新信息覆盖展示。
 */
import { getSafeStorage, type StorageLike } from "./persistence";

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

/** 读取当前教材；没有设置或数据损坏时返回 null */
export function loadCurrentBook(
  storage: StorageLike | null = getSafeStorage(),
): GrammarCurrentBook | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(GRAMMAR_CURRENT_BOOK_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const item = parsed as Record<string, unknown>;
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
  } catch {
    return null;
  }
}

export function saveCurrentBook(
  book: GrammarCurrentBook,
  storage: StorageLike | null = getSafeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(GRAMMAR_CURRENT_BOOK_KEY, JSON.stringify(book));
  } catch {
    /* 忽略存储异常 */
  }
}

export function clearCurrentBook(storage: StorageLike | null = getSafeStorage()): void {
  try {
    storage?.removeItem(GRAMMAR_CURRENT_BOOK_KEY);
  } catch {
    /* 忽略存储异常 */
  }
}
