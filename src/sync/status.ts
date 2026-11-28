/** 云同步状态及其展示文案（统一来源，主页徽章与设置页共用） */
export type SyncStatus =
  | "idle"
  | "syncing"
  | "synced"
  | "offline"
  | "error"
  | "needs-confirm"
  | "needs-login";

export const SYNC_STATUS_TEXT: Record<SyncStatus, string> = {
  idle: "未同步",
  syncing: "正在同步",
  synced: "已同步",
  offline: "云端离线，数据已保存在本机",
  error: "同步失败",
  "needs-confirm": "等待确认",
  "needs-login": "云端登录已失效，请重新登录后同步",
};

export function syncStatusLabel(status: SyncStatus): string {
  return SYNC_STATUS_TEXT[status];
}
