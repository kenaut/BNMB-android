/**
 * 账户模式（本地 / 云端）与首次进入门禁的纯逻辑。
 *
 * - 未选择任何模式且没有有效会话 → 账户选择页
 * - 已选择本地模式 → 直接进入主页（不触发云端同步）
 * - 存在有效云端会话 → 直接进入主页（云端模式）
 */
import type { AuthSessionState } from "../auth/sessionState";
import { getSafeStorage, type StorageLike } from "../storage/persistence";

export type AccountMode = "local" | "cloud";
/**
 * 统一账户类型。
 * - cloud-offline：此前登录过、本机有可信身份缓存，但当前网络不可用
 * - cloud-expired：服务端明确返回 401，需要重新登录（仍保留本地数据与身份缓存）
 */
export type AccountType =
  | "local"
  | "cloud"
  | "cloud-offline"
  | "cloud-expired"
  | "undecided";
export type EntryView = "loading" | "chooser" | "main";

export const ACCOUNT_MODE_KEY = "bnmb-account-mode";

export function loadAccountMode(storage: StorageLike | null = getSafeStorage()): AccountMode | null {
  if (!storage) return null;
  try {
    const value = storage.getItem(ACCOUNT_MODE_KEY);
    return value === "local" || value === "cloud" ? value : null;
  } catch {
    return null;
  }
}

export function saveAccountMode(
  mode: AccountMode,
  storage: StorageLike | null = getSafeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(ACCOUNT_MODE_KEY, mode);
  } catch {
    /* 忽略存储异常 */
  }
}

export function clearAccountMode(storage: StorageLike | null = getSafeStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(ACCOUNT_MODE_KEY);
  } catch {
    /* 忽略存储异常 */
  }
}

/** 首次进入时展示哪个视图 */
export function resolveEntry(input: {
  authReady: boolean;
  hasUser: boolean;
  mode: AccountMode | null;
  session?: AuthSessionState;
  hasCachedIdentity?: boolean;
}): EntryView {
  if (!input.authReady) return "loading";
  if (input.mode === "local") return "main";
  if (input.hasUser) return "main";
  // 此前登录过、身份缓存可信：离线或会话失效时仍进入主页，不重新询问
  if (input.hasCachedIdentity && (input.session === "offline" || input.session === "expired")) {
    return "main";
  }
  return "chooser";
}

/** 统一账户类型：不能只根据是否有昵称判断 */
export function resolveAccountType(input: {
  hasUser: boolean;
  mode: AccountMode | null;
  session?: AuthSessionState;
  hasCachedIdentity?: boolean;
}): AccountType {
  if (input.mode === "local") return "local";
  if (input.hasUser) return "cloud";
  if (!input.hasCachedIdentity) return "undecided";
  if (input.session === "offline") return "cloud-offline";
  if (input.session === "expired") return "cloud-expired";
  return "undecided";
}

/** 只有云端在线模式才允许自动同步 */
export function shouldCloudSync(type: AccountType): boolean {
  return type === "cloud";
}

export function accountDisplayName(type: AccountType): string {
  if (type === "local") return "本地用户";
  if (type === "undecided") return "未选择账户";
  return "BNMB Cloudflare User";
}
