/**
 * 语法活用的独立错题本。
 * 错题按题目快照保存（含解析），因此离线也能重新练习，不依赖题库接口。
 */
import type { GrammarQuestion } from "../grammar/types";
import { getSafeStorage, type StorageLike } from "./persistence";

export const GRAMMAR_WRONG_BOOK_KEY = "bnmb-grammar-wrongbook";
/** 错题本条目上限，避免本地存储无限增长 */
export const MAX_GRAMMAR_WRONG_ENTRIES = 200;

export interface GrammarWrongEntry {
  /** 题目快照：离线也能重新出题 */
  question: GrammarQuestion;
  /** 所属语法集标题（展示用） */
  setTitle: string;
  wrongCount: number;
  lastWrongAt: number;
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
      explanation: typeof q.explanation === "string" ? q.explanation : "",
      audioText: typeof q.audioText === "string" ? q.audioText : "",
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
  return raw
    .map(sanitizeEntry)
    .filter((e): e is GrammarWrongEntry => e !== null)
    .slice(0, MAX_GRAMMAR_WRONG_ENTRIES);
}

export function loadGrammarWrongEntries(
  storage: StorageLike | null = getSafeStorage(),
): GrammarWrongEntry[] {
  try {
    const raw = storage?.getItem(GRAMMAR_WRONG_BOOK_KEY) ?? null;
    return raw ? sanitizeGrammarWrongEntries(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveGrammarWrongEntries(
  entries: GrammarWrongEntry[],
  storage: StorageLike | null = getSafeStorage(),
): void {
  try {
    storage?.setItem(GRAMMAR_WRONG_BOOK_KEY, JSON.stringify(entries));
  } catch {
    /* 忽略 */
  }
}

/** 答错时收录（按题目 id 去重，重复答错累加次数） */
export function addGrammarWrongEntry(
  question: GrammarQuestion,
  setTitle: string,
  now: number = Date.now(),
): void {
  const entries = loadGrammarWrongEntries();
  const index = entries.findIndex((e) => e.question.id === question.id);
  if (index >= 0) {
    const current = entries[index];
    entries[index] = {
      ...current,
      question,
      setTitle,
      wrongCount: current.wrongCount + 1,
      lastWrongAt: now,
    };
  } else {
    entries.unshift({ question, setTitle, wrongCount: 1, lastWrongAt: now });
  }
  saveGrammarWrongEntries(entries.slice(0, MAX_GRAMMAR_WRONG_ENTRIES));
}

export function removeGrammarWrongEntry(questionId: string): void {
  saveGrammarWrongEntries(
    loadGrammarWrongEntries().filter((e) => e.question.id !== questionId),
  );
}

export function clearGrammarWrongBook(
  storage: StorageLike | null = getSafeStorage(),
): void {
  try {
    storage?.removeItem(GRAMMAR_WRONG_BOOK_KEY);
  } catch {
    /* 忽略 */
  }
}
