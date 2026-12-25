/**
 * 语法书架本地缓存：用户打开过的书与章节保存到本机，
 * 断网或 Worker 不可用时仍可继续练习；版本变化时自动覆盖。
 */
import type { GrammarBook, GrammarQuestion, GrammarSetSummary } from "./types";

export const GRAMMAR_CACHE_KEY = "bnmb-grammar-cache";
/** 书架默认缓存时间：24 小时（过期后刷新，不影响离线使用） */
export const GRAMMAR_LIST_TTL_MS = 24 * 60 * 60 * 1000;

export interface GrammarCachedDetail {
  version: number;
  fetchedAt: number;
  questions: GrammarQuestion[];
}

export interface GrammarCache {
  books: GrammarBook[];
  booksFetchedAt: number;
  /** 章节详情缓存：key 为章节（语法集）id */
  details: Record<string, GrammarCachedDetail>;
}

export function emptyGrammarCache(): GrammarCache {
  return { books: [], booksFetchedAt: 0, details: {} };
}

function toArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function sanitizeChapter(raw: unknown): GrammarSetSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Partial<GrammarSetSummary>;
  if (typeof item.id !== "string" || item.id === "") return null;
  return {
    id: item.id,
    ...(typeof item.bookId === "string" ? { bookId: item.bookId } : {}),
    level: typeof item.level === "string" ? item.level : "N5",
    title: typeof item.title === "string" ? item.title : item.id,
    summary: typeof item.summary === "string" ? item.summary : "",
    sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : 0,
    free: item.free !== false,
    version: typeof item.version === "number" ? item.version : 1,
    updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : 0,
    questionCount: typeof item.questionCount === "number" ? item.questionCount : 0,
  };
}

function sanitizeBook(raw: unknown): GrammarBook | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Partial<GrammarBook>;
  if (typeof item.id !== "string" || item.id === "") return null;
  const chapters = toArray<unknown>(item.chapters)
    .map(sanitizeChapter)
    .filter((c): c is GrammarSetSummary => c !== null);
  return {
    id: item.id,
    title: typeof item.title === "string" ? item.title : item.id,
    level: typeof item.level === "string" ? item.level : "N5",
    description: typeof item.description === "string" ? item.description : "",
    sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : 0,
    free: item.free !== false,
    version: typeof item.version === "number" ? item.version : 1,
    updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : 0,
    chapterCount: typeof item.chapterCount === "number" ? item.chapterCount : chapters.length,
    questionCount:
      typeof item.questionCount === "number"
        ? item.questionCount
        : chapters.reduce((sum, c) => sum + c.questionCount, 0),
    chapters,
  };
}

function sanitizeQuestion(raw: unknown): GrammarQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Partial<GrammarQuestion>;
  if (typeof item.id !== "string" || typeof item.answer !== "string") return null;
  if (typeof item.kind !== "string") return null;
  return {
    id: item.id,
    setId: typeof item.setId === "string" ? item.setId : "",
    kind: item.kind as GrammarQuestion["kind"],
    prompt: typeof item.prompt === "string" ? item.prompt : "",
    sentence: typeof item.sentence === "string" ? item.sentence : "",
    verb: typeof item.verb === "string" ? item.verb : "",
    targetForm: typeof item.targetForm === "string" ? item.targetForm : "",
    choices: toArray<string>(item.choices).filter((v) => typeof v === "string"),
    answer: item.answer,
    alternatives: toArray<string>(item.alternatives).filter((v) => typeof v === "string"),
    ...(typeof item.translation === "string" ? { translation: item.translation } : {}),
    explanation: typeof item.explanation === "string" ? item.explanation : "",
    audioText: typeof item.audioText === "string" ? item.audioText : "",
    // 振假名数据（旧缓存没有这些字段，保留可选）
    ...(typeof item.sentenceRuby === "string" ? { sentenceRuby: item.sentenceRuby } : {}),
    ...(Array.isArray(item.choicesRuby)
      ? { choicesRuby: toArray<string>(item.choicesRuby).filter((v) => typeof v === "string") }
      : {}),
    ...(typeof item.answerRuby === "string" ? { answerRuby: item.answerRuby } : {}),
    ...(typeof item.verbRuby === "string" ? { verbRuby: item.verbRuby } : {}),
    sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : 0,
  };
}

/** 清理缓存对象，坏数据直接丢弃而不是让整个缓存失效 */
export function sanitizeGrammarCache(raw: unknown): GrammarCache {
  const empty = emptyGrammarCache();
  if (!raw || typeof raw !== "object") return empty;
  const cache = raw as Partial<GrammarCache>;
  const details: Record<string, GrammarCachedDetail> = {};
  for (const [id, value] of Object.entries(cache.details ?? {})) {
    if (!value || typeof value !== "object") continue;
    const detail = value as Partial<GrammarCachedDetail>;
    const questions = toArray<unknown>(detail.questions)
      .map(sanitizeQuestion)
      .filter((q): q is GrammarQuestion => q !== null);
    if (questions.length === 0) continue;
    details[id] = {
      version: typeof detail.version === "number" ? detail.version : 1,
      fetchedAt: typeof detail.fetchedAt === "number" ? detail.fetchedAt : 0,
      questions,
    };
  }
  return {
    books: toArray<unknown>(cache.books)
      .map(sanitizeBook)
      .filter((b): b is GrammarBook => b !== null),
    booksFetchedAt: typeof cache.booksFetchedAt === "number" ? cache.booksFetchedAt : 0,
    details,
  };
}

export function loadGrammarCache(): GrammarCache {
  try {
    const raw = window.localStorage.getItem(GRAMMAR_CACHE_KEY);
    return raw ? sanitizeGrammarCache(JSON.parse(raw)) : emptyGrammarCache();
  } catch {
    return emptyGrammarCache();
  }
}

export function saveGrammarCache(cache: GrammarCache): void {
  try {
    window.localStorage.setItem(GRAMMAR_CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* 存储不可用时忽略，缓存只是加速手段 */
  }
}

export function clearGrammarCache(): void {
  try {
    window.localStorage.removeItem(GRAMMAR_CACHE_KEY);
  } catch {
    /* 忽略 */
  }
}
