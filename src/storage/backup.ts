/**
 * 备份导入的写入逻辑：把 parseImport 的解析结果写回本机。
 * 数据管理页与登录页的「导入本地账号配置文件」共用，避免两处写入规则不一致。
 */
import {
  saveClassifyProgress,
  sanitizeClassifyProgress,
} from "./classifyProgress";
import {
  replaceClassifyWrongBook,
} from "./classifyWrongbook";
import {
  clearCurrentBook,
  sanitizeCurrentBook,
  saveCurrentBook,
} from "./grammarCurrentBook";
import {
  saveGrammarProgress,
  sanitizeGrammarProgress,
} from "./grammarProgress";
import {
  replaceGrammarWrongBook,
} from "./grammarWrongbook";
import {
  getSafeStorage,
  saveProgress,
  type ImportResult,
  type StorageLike,
} from "./persistence";
import { replaceWrongBook, sanitizeWrongBook } from "./wrongbook";

/** 已通过解析与校验的备份内容 */
export type BackupPayload = Extract<ImportResult, { ok: true }>;

/**
 * 把备份写入本机（覆盖当前学习数据）。
 * 返回 false 表示浏览器无法写入本地存储。
 * 备份中没有错题本 / 形辩数据时，保留本机现有对应内容。
 */
export function applyBackup(
  payload: BackupPayload,
  storage: StorageLike | null = getSafeStorage(),
): boolean {
  if (!saveProgress(payload.progress, storage)) return false;
  if (payload.wrongBook) {
    const wrongBook = sanitizeWrongBook(payload.wrongBook.entries, payload.wrongBook.deleted);
    replaceWrongBook(wrongBook.entries, wrongBook.deleted, storage);
  }
  if (payload.classify) {
    saveClassifyProgress(sanitizeClassifyProgress(payload.classify.progress), storage);
    replaceClassifyWrongBook(payload.classify.wrongBook, payload.classify.deleted, storage);
  }
  if (payload.grammar) {
    saveGrammarProgress(sanitizeGrammarProgress(payload.grammar.progress), storage);
    replaceGrammarWrongBook(payload.grammar.wrongBook, payload.grammar.deleted, storage);
  }
  if (payload.grammarCurrentBook !== undefined) {
    const current = sanitizeCurrentBook(payload.grammarCurrentBook);
    if (current) saveCurrentBook(current, storage);
    else clearCurrentBook(storage);
  }
  return true;
}
