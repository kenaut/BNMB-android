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

/**
 * 批量读取章节详情：一次读缓存、并发拉取缺失章节、只写一次缓存。
 * 顺序与入参一致；网络失败时若该章节有缓存则回退缓存。
 */
export async function loadGrammarSets(
  setIds: string[],
  force = false,
): Promise<GrammarSetResult[]> {
  const cache = loadGrammarCache();
  const results: Array<GrammarSetResult | null> = new Array(setIds.length).fill(null);
  const missing: Array<{ index: number; id: string }> = [];

  setIds.forEach((id, index) => {
    const summary = findChapter(cache.books, id);
    const cached = cache.details[id];
    if (!force && cached && summary && cached.version === summary.version) {
      results[index] = { detail: detailFromCache(summary, cached.questions), fromCache: true };
    } else {
      missing.push({ index, id });
    }
  });

  if (missing.length === 0) return results as GrammarSetResult[];

  const fetched = await Promise.all(
    missing.map(async ({ index, id }) => {
      const summary = findChapter(cache.books, id);
      const cached = cache.details[id];
      try {
        const detail = await getGrammarSet(id);
        return { index, result: { detail, fromCache: false } as GrammarSetResult };
      } catch (err) {
        if (cached && summary) {
          return {
            index,
            result: { detail: detailFromCache(summary, cached.questions), fromCache: true } as GrammarSetResult,
          };
        }
        throw err;
      }
    }),
  );

  const latest = loadGrammarCache();
  let changed = false;
  for (const { result } of fetched) {
    if (result.fromCache) continue;
    latest.details[result.detail.set.id] = {
      version: result.detail.set.version,
      fetchedAt: Date.now(),
      questions: result.detail.questions,
    };
    changed = true;
  }
  if (changed) saveGrammarCache(latest);

  for (const { index, result } of fetched) results[index] = result;
  return results as GrammarSetResult[];
}

/** 读取单个章节详情：版本一致时用缓存，否则拉取并覆盖；失败回退缓存 */
export async function loadGrammarSet(setId: string, force = false): Promise<GrammarSetResult> {
  const [result] = await loadGrammarSets([setId], force);
  return result;
}
