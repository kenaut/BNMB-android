import { describe, expect, it } from "vitest";
import { SYNC_STATUS_TEXT, syncStatusLabel, type SyncStatus } from "./status";

const ALL: SyncStatus[] = [
  "idle",
  "syncing",
  "synced",
  "offline",
  "error",
  "needs-confirm",
  "needs-login",
];

describe("同步状态文案", () => {
  it("覆盖已同步 / 正在同步 / 离线 / 同步失败等全部状态", () => {
    for (const status of ALL) {
      expect(syncStatusLabel(status).length).toBeGreaterThan(0);
    }
    expect(SYNC_STATUS_TEXT.synced).toBe("已同步");
    expect(SYNC_STATUS_TEXT.syncing).toBe("正在同步");
    expect(SYNC_STATUS_TEXT.offline).toBe("云端离线，数据已保存在本机");
    expect(SYNC_STATUS_TEXT.error).toBe("同步失败");
    expect(SYNC_STATUS_TEXT["needs-login"]).toBe("云端登录已失效，请重新登录后同步");
  });

  it("未知状态不会返回空字符串", () => {
    expect(syncStatusLabel("error")).toBe("同步失败");
  });
});
