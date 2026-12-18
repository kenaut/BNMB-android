/**
 * 版本更新的原生桥：后台检查、缓存安装包、缓存信息与偏好同步都在安卓壳完成。
 * 浏览器环境没有原生桥时全部降级为不可用，不影响网页端运行。
 */
import { loadUpdateConfig, type UpdateConfig } from "./config";

/** 原生侧缓存的更新信息（与 UpdateManager 的 JSON 字段保持一致） */
export interface UpdateState {
  available: boolean;
  latestVersion?: string;
  changelog?: string;
  apkName?: string;
  size?: number;
  source?: string;
  /** 安装包已缓存到本地，可直接安装 */
  cached: boolean;
}
interface UpdateBridge {
  checkUpdate?: (mirror?: string) => void;
  checkInBackground?: () => void;
  downloadUpdate?: (url: string, apkName: string, sha256: string) => void;
  installCachedUpdate?: () => void;
  getUpdateState?: () => string;
  setUpdatePrefs?: (json: string) => void;
}

declare global {
  interface Window {
    BNMBUpdater?: UpdateBridge;
    __bnmbUpdateAvailable?: (json: string) => void;
    __bnmbInstallResult?: (json: string) => void;
  }
}

function bridge(): UpdateBridge | undefined {
  return (window as unknown as { BNMBUpdater?: UpdateBridge }).BNMBUpdater;
}

/** 是否运行在带更新能力的原生壳中 */
export function hasUpdateBridge(): boolean {
  return Boolean(bridge()?.checkUpdate);
}

/** 把更新偏好同步给原生（镜像 / 是否推送通知 / 忽略的版本） */
export function syncUpdatePrefs(config: UpdateConfig = loadUpdateConfig()): void {
  const native = bridge();
  if (!native?.setUpdatePrefs) return;
  try {
    native.setUpdatePrefs(
      JSON.stringify({
        mirror: config.mirror,
        notify: config.notify,
        ignoreVersion: config.ignoreVersion,
      }),
    );
  } catch {
    /* 旧版壳没有该桥，忽略 */
  }
}

function parseState(raw: string | undefined | null): UpdateState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<UpdateState> & { apkSize?: number };
    if (!parsed || typeof parsed !== "object") return null;
    // 检查结果用 apkSize 字段，缓存状态用 size 字段，两者都兼容，避免缓存大小显示为空
    const size = parsed.size ?? parsed.apkSize;
    return {
      available: Boolean(parsed.available),
      latestVersion: parsed.latestVersion,
      changelog: parsed.changelog,
      apkName: parsed.apkName,
      size: typeof size === "number" && size > 0 ? size : undefined,
      source: parsed.source,
      cached: Boolean(parsed.cached),
    };
  } catch {
    return null;
  }
}

/** 读取原生缓存的更新状态；不可用时返回 null */
export function readUpdateState(): UpdateState | null {
  const native = bridge();
  if (!native?.getUpdateState) return null;
  try {
    return parseState(native.getUpdateState());
  } catch {
    return null;
  }
}

/** 后台发现更新时的订阅（原生回调只注册一次，多个页面共享） */
const availableListeners = new Set<(state: UpdateState) => void>();
let handlerInstalled = false;

function ensureHandler(): void {
  if (handlerInstalled || typeof window === "undefined") return;
  handlerInstalled = true;
  window.__bnmbUpdateAvailable = (json: string) => {
    const state = parseState(json);
    if (!state?.available) return;
    availableListeners.forEach((listener) => {
      try {
        listener(state);
      } catch {
        /* 单个监听异常不影响其它页面 */
      }
    });
  };
}

export function subscribeUpdateAvailable(
  listener: (state: UpdateState) => void,
): () => void {
  ensureHandler();
  availableListeners.add(listener);
  return () => {
    availableListeners.delete(listener);
  };
}

/** 启动后台检查：原生完成检查（含缓存与通知）后回调 __bnmbUpdateAvailable */
export function startBackgroundUpdateCheck(): void {
  const native = bridge();
  if (!native?.checkInBackground) return;
  try {
    native.checkInBackground();
  } catch {
    /* 忽略 */
  }
}

/** 手动检查指定镜像（auto / github / gitee） */
export function checkUpdate(mirror: string): void {
  const native = bridge();
  if (!native?.checkUpdate) return;
  try {
    native.checkUpdate(mirror);
  } catch {
    /* 忽略 */
  }
}

/** 安装已缓存的安装包；返回 false 表示没有可用缓存或原生壳不支持 */
export function installCachedUpdate(): boolean {
  const native = bridge();
  if (!native?.installCachedUpdate) return false;
  try {
    native.installCachedUpdate();
    return true;
  } catch {
    return false;
  }
}
