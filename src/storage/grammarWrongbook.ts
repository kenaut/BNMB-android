/**
 * 语法活用的独立错题本（本地 + 云同步）。
 * 错题按题目快照保存（含解析与注音），因此离线也能重新练习，不依赖题库接口。
 * 删除采用墓碑（deleted）记录删除时间，避免多设备同步后已删除的错题复活。
 */
import type { GrammarQuestion } from "../grammar/types";
import {
  getSafeStorage,
  PROGRESS_CHANGED_EVENT,
  type StorageLike,
} from "./persistence";

export const GRAMMAR_WRONG_BOOK_KEY = "bnmb-grammar-wrongbook";
/** 错题本条目上限，避免本地存储无限增长 */
export const MAX_GRAMMAR_WRONG_ENTRIES = 200;
const MAX_DELETED = 1000;

export interface GrammarWrongEntry {
  /** 题目快照：离线也能重新出题 */
  question: GrammarQuestion;
  /** 所属语法集标题（展示用） */
  setTitle: string;
  wrongCount: number;
  lastWrongAt: number;
}

export interface GrammarWrongBookState {
  entries: GrammarWrongEntry[];
  /** 删除墓碑：题目 id → 删除时间（毫秒） */
  deleted: Record<string, number>;
}

export function grammarWrongEntryId(id: string): string {
  return id;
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

function sanitizeEntry(raw: unknown): GrammarWrongEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Partial<GrammarWrongEntry>;
  const q = item.question as Partial<GrammarQuestion> | undefined;
  if (!q || typeof q.id !== "string" || typeof q.answer !== "string") return null;
  if (typeof q.kind !== "string") return null;
  const choices = Array.isArray(q.choices)
    ? q.choices.filter((c): c is string => typeof c === "string")
    : [];
  const alternatives = Array.isArray(q.alternatives)
    ? q.alternatives.filter((c): c is string => typeof c === "string")
    : [];
  const choicesRuby = Array.isArray(q.choicesRuby)
    ? q.choicesRuby.filter((c): c is string => typeof c === "string")
    : [];
  return {
    question: {
      id: q.id,
      setId: typeof q.setId === "string" ? q.setId : "",
      kind: q.kind as GrammarQuestion["kind"],
      prompt: typeof q.prompt === "string" ? q.prompt : "",
      sentence: typeof q.sentence === "string" ? q.sentence : "",
      verb: typeof q.verb === "string" ? q.verb : "",
      targetForm: typeof q.targetForm === "string" ? q.targetForm : "",
      choices,
      answer: q.answer,
      alternatives,
      ...(typeof q.translation === "string" ? { translation: q.translation } : {}),
      explanation: typeof q.explanation === "string" ? q.explanation : "",
      audioText: typeof q.audioText === "string" ? q.audioText : "",
      sentenceRuby: typeof q.sentenceRuby === "string" ? q.sentenceRuby : "",
      choicesRuby,
      answerRuby: typeof q.answerRuby === "string" ? q.answerRuby : "",
      verbRuby: typeof q.verbRuby === "string" ? q.verbRuby : "",
      sortOrder: typeof q.sortOrder === "number" ? q.sortOrder : 0,
    },
    setTitle: typeof item.setTitle === "string" ? item.setTitle : "",
    wrongCount:
      typeof item.wrongCount === "number" && item.wrongCount > 0 ? Math.floor(item.wrongCount) : 1,
    lastWrongAt: typeof item.lastWrongAt === "number" ? item.lastWrongAt : 0,
  };
}

export function sanitizeGrammarWrongEntries(raw: unknown): GrammarWrongEntry[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, GrammarWrongEntry>();
  for (const item of raw) {
    const entry = sanitizeEntry(item);
    if (!entry) continue;
    const prev = byId.get(entry.question.id);
    if (prev) {
      prev.wrongCount = Math.max(prev.wrongCount, entry.wrongCount);
      prev.lastWrongAt = Math.max(prev.lastWrongAt, entry.lastWrongAt);
    } else {
      byId.set(entry.question.id, entry);
    }
  }
  return [...byId.values()]
    .sort((a, b) => b.lastWrongAt - a.lastWrongAt)
    .slice(0, MAX_GRAMMAR_WRONG_ENTRIES);
}

export function sanitizeGrammarWrongBook(
  entries: unknown,
  deleted: unknown,
): GrammarWrongBookState {
  return {
    entries: sanitizeGrammarWrongEntries(entries),
    deleted: sanitizeDeleted(deleted),
  };
}

/** 读取错题本完整状态；兼容旧版纯数组存档 */
export function loadGrammarWrongBook(
  storage: StorageLike | null = getSafeStorage(),
): GrammarWrongBookState {
  try {
    const raw = storage?.getItem(GRAMMAR_WRONG_BOOK_KEY) ?? null;
    if (!raw) return { entries: [], deleted: {} };
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return { entries: sanitizeGrammarWrongEntries(parsed), deleted: {} };
    }
    if (!parsed || typeof parsed !== "object") return { entries: [], deleted: {} };
    const o = parsed as Record<string, unknown>;
    return sanitizeGrammarWrongBook(o.entries, o.deleted);
  } catch {
    return { entries: [], deleted: {} };
  }
}

/** 只读取有效错题条目（界面展示用） */
export function loadGrammarWrongEntries(
  storage: StorageLike | null = getSafeStorage(),
): GrammarWrongEntry[] {
  return loadGrammarWrongBook(storage).entries;
}

function dispatchChanged(): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
}

function saveWrongBook(
  state: GrammarWrongBookState,
  storage: StorageLike | null,
  silent: boolean,
): void {
  if (!storage) return;
  try {
    storage.setItem(
      GRAMMAR_WRONG_BOOK_KEY,
      JSON.stringify({
        entries: state.entries.slice(0, MAX_GRAMMAR_WRONG_ENTRIES),
        deleted: state.deleted,
      }),
    );
  } catch {
    /* 忽略 */
    return;
  }
  if (!silent) dispatchChanged();
}

/** 用云端 / 导入数据整体替换本地错题本（同步应用时 silent=true，避免同步循环） */
export function replaceGrammarWrongBook(
  entries: unknown,
  deleted: unknown = {},
  storage: StorageLike | null = getSafeStorage(),
  options: { silent?: boolean } = {},
): void {
  saveWrongBook(sanitizeGrammarWrongBook(entries, deleted), storage, options.silent === true);
}

/** 兼容旧调用：只替换有效条目 */
export function saveGrammarWrongEntries(
  entries: GrammarWrongEntry[],
  storage: StorageLike | null = getSafeStorage(),
  options: { silent?: boolean } = {},
): void {
  saveWrongBook(
    { entries: sanitizeGrammarWrongEntries(entries), deleted: loadGrammarWrongBook(storage).deleted },
    storage,
    options.silent === true,
  );
}

/** 答错时收录（按题目 id 去重，重复答错累加次数） */
export function addGrammarWrongEntry(
  question: GrammarQuestion,
  setTitle: string,
  now: number = Date.now(),
): void {
  const state = loadGrammarWrongBook();
  delete state.deleted[question.id];
  const index = state.entries.findIndex((e) => e.question.id === question.id);
  if (index >= 0) {
    const current = state.entries[index];
    state.entries[index] = {
      ...current,
      question,
      setTitle,
      wrongCount: current.wrongCount + 1,
      lastWrongAt: now,
    };
  } else {
    state.entries.unshift({ question, setTitle, wrongCount: 1, lastWrongAt: now });
  }
  saveWrongBook(state, getSafeStorage(), false);
}

/** 用户手动删除一条错题（同时记录墓碑，同步后不会复活） */
export function removeGrammarWrongEntry(questionId: string, now: number = Date.now()): void {
  const state = loadGrammarWrongBook();
  const next = state.entries.filter((e) => e.question.id !== questionId);
  if (next.length === state.entries.length) return;
  state.entries = next;
  state.deleted = sanitizeDeleted({ ...state.deleted, [questionId]: now });
  saveWrongBook(state, getSafeStorage(), false);
}

export function clearGrammarWrongBook(
  storage: StorageLike | null = getSafeStorage(),
): void {
  try {
    storage?.removeItem(GRAMMAR_WRONG_BOOK_KEY);
  } catch {
    /* 忽略 */
  }
  dispatchChanged();
}
