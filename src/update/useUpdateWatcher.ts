/**
 * 后台更新监听：启动时读取原生缓存的更新状态并触发一次后台检查，
 * 发现新版本时提供给界面展示弹窗与「发现新版本」标记。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  loadUpdateConfig,
  saveUpdateConfig,
  type UpdateConfig,
} from "./config";
import {
  readUpdateState,
  startBackgroundUpdateCheck,
  subscribeUpdateAvailable,
  syncUpdatePrefs,
  type UpdateState,
} from "./native";

export interface UpdateWatcher {
  /** 有更新时始终存在（用于设置入口的「发现新版本」标记） */
  available: UpdateState | null;
  /** 需要弹窗提示的更新；已勾选「下次不要提示」或本次已稍后则为空 */
  prompt: UpdateState | null;
  /** 关闭弹窗。save=true 时把当前版本记为「下次不要提示」 */
  dismissPrompt: (save?: boolean) => void;
  /** 偏好变化（如关闭更新推送）后同步给原生 */
  syncPrefs: () => void;
  config: UpdateConfig;
}

export function useUpdateWatcher(): UpdateWatcher {
  const [config, setConfig] = useState<UpdateConfig>(() => loadUpdateConfig());
  const [available, setAvailable] = useState<UpdateState | null>(null);
  const [prompt, setPrompt] = useState<UpdateState | null>(null);
  /** 本次运行中用户点了「稍后」，同一版本不再重复弹窗 */
  const [postponed, setPostponed] = useState<string | null>(null);
  const postponedRef = useRef<string | null>(null);

  const showIfNeeded = useCallback(
    (state: UpdateState | null, current: UpdateConfig) => {
      if (!state || !state.available) return;
      const version = state.latestVersion ?? "";
      if (!version) return;
      if (current.ignoreVersion === version) return;
      if (postponedRef.current === version) return;
      setPrompt(state);
    },
    [],
  );

  const syncPrefs = useCallback(() => {
    const latest = loadUpdateConfig();
    setConfig(latest);
    syncUpdatePrefs(latest);
  }, []);

  useEffect(() => {
    const current = loadUpdateConfig();
    setConfig(current);
    syncUpdatePrefs(current);

    const cached = readUpdateState();
    if (cached?.available) {
      setAvailable(cached);
      showIfNeeded(cached, current);
    }

    const unsubscribe = subscribeUpdateAvailable((state) => {
      setAvailable(state);
      const latestConfig = loadUpdateConfig();
      setConfig(latestConfig);
      showIfNeeded(state, latestConfig);
    });

    // 启动后台检查放在状态初始化之后，避免回调早于监听注册
    startBackgroundUpdateCheck();

    return () => {
      unsubscribe();
    };
  }, [showIfNeeded]);

  // 从通知栏 / 后台返回应用时重新读取原生状态：点开更新通知后立即看到安装弹窗
  useEffect(() => {
    const refresh = () => {
      const state = readUpdateState();
      if (state?.available) {
        setAvailable(state);
        showIfNeeded(state, loadUpdateConfig());
      }
      // 回到前台时顺带补一次后台检查（原生按 6 小时间隔节流）
      startBackgroundUpdateCheck();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [showIfNeeded]);

  useEffect(() => {
    postponedRef.current = postponed;
  }, [postponed]);

  const dismissPrompt = useCallback(
    (save = false) => {
      if (save && prompt?.latestVersion) {
        const next: UpdateConfig = { ...loadUpdateConfig(), ignoreVersion: prompt.latestVersion };
        saveUpdateConfig(next);
        setConfig(next);
        syncUpdatePrefs(next);
      } else if (prompt?.latestVersion) {
        setPostponed(prompt.latestVersion);
      }
      setPrompt(null);
    },
    [prompt],
  );

  /** 「稍后」后如果后台再次回调同一版本，不要再次弹窗 */
  useEffect(() => {
    if (prompt && postponed && prompt.latestVersion === postponed) {
      setPrompt(null);
    }
  }, [prompt, postponed]);

  return { available, prompt, dismissPrompt, syncPrefs, config };
}
