import { getSafeStorage, type StorageLike } from "../storage/persistence";

/** 云端身份缓存键（仅用于离线显示身份，不能作为认证凭证） */
export const IDENTITY_CACHE_KEY = "bnmb-cloud-identity";

/** 最近一次成功登录 / 校验后缓存的云端身份 */
export interface CachedIdentity {
  userId: string;
  username: string;
  nickname?: string;
  avatar?: string;
  lastVerifiedAt: number;
}

/**
 * 保存云端身份缓存。
 * 只写入白名单字段，绝不包含密码、Session Token、Cookie 或 TTS API Key。
 */
export function saveIdentityCache(
  identity: CachedIdentity,
  storage: StorageLike | null = getSafeStorage(),
): void {
  if (!storage) return;
  const safe: CachedIdentity = {
    userId: identity.userId,
    username: identity.username,
    lastVerifiedAt: identity.lastVerifiedAt,
  };
  if (identity.nickname) safe.nickname = identity.nickname.slice(0, 24);
  if (identity.avatar) safe.avatar = identity.avatar;
  try {
    storage.setItem(IDENTITY_CACHE_KEY, JSON.stringify(safe));
  } catch {
    // 存储不可用时忽略：缓存仅用于离线展示，不影响练习
  }
}

/** 读取并校验身份缓存；损坏或字段非法时视为不存在 */
export function loadIdentityCache(
  storage: StorageLike | null = getSafeStorage(),
): CachedIdentity | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(IDENTITY_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const { userId, username, nickname, avatar, lastVerifiedAt } = parsed;
    if (typeof userId !== "string" || userId.length === 0) return null;
    if (typeof username !== "string" || username.length === 0) return null;
    if (typeof lastVerifiedAt !== "number" || !Number.isFinite(lastVerifiedAt)) return null;
    const identity: CachedIdentity = {
      userId,
      username,
      lastVerifiedAt: Math.max(0, lastVerifiedAt),
    };
    if (typeof nickname === "string" && nickname.length > 0) identity.nickname = nickname.slice(0, 24);
    if (typeof avatar === "string" && avatar.length > 0) identity.avatar = avatar;
    return identity;
  } catch {
    return null;
  }
}

/** 主动退出登录时清除身份缓存 */
export function clearIdentityCache(storage: StorageLike | null = getSafeStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(IDENTITY_CACHE_KEY);
  } catch {
    // 忽略
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
