/**
 * 语法书架加载：优先读本地缓存，必要时向 Worker 拉取并写回缓存。
 * 网络失败时只要有缓存就继续可用（离线练习）。
 */
import { getGrammarSet, getGrammarBooks } from "../api/client";
import { GRAMMAR_LIST_TTL_MS, loadGrammarCache, saveGrammarCache } from "./cache";
import type { GrammarBook, GrammarQuestion, GrammarSetDetail, GrammarSetSummary } from "./types";

export interface GrammarBooksResult {
  books: GrammarBook[];
  /** true 表示数据来自本地缓存（网络失败或仍在有效期内） */
  fromCache: boolean;
}

export interface GrammarSetResult {
  detail: GrammarSetDetail;
  fromCache: boolean;
}

/** 缓存里是否已有该章节的题目 */
export function hasCachedQuestions(setId: string): boolean {
  return Boolean(loadGrammarCache().details[setId]?.questions.length);
}

function detailFromCache(
  summary: GrammarSetSummary,
  questions: GrammarQuestion[],
): GrammarSetDetail {
  return { set: { ...summary, questionCount: questions.length }, questions };
}

/** 在一本书里找出对应章节 */
function findChapter(books: GrammarBook[], setId: string): GrammarSetSummary | undefined {
  for (const book of books) {
    const chapter = book.chapters.find((c) => c.id === setId);
    if (chapter) return chapter;
  }
  return undefined;
}

/** 读取书架：有效期内的缓存直接返回，否则刷新（失败时回退缓存） */
export async function loadGrammarBooks(force = false): Promise<GrammarBooksResult> {
  const cache = loadGrammarCache();
  const fresh = Date.now() - cache.booksFetchedAt < GRAMMAR_LIST_TTL_MS;
  if (!force && fresh && cache.books.length > 0) {
    return { books: cache.books, fromCache: true };
  }
  try {
    const { books } = await getGrammarBooks();
    const latest = loadGrammarCache();
    saveGrammarCache({ ...latest, books, booksFetchedAt: Date.now() });
    return { books, fromCache: false };
  } catch (err) {
    if (cache.books.length > 0) return { books: cache.books, fromCache: true };
    throw err;
  }
}

/** 读取章节详情：版本一致时用缓存，否则拉取并覆盖；失败回退缓存 */
export async function loadGrammarSet(setId: string, force = false): Promise<GrammarSetResult> {
  const cache = loadGrammarCache();
  const summary = findChapter(cache.books, setId);
  const cached = cache.details[setId];
  if (!force && cached && summary && cached.version === summary.version) {
    return { detail: detailFromCache(summary, cached.questions), fromCache: true };
  }
  try {
    const detail = await getGrammarSet(setId);
    const latest = loadGrammarCache();
    latest.details[setId] = {
      version: detail.set.version,
      fetchedAt: Date.now(),
      questions: detail.questions,
    };
    saveGrammarCache(latest);
    return { detail, fromCache: false };
  } catch (err) {
    if (cached && summary) {
      return { detail: detailFromCache(summary, cached.questions), fromCache: true };
    }
    throw err;
  }
}
