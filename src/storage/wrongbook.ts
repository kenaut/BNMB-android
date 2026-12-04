/**
 * 错题本（本地 + 云同步）：答错的题目按「动词 × 活用形 × 出题方向」去重收录，
 * 只保存重建题目所需的标识，不重复存储题目文本。
 *
 * 删除采用墓碑（deleted 映射）记录删除时间，随快照上传后云端才能区分
 * 「用户主动删除」与「这台设备还没同步到新错题」，避免已删除的错题重新出现。
 */
import { FORM_LABELS } from "../domain/conjugate";
import type { FormId } from "../domain/types";
import type { Question, QuestionDirection, QuestionKind } from "../quiz/quiz";
import { PROGRESS_CHANGED_EVENT, getSafeStorage, type StorageLike } from "./persistence";

export const WRONG_BOOK_KEY = "bnmb-wrongbook";
/** 错题本条目上限，超出后丢弃最早的记录 */
const MAX_ENTRIES = 500;
/** 删除墓碑上限，超出后丢弃最早的删除记录 */
const MAX_DELETED = 1000;

export interface WrongEntry {
  /** 去重键：verbId|form|direction */
  id: string;
  verbId: string;
  form: FormId;
  direction: QuestionDirection;
  kind: QuestionKind;
  /** 累计答错次数 */
  wrongCount: number;
  /** 最近一次答错时间（毫秒） */
  lastWrongAt: number;
}

/** 本地错题本完整状态：有效条目 + 删除墓碑 */
export interface WrongBookState {
  entries: WrongEntry[];
  /** 删除墓碑：错题 key → 删除时间（毫秒） */
  deleted: Record<string, number>;
}

/** 错题去重键：同一动词、同一形态、同一出题方向只保留一条 */
export function wrongEntryId(
  verbId: string,
  form: FormId,
  direction: QuestionDirection,
): string {
  return `${verbId}|${form}|${direction}`;
}

function isFormId(value: unknown): value is FormId {
  return typeof value === "string" && value in FORM_LABELS;
}

/** 校验并归一化单条存储记录；id 一律按字段重算，防止旧数据里的重复键 */
function parseEntry(value: unknown): WrongEntry | null {
  if (typeof value !== "object" || value === null) return null;
  const o = value as Record<string, unknown>;
  if (typeof o.verbId !== "string" || o.verbId === "") return null;
  if (!isFormId(o.form) || o.form === "dictionary") return null;
  if (o.direction !== "forward" && o.direction !== "reverse") return null;
  if (o.kind !== "input" && o.kind !== "choice") return null;
  return {
    id: wrongEntryId(o.verbId, o.form, o.direction),
    verbId: o.verbId,
    form: o.form,
    direction: o.direction,
    kind: o.kind,
    wrongCount:
      typeof o.wrongCount === "number" && Number.isFinite(o.wrongCount) && o.wrongCount > 0
        ? Math.floor(o.wrongCount)
        : 1,
    lastWrongAt:
      typeof o.lastWrongAt === "number" && Number.isFinite(o.lastWrongAt) ? o.lastWrongAt : 0,
  };
}

/** 校验并去重错题条目（本地存档、导入文件、云端快照共用） */
export function sanitizeWrongEntries(raw: unknown): WrongEntry[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, WrongEntry>();
  for (const item of raw) {
    const entry = parseEntry(item);
    if (!entry) continue;
    const prev = byId.get(entry.id);
    if (prev) {
      prev.wrongCount += entry.wrongCount;
      prev.lastWrongAt = Math.max(prev.lastWrongAt, entry.lastWrongAt);
    } else {
      byId.set(entry.id, entry);
    }
  }
  return [...byId.values()].slice(-MAX_ENTRIES);
}

/** 校验删除墓碑：key 为非空短字符串，时间戳为有限数字 */
export function sanitizeWrongDeleted(raw: unknown): Record<string, number> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const items: Array<[string, number]> = [];
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (key === "" || key.length > 200) continue;
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) continue;
    items.push([key, Math.floor(value)]);
  }
  items.sort((a, b) => a[1] - b[1]);
  return Object.fromEntries(items.slice(-MAX_DELETED));
}

/** 把导入 / 云端的原始字段归一化成错题本状态 */
export function sanitizeWrongBook(
  entries: unknown,
  deleted: unknown,
): WrongBookState {
  return { entries: sanitizeWrongEntries(entries), deleted: sanitizeWrongDeleted(deleted) };
}

/** 读取错题本完整状态；兼容旧版纯数组存档 */
export function loadWrongBook(storage: StorageLike | null = getSafeStorage()): WrongBookState {
  if (!storage) return { entries: [], deleted: {} };
  try {
    const raw = storage.getItem(WRONG_BOOK_KEY);
    if (!raw) return { entries: [], deleted: {} };
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { entries: sanitizeWrongEntries(parsed), deleted: {} };
    }
    if (typeof parsed !== "object" || parsed === null) {
      return { entries: [], deleted: {} };
    }
    const o = parsed as Record<string, unknown>;
    return sanitizeWrongBook(o.entries, o.deleted);
  } catch {
    return { entries: [], deleted: {} };
  }
}

/** 只读取有效错题条目（界面展示用） */
export function loadWrongEntries(storage: StorageLike | null = getSafeStorage()): WrongEntry[] {
  return loadWrongBook(storage).entries;
}

function dispatchChanged(): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
}

function saveWrongBook(
  state: WrongBookState,
  storage: StorageLike | null,
  silent: boolean,
): void {
  if (!storage) return;
  try {
    storage.setItem(
      WRONG_BOOK_KEY,
      JSON.stringify({ entries: state.entries.slice(-MAX_ENTRIES), deleted: state.deleted }),
    );
  } catch {
    /* 忽略：存储不可用时不影响练习 */
    return;
  }
  if (!silent) dispatchChanged();
}

/** 用云端 / 导入数据整体替换本地错题本（同步应用时 silent=true，避免同步循环） */
export function replaceWrongBook(
  entries: WrongEntry[],
  deleted: Record<string, number>,
  storage: StorageLike | null = getSafeStorage(),
  options: { silent?: boolean } = {},
): void {
  saveWrongBook(
    { entries: sanitizeWrongEntries(entries), deleted: sanitizeWrongDeleted(deleted) },
    storage,
    options.silent === true,
  );
}

/** 收录一道错题；已存在时只累加错误次数，不产生重复条目 */
export function addWrongEntry(
  question: Question,
  storage: StorageLike | null = getSafeStorage(),
  now: number = Date.now(),
): void {
  const state = loadWrongBook(storage);
  const id = wrongEntryId(question.verb.id, question.form, question.direction);
  delete state.deleted[id];
  const existing = state.entries.find((e) => e.id === id);
  if (existing) {
    existing.wrongCount += 1;
    existing.lastWrongAt = now;
  } else {
    state.entries.push({
      id,
      verbId: question.verb.id,
      form: question.form,
      direction: question.direction,
      kind: question.kind,
      wrongCount: 1,
      lastWrongAt: now,
    });
  }
  saveWrongBook(state, storage, false);
}

/** 用户手动删除一条错题（同时记录墓碑，同步后不会复活） */
export function removeWrongEntry(
  id: string,
  storage: StorageLike | null = getSafeStorage(),
  now: number = Date.now(),
): void {
  const state = loadWrongBook(storage);
  const next = state.entries.filter((e) => e.id !== id);
  if (next.length === state.entries.length) return;
  state.entries = next;
  state.deleted = sanitizeWrongDeleted({ ...state.deleted, [id]: now });
  saveWrongBook(state, storage, false);
}

/** 清除本机全部错题（设置页「清除数据」使用） */
export function clearWrongBook(storage: StorageLike | null = getSafeStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(WRONG_BOOK_KEY);
  } catch {
    /* 忽略 */
  }
  dispatchChanged();
}
