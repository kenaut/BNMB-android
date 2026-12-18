/**
 * 清除本机账号数据（退出云端账号 / 删除账号时使用）。
 *
 * 只清理本机 localStorage 中的学习数据与同步元数据，不触碰云端任何数据；
 * TTS 密钥等设备级配置不在此范围。
 */
import { saveCheckins } from "./checkins";
import { clearClassifyProgress } from "./classifyProgress";
import { clearClassifyWrongBook } from "./classifyWrongbook";
import { DEVICE_STATS_KEY } from "./deviceStats";
import { clearCurrentBook } from "./grammarCurrentBook";
import { clearGrammarProgress } from "./grammarProgress";
import { clearGrammarWrongBook } from "./grammarWrongbook";
import { clearGrammarCache } from "../grammar/cache";
import {
  clearProgress,
  getSafeStorage,
  loadSyncMeta,
  saveSyncMeta,
  type StorageLike,
} from "./persistence";
import { clearWrongBook } from "./wrongbook";

export function clearLocalAccountData(storage: StorageLike | null = getSafeStorage()): void {
  clearProgress(storage);
  clearWrongBook(storage);
  clearClassifyProgress(storage);
  clearClassifyWrongBook(storage);
  clearGrammarProgress(storage);
  clearGrammarWrongBook(storage);
  // 当前教材属于本机设置，退出账号时一并清除
  clearCurrentBook(storage);
  // 语法题库是可重新下载的缓存，退出账号时一并清理
  clearGrammarCache();
  saveCheckins([], storage);
  try {
    storage?.removeItem(DEVICE_STATS_KEY);
  } catch {
    /* 忽略存储异常 */
  }
  // 保留设备标识，重置归属账号与同步时间，避免下个账号沿用旧基线
  const meta = loadSyncMeta(storage);
  saveSyncMeta(
    {
      settingsUpdatedAt: 0,
      lastSyncedAt: 0,
      deviceId: meta.deviceId,
      ownerUserId: null,
      ownerUsername: null,
    },
    storage,
  );
}
