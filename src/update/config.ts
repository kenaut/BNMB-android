/**
 * 版本更新的本地偏好：镜像选择、忽略的版本、更新推送通知开关。
 * 配置保存在 localStorage，由 update/native.ts 同步给安卓壳，
 * 让原生后台检查与系统通知使用相同的设置。
 */
import { getSafeStorage, type StorageLike } from "../storage/persistence";

/** auto = 双源自动取较高版本；其余为指定镜像优先 */
export type UpdateMirror = "auto" | "github" | "gitee";

export interface UpdateConfig {
  mirror: UpdateMirror;
  /** 「下次不要提示」勾选后记录的版本号，null 表示不忽略 */
  ignoreVersion: string | null;
  /** 发现新版本时是否发送系统通知（默认开启） */
  notify: boolean;
}

export const UPDATE_CONFIG_KEY = "bnmb-update-config";

export const UPDATE_MIRROR_LABELS: Record<UpdateMirror, string> = {
  auto: "自动",
  github: "GitHub",
  gitee: "Gitee 镜像",
};

export const UPDATE_MIRROR_DESCS: Record<UpdateMirror, string> = {
  auto: "同时检查两个源，取版本更高的一个",
  github: "优先使用 GitHub，失败时回落到 Gitee",
  gitee: "优先使用 Gitee 镜像，失败时回落到 GitHub",
};

const DEFAULT_CONFIG: UpdateConfig = { mirror: "auto", ignoreVersion: null, notify: true };

export function loadUpdateConfig(
  storage: StorageLike | null = getSafeStorage(),
): UpdateConfig {
  if (!storage) return { ...DEFAULT_CONFIG };
  try {
    const raw = storage.getItem(UPDATE_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return { ...DEFAULT_CONFIG };
    const record = parsed as Record<string, unknown>;
    const mirror: UpdateMirror =
      record.mirror === "github" || record.mirror === "gitee" ? record.mirror : "auto";
    const ignoreVersion =
      typeof record.ignoreVersion === "string" && record.ignoreVersion.trim()
        ? record.ignoreVersion.trim()
        : null;
    const notify = record.notify !== false;
    return { mirror, ignoreVersion, notify };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveUpdateConfig(
  config: UpdateConfig,
  storage: StorageLike | null = getSafeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      UPDATE_CONFIG_KEY,
      JSON.stringify({
        mirror: config.mirror,
        ignoreVersion: config.ignoreVersion,
        notify: config.notify,
      }),
    );
  } catch {
    /* 存储不可用时静默降级 */
  }
}
