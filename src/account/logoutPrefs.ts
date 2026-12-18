/**
 * 退出登录时的本机数据处理偏好。
 * 默认不保留：退出云端账号后清除本机账号数据，避免下一个账号看到上一个账号的数据。
 */
import { getSafeStorage, type StorageLike } from "../storage/persistence";

export const KEEP_DATA_ON_LOGOUT_KEY = "bnmb-keep-data-on-logout";

export function loadKeepDataOnLogout(storage: StorageLike | null = getSafeStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(KEEP_DATA_ON_LOGOUT_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveKeepDataOnLogout(
  keep: boolean,
  storage: StorageLike | null = getSafeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(KEEP_DATA_ON_LOGOUT_KEY, keep ? "1" : "0");
  } catch {
    /* 忽略存储异常 */
  }
}
