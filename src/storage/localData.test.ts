import { describe, expect, it } from "vitest";
import { createDefaultProgress } from "./progress";
import {
  SYNC_META_KEY,
  STORAGE_KEY,
  loadProgress,
  loadSyncMeta,
  saveSyncMeta,
  type StorageLike,
} from "./persistence";
import { CHECKINS_KEY, loadCheckins, saveCheckins } from "./checkins";
import { DEVICE_STATS_KEY } from "./deviceStats";
import { clearLocalAccountData } from "./localData";

function fakeStorage(): StorageLike & { dump(): Map<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => map,
  };
}

describe("clearLocalAccountData", () => {
  it("清除学习数据与同步归属，但保留设备标识", () => {
    const storage = fakeStorage();
    const progress = createDefaultProgress();
    progress.totalQuestions = 42;
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
    saveCheckins(["2026-12-01", "2026-12-02"], storage);
    storage.setItem(DEVICE_STATS_KEY, JSON.stringify({ totalQuestions: 42, xp: 10 }));
    saveSyncMeta(
      {
        settingsUpdatedAt: 111,
        lastSyncedAt: 222,
        deviceId: "dev-1",
        ownerUserId: "user-1",
        ownerUsername: "someone",
      },
      storage,
    );

    clearLocalAccountData(storage);

    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadCheckins(storage)).toEqual([]);
    expect(storage.getItem(DEVICE_STATS_KEY)).toBeNull();
    // 进度回到默认值（不会被删除后残留旧数据）
    expect(loadProgress(storage).totalQuestions).toBe(0);
    const meta = loadSyncMeta(storage);
    expect(meta.deviceId).toBe("dev-1");
    expect(meta.ownerUserId).toBeNull();
    expect(meta.ownerUsername).toBeNull();
    expect(meta.lastSyncedAt).toBe(0);
    expect(storage.getItem(SYNC_META_KEY)).not.toBeNull();
    expect(storage.getItem(CHECKINS_KEY)).toBe("[]");
  });
});
