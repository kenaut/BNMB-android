/**
 * 通知与提醒的原生桥：把提醒配置与当前连胜状态同步给安卓壳，
 * 由原生 AlarmManager 在设定时间发出系统通知。浏览器环境自动跳过。
 */
import { loadProgress } from "../storage/persistence";
import {
  loadReminderConfig,
  SMART_REMINDER_TIME,
  type ReminderConfig,
} from "./config";

export type NotificationPermissionState = "granted" | "denied" | "unsupported";

interface ReminderBridge {
  setReminderConfig?: (json: string) => void;
  getNotificationPermission?: () => string;
  requestNotificationPermission?: () => void;
  openNotificationSettings?: () => void;
  sendTestReminder?: () => void;
}

function bridge(): ReminderBridge | undefined {
  return (window as unknown as { BNMBNative?: ReminderBridge }).BNMBNative;
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;

/** 立刻同步一次当前配置与连胜状态给原生（含防抖，避免练习过程中频繁写预置） */
export function syncReminderToNative(config?: ReminderConfig): void {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    const native = bridge();
    if (!native?.setReminderConfig) return;
    const current = config ?? loadReminderConfig();
    const { streak } = loadProgress();
    native.setReminderConfig(
      JSON.stringify({
        mode: current.mode,
        times: current.mode === "custom" ? current.times : [],
        smartTime: SMART_REMINDER_TIME,
        streak: streak.current,
        longest: streak.longest,
        lastStudyDate: streak.lastStudyDate,
      }),
    );
  }, 300);
}

export function getNotificationPermission(): NotificationPermissionState {
  const native = bridge();
  if (!native?.getNotificationPermission) return "unsupported";
  try {
    return native.getNotificationPermission() === "granted" ? "granted" : "denied";
  } catch {
    return "unsupported";
  }
}

export function requestNotificationPermission(): void {
  const native = bridge();
  if (!native?.requestNotificationPermission) return;
  try {
    native.requestNotificationPermission();
  } catch {
    /* 旧版壳无此能力，忽略 */
  }
}

export function openNotificationSettings(): void {
  const native = bridge();
  if (!native?.openNotificationSettings) return;
  try {
    native.openNotificationSettings();
  } catch {
    /* 忽略 */
  }
}

/** 发送一条测试通知；浏览器或旧版壳返回 false */
export function sendTestReminder(): boolean {
  const native = bridge();
  if (!native?.sendTestReminder) return false;
  try {
    native.sendTestReminder();
    return true;
  } catch {
    return false;
  }
}
