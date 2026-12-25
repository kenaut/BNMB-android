/**
 * 统一持久化入口：所有 localStorage 读写都经过本模块，
 * 组件不直接触碰 localStorage。存储不可用时静默降级（应用照常运行，只是不保存）。
 */
import {
  createDefaultProgress,
  sanitizeProgress,
  PROGRESS_VERSION,
  type UserProgress,
} from "./progress";
import type { GrammarCurrentBook } from "./grammarCurrentBook";
import type { WrongBookState } from "./wrongbook";

export const STORAGE_KEY = "bnmb-progress";

/** 同步元数据 key：记录设置修改时间与最近一次同步时间 */
export const SYNC_META_KEY = "bnmb-sync-meta";

/** 本地数据变更事件（云同步引擎监听；同步应用远端数据时不派发） */
export const PROGRESS_CHANGED_EVENT = "bnmb:progress-changed";

/** 云同步已把远端设置写入本地后派发（界面据此刷新设置展示，不再触发上传） */
export const SETTINGS_APPLIED_EVENT = "bnmb:settings-applied";

export interface SyncMeta {
  /** 设置类数据最后修改时间（毫秒），用于跨设备后写优先 */
  settingsUpdatedAt: number;
  /** 上次成功同步时间（毫秒），0 表示从未同步 */
  lastSyncedAt: number;
  /** 本机设备标识（首次同步时生成），用于服务端按设备计算增量 */
  deviceId: string;
  /** 本机数据最近归属的账号 id；null 表示尚未绑定账号（匿名数据） */
  ownerUserId: string | null;
  /** 归属账号的用户名，仅用于账号切换提示 */
  ownerUsername: string | null;
}

/** 生成设备标识：优先使用 crypto.randomUUID，不可用时回退到随机串 */
export function createDeviceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `dev_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

export function loadSyncMeta(storage: StorageLike | null = getSafeStorage()): SyncMeta {
  const fallback: SyncMeta = {
    settingsUpdatedAt: 0,
    lastSyncedAt: 0,
    deviceId: "",
    ownerUserId: null,
    ownerUsername: null,
  };
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(SYNC_META_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return fallback;
    const o = parsed as Record<string, unknown>;
    return {
      settingsUpdatedAt:
        typeof o.settingsUpdatedAt === "number" && Number.isFinite(o.settingsUpdatedAt)
          ? o.settingsUpdatedAt
          : 0,
      lastSyncedAt:
        typeof o.lastSyncedAt === "number" && Number.isFinite(o.lastSyncedAt)
          ? o.lastSyncedAt
          : 0,
      deviceId: typeof o.deviceId === "string" ? o.deviceId : "",
      ownerUserId: typeof o.ownerUserId === "string" ? o.ownerUserId : null,
      ownerUsername: typeof o.ownerUsername === "string" ? o.ownerUsername : null,
    };
  } catch {
    return fallback;
  }
}

export function saveSyncMeta(
  meta: SyncMeta,
  storage: StorageLike | null = getSafeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    /* 忽略 */
  }
}

/** 与 localStorage 同形的最小接口，测试可注入内存实现 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 探测 localStorage 是否可用（隐私模式 / 禁用时不报错） */
export function getSafeStorage(): StorageLike | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const probe = "__bnmb_probe__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * 读取学习进度。四种异常一律返回默认数据：
 * 1. 没有存档  2. JSON 损坏  3. 字段缺失（补默认值）  4. version 不兼容
 */
export function loadProgress(storage: StorageLike | null = getSafeStorage()): UserProgress {
  if (!storage) return createDefaultProgress();
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return createDefaultProgress();
  }
  if (!raw) return createDefaultProgress();
  try {
    const sanitized = sanitizeProgress(JSON.parse(raw));
    return sanitized ?? createDefaultProgress();
  } catch {
    return createDefaultProgress();
  }
}

export interface SaveProgressOptions {
  /** 是否刷新设置的修改时间（同步应用远端数据时应为 false） */
  touchSync?: boolean;
  /** 是否派发本地变更事件（同步应用远端数据时应为 true，避免循环同步） */
  silent?: boolean;
}

function dispatchProgressChanged(): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
  window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
}

/** 设置类字段签名：只有这些字段变化时才更新设置的同步时间戳 */
function settingsSignature(progress: UserProgress): string {
  return JSON.stringify({
    profile: progress.profile,
    preferences: progress.preferences,
    practiceMode: progress.practiceMode ?? null,
    theme: progress.theme,
    soundVolume: progress.soundVolume,
  });
}

/** 保存进度；存储不可用时返回 false（不抛异常） */
export function saveProgress(
  progress: UserProgress,
  storage: StorageLike | null = getSafeStorage(),
  options: SaveProgressOptions = {},
): boolean {
  if (!storage) return false;
  // 仅当设置类字段真正变化时才刷新时间戳，避免每次练习都让设置「后写优先」
  const settingsChanged =
    options.touchSync === false
      ? false
      : settingsSignature(loadProgress(storage)) !== settingsSignature(progress);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    return false;
  }
  if (settingsChanged) {
    const meta = loadSyncMeta(storage);
    saveSyncMeta({ ...meta, settingsUpdatedAt: Date.now() }, storage);
  }
  if (options.silent !== true) dispatchProgressChanged();
  return true;
}

export function clearProgress(storage: StorageLike | null = getSafeStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    /* 忽略 */
  }
}

// ---------- 导入 / 导出 ----------

export type ImportResult =
  | {
      ok: true;
      progress: UserProgress;
      /** 备份中的错题本原始字段（旧备份可能没有）；由调用方校验后写入 */
      wrongBook?: { entries: unknown; deleted: unknown };
      /** 备份中的形辩分类训练数据（旧备份可能没有）；由调用方校验后写入 */
      classify?: { progress: unknown; wrongBook: unknown; deleted?: unknown };
      /** 备份中的语法活用数据（旧备份可能没有）；由调用方校验后写入 */
      grammar?: { progress: unknown; wrongBook: unknown; deleted?: unknown };
      /** 备份中的当前教材设置（旧备份可能没有） */
      grammarCurrentBook?: unknown;
    }
  | { ok: false; error: string };

/** 解析导入文件内容：验证 JSON、结构、version；失败返回明确错误信息 */
export function parseImport(text: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "文件不是有效的 JSON，请选择正确的备份文件。" };
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: "数据结构不正确：根节点必须是对象。" };
  }
  const version = (parsed as Record<string, unknown>).version;
  if (version !== PROGRESS_VERSION) {
    return {
      ok: false,
      error: `数据版本不兼容：期望 v${PROGRESS_VERSION}，实际为 ${JSON.stringify(version ?? "缺失")}。`,
    };
  }
  // version 已匹配，sanitize 必然成功；缺字段会被补默认值
  const record = parsed as Record<string, unknown>;
  const wrongBook =
    "wrongBook" in record || "wrongBookDeleted" in record
      ? { entries: record.wrongBook, deleted: record.wrongBookDeleted }
      : undefined;
  const classify =
    "classifyProgress" in record ||
    "classifyWrongBook" in record ||
    "classifyWrongBookDeleted" in record
      ? {
          progress: record.classifyProgress,
          wrongBook: record.classifyWrongBook,
          deleted: record.classifyWrongBookDeleted,
        }
      : undefined;
  const grammar =
    "grammarProgress" in record ||
    "grammarWrongBook" in record ||
    "grammarWrongBookDeleted" in record
      ? {
          progress: record.grammarProgress,
          wrongBook: record.grammarWrongBook,
          deleted: record.grammarWrongBookDeleted,
        }
      : undefined;
  return {
    ok: true,
    progress: sanitizeProgress(parsed)!,
    ...(wrongBook ? { wrongBook } : {}),
    ...(classify ? { classify } : {}),
    ...(grammar ? { grammar } : {}),
    ...("grammarCurrentBook" in record ? { grammarCurrentBook: record.grammarCurrentBook } : {}),
  };
}

/** 导出文件名：bnmb-backup-YYYY-MM-DD.json（本地日期） */
export function exportFileName(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `bnmb-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

/** 导出为格式化 JSON 文本；传入错题本 / 分类 / 语法活用 / 当前教材时一并写入备份 */
export function serializeProgress(
  progress: UserProgress,
  wrongBook?: WrongBookState,
  classify?: unknown,
  classifyWrongBook?: unknown,
  grammarProgress?: unknown,
  grammarWrongBook?: unknown,
  classifyDeleted?: unknown,
  grammarDeleted?: unknown,
  grammarCurrentBook?: GrammarCurrentBook | null,
): string {
  const payload: Record<string, unknown> = { ...progress };
  if (wrongBook) {
    payload.wrongBook = wrongBook.entries;
    payload.wrongBookDeleted = wrongBook.deleted;
  }
  if (classify !== undefined) payload.classifyProgress = classify;
  if (classifyWrongBook !== undefined) payload.classifyWrongBook = classifyWrongBook;
  if (classifyDeleted !== undefined) payload.classifyWrongBookDeleted = classifyDeleted;
  if (grammarProgress !== undefined) payload.grammarProgress = grammarProgress;
  if (grammarWrongBook !== undefined) payload.grammarWrongBook = grammarWrongBook;
  if (grammarDeleted !== undefined) payload.grammarWrongBookDeleted = grammarDeleted;
  if (grammarCurrentBook !== undefined) payload.grammarCurrentBook = grammarCurrentBook;
  return JSON.stringify(payload, null, 2);
}
