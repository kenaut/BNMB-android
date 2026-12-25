import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getSync, putSync } from "../api/client";
import { useAccount } from "../account/AccountProvider";
import { loadCheckins, saveCheckins } from "../storage/checkins";
import {
  loadClassifyProgress,
  type ClassifyProgress,
} from "../storage/classifyProgress";
import {
  loadClassifyWrongBook,
  type ClassifyWrongBookState,
} from "../storage/classifyWrongbook";
import { loadCurrentBook } from "../storage/grammarCurrentBook";
import {
  loadGrammarProgress,
  type GrammarProgress,
} from "../storage/grammarProgress";
import {
  loadGrammarWrongBook,
  type GrammarWrongBookState,
} from "../storage/grammarWrongbook";
import {
  addDeviceStats,
  deviceStatsFromProgress,
  emptyDeviceStats,
  initDeviceStatsFromProgress,
  loadDeviceStats,
  saveDeviceStats,
} from "../storage/deviceStats";
import {
  createDeviceId,
  loadProgress,
  loadSyncMeta,
  PROGRESS_CHANGED_EVENT,
  saveProgress,
  saveSyncMeta,
  SETTINGS_APPLIED_EVENT,
} from "../storage/persistence";
import {
  loadWrongBook,
  replaceWrongBook,
  sanitizeWrongBook,
} from "../storage/wrongbook";
import { applyTheme } from "../theme/theme";
import { decideAccountAction } from "./account";
import {
  detectConflict,
  hasMeaningfulLocal,
  type ConflictResolution,
  type SyncConflictInfo,
} from "./conflict";
import {
  applySnapshotToExtraStores,
  applySnapshotToProgress,
  buildSnapshot,
} from "./snapshot";
import type { SyncStatus } from "./status";
import type { SyncSnapshot } from "./types";

export type { SyncStatus };

export interface SyncContextValue {
  status: SyncStatus;
  lastSyncedAt: number;
  error: string | null;
  /**
   * 本次登录后是否已完成首次同步。
   * 登录后先展示同步加载页，同步完成再进入主界面，避免展示到云端数据之前的旧状态。
   */
  initialSyncDone: boolean;
  /** 检测到数据冲突时为非空；在选择处理方式前不会上传或覆盖任何数据 */
  conflict: SyncConflictInfo | null;
  /** 手动触发一次同步（登录后自动调用，一般无需手动） */
  syncNow: () => Promise<void>;
  /** 冲突处理：保留本地 / 保留云端 / 合并 */
  resolveConflict: (resolution: ConflictResolution) => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

const DEBOUNCE_MS = 1500;
const RETRY_DELAYS = [2_000, 5_000, 15_000];

/** 已有数据的用户：把最近学习日也视为一次签到，避免首同步丢失签到记录 */
function collectCheckins(progress: ReturnType<typeof loadProgress>): string[] {
  const dates = loadCheckins();
  if (progress.streak.lastStudyDate && !dates.includes(progress.streak.lastStudyDate)) {
    dates.push(progress.streak.lastStudyDate);
  }
  return dates;
}

function hasExtraProgress(
  progress: ClassifyProgress | GrammarProgress,
  wrong: ClassifyWrongBookState | GrammarWrongBookState,
): boolean {
  return (
    progress.totalQuestions > 0 ||
    progress.recentResults.length > 0 ||
    wrong.entries.length > 0 ||
    Object.keys(wrong.deleted).length > 0
  );
}

export function SyncProvider({ children }: { children: ReactNode }) {
  const { type, user } = useAccount();
  // 只有云端模式才允许同步；本地模式即使仍保留会话也停止同步
  const cloudUser = type === "cloud" ? user : null;
  const uid = cloudUser?.id ?? null;

  const [status, setStatus] = useState<SyncStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<SyncConflictInfo | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(() => loadSyncMeta().lastSyncedAt);
  const [initialSyncDone, setInitialSyncDone] = useState(false);
  /** 已完成首次同步的账号 id：同一账号（如网络恢复后再次同步）不会重新触发加载页 */
  const syncedUidRef = useRef<string | null>(null);

  const uidRef = useRef<string | null>(uid);
  const usernameRef = useRef<string | null>(cloudUser?.username ?? null);
  uidRef.current = uid;
  usernameRef.current = cloudUser?.username ?? null;

  const conflictRef = useRef<SyncConflictInfo | null>(null);
  const runningRef = useRef(false);
  const pendingRef = useRef(false);
  const retryRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);
  const debounceRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const clearConflict = useCallback(() => {
    conflictRef.current = null;
    setConflict(null);
  }, []);

  const showConflict = useCallback((info: SyncConflictInfo) => {
    conflictRef.current = info;
    setConflict(info);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const applySyncedSnapshot = useCallback(
    (snapshot: SyncSnapshot, ownerId: string, ownerName: string | null) => {
      // 应用云端聚合结果：不刷新设置时间、不派发变更事件，避免同步循环
      saveProgress(applySnapshotToProgress(snapshot, loadProgress()), undefined, {
        touchSync: false,
        silent: true,
      });
      saveCheckins(snapshot.checkins);
      // 云端错题本覆盖本机（服务端已完成并集合并，silent 避免同步循环）
      const wrongBook = sanitizeWrongBook(snapshot.wrongBook, snapshot.wrongBookDeleted);
      replaceWrongBook(wrongBook.entries, wrongBook.deleted, undefined, { silent: true });
      // 形辩 / 语法活用的统计、错题、当前教材同样以云端结果为准
      applySnapshotToExtraStores(snapshot);
      const meta = loadSyncMeta();
      saveSyncMeta({
        settingsUpdatedAt: snapshot.settings.updatedAt,
        lastSyncedAt: Date.now(),
        deviceId: meta.deviceId || createDeviceId(),
        ownerUserId: ownerId,
        ownerUsername: ownerName,
      });
      applyTheme(snapshot.settings.data.theme);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event(SETTINGS_APPLIED_EVENT));
      }
    },
    [],
  );

  const runSync = useCallback(async () => {
    const currentUid = uidRef.current;
    // 本地 / 云端离线 / 需要重新登录时都没有可同步的云端用户：保持当前状态，不上传
    if (!currentUid) return;
    if (runningRef.current) {
      pendingRef.current = true;
      return;
    }
    // 冲突未处理前不再发起任何上传 / 覆盖
    if (conflictRef.current) {
      setStatus("needs-confirm");
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStatus("offline");
      setError(null);
      return;
    }

    runningRef.current = true;
    setStatus("syncing");
    setError(null);
    try {
      const meta = loadSyncMeta();
      const deviceId = meta.deviceId || createDeviceId();
      const progress = loadProgress();
      const checkins = collectCheckins(progress);
      const classify = loadClassifyProgress();
      const classifyWrong = loadClassifyWrongBook();
      const grammar = loadGrammarProgress();
      const grammarWrong = loadGrammarWrongBook();
      const localExtra = {
        classify: hasExtraProgress(classify, classifyWrong),
        grammar: hasExtraProgress(grammar, grammarWrong),
      };
      const action = decideAccountAction(meta.ownerUserId, currentUid);

      // 跨账号，或匿名本地数据遇到已有云端数据：先取云端概况，暂停并询问用户
      const mustCheckConflict =
        action === "needs-confirm" ||
        (action === "adopt-local" && hasMeaningfulLocal(progress, checkins, localExtra));
      if (mustCheckConflict) {
        const remote = await getSync(deviceId);
        const info = detectConflict({
          ownerUserId: meta.ownerUserId,
          currentUserId: currentUid,
          ownerUsername: meta.ownerUsername,
          local: { progress, checkins, ...localExtra },
          cloud: remote.snapshot,
        });
        if (info) {
          showConflict(info);
          setStatus("needs-confirm");
          setError(null);
          return;
        }
      }

      // 正常增量同步：匿名数据或缺少设备贡献值时，以本机现有进度作为本设备贡献
      const device = loadDeviceStats() ?? initDeviceStatsFromProgress(progress, classify, grammar);
      // 立即记录归属，避免同步失败后再登录其他账号时误把本机数据合并过去
      saveSyncMeta({
        ...meta,
        deviceId,
        ownerUserId: currentUid,
        ownerUsername: usernameRef.current,
      });

      const local = buildSnapshot(
        progress,
        device,
        checkins,
        meta.settingsUpdatedAt,
        Date.now(),
        loadWrongBook(),
        classify,
        classifyWrong,
        grammar,
        grammarWrong,
        loadCurrentBook(),
      );
      const uploaded = await putSync(local, deviceId);
      applySyncedSnapshot(uploaded.snapshot, currentUid, usernameRef.current);

      if (!mountedRef.current) return;
      retryRef.current = 0;
      syncedUidRef.current = currentUid;
      setInitialSyncDone(true);
      setLastSyncedAt(Date.now());
      setStatus("synced");
    } catch {
      if (!mountedRef.current) return;
      // 已掉线 / 会话失效时不要用“同步失败”覆盖离线提示
      if (!uidRef.current) return;
      setStatus("error");
      setError("sync_failed");
      if (retryRef.current < RETRY_DELAYS.length) {
        const delay = RETRY_DELAYS[retryRef.current];
        retryRef.current += 1;
        retryTimerRef.current = window.setTimeout(() => {
          void runSync();
        }, delay);
      }
    } finally {
      runningRef.current = false;
      if (pendingRef.current && mountedRef.current) {
        pendingRef.current = false;
        void runSync();
      }
    }
  }, [applySyncedSnapshot, showConflict]);

  // 登录 / 切换账号 / 切换本地模式 / 离线 / 会话失效：重新评估同步状态
  useEffect(() => {
    if (type === "cloud-offline") {
      // 云端离线：保留本机数据与设备基线，不发起任何上传 / 覆盖
      setStatus("offline");
      setError(null);
      clearConflict();
      return;
    }
    if (type === "cloud-expired") {
      // 会话明确失效：提示重新登录，不自动切换到本地、不清除本地数据
      setStatus("needs-login");
      setError(null);
      clearConflict();
      return;
    }
    if (type === "local" || !uid) {
      // 会话结束（退出登录 / 本地模式）：下次登录重新等待首次同步
      syncedUidRef.current = null;
      setInitialSyncDone(false);
      setStatus("idle");
      setError(null);
      clearConflict();
      return;
    }
    retryRef.current = 0;
    setInitialSyncDone(syncedUidRef.current === uid);
    clearConflict();
    void runSync();
  }, [type, uid, runSync, clearConflict]);

  // 本地数据变更（防抖上传）、离线感知与恢复（仅云端模式）
  useEffect(() => {
    if (!uid) return;
    const onProgress = () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => {
        debounceRef.current = null;
        void runSync();
      }, DEBOUNCE_MS);
    };
    const onOnline = () => {
      retryRef.current = 0;
      void runSync();
    };
    const onOffline = () => setStatus((s) => (s === "syncing" ? s : "offline"));
    window.addEventListener(PROGRESS_CHANGED_EVENT, onProgress);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, onProgress);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [uid, runSync]);

  const syncNow = useCallback(async () => {
    retryRef.current = 0;
    await runSync();
  }, [runSync]);

  const resolveConflict = useCallback(
    async (resolution: ConflictResolution) => {
      const currentUid = uidRef.current;
      if (!currentUid) return;
      if (runningRef.current) return;

      const meta = loadSyncMeta();
      const deviceId = meta.deviceId || createDeviceId();
      const bindOwner = () =>
        saveSyncMeta({
          ...loadSyncMeta(),
          deviceId,
          ownerUserId: currentUid,
          ownerUsername: usernameRef.current,
        });

      runningRef.current = true;
      setStatus("syncing");
      setError(null);
      try {
        if (resolution === "keep-cloud") {
          // B. 保留云端：下载云端数据替换本机展示，设备贡献值重置为该账号下本设备基线
          const remote = await getSync(deviceId);
          saveDeviceStats(remote.deviceBaseline ?? emptyDeviceStats());
          bindOwner();
          applySyncedSnapshot(remote.snapshot, currentUid, usernameRef.current);
          clearConflict();
          if (!mountedRef.current) return;
          syncedUidRef.current = currentUid;
          setInitialSyncDone(true);
          setLastSyncedAt(Date.now());
          setStatus("synced");
          return;
        }

        if (resolution === "merge") {
          // C. 合并：设备贡献值 = 目标账号下本设备基线 + 本机贡献，上传时增量恰好等于本机贡献
          const local =
            loadDeviceStats() ??
            initDeviceStatsFromProgress(loadProgress(), loadClassifyProgress(), loadGrammarProgress());
          const remote = await getSync(deviceId);
          saveDeviceStats(addDeviceStats(remote.deviceBaseline ?? emptyDeviceStats(), local));
          bindOwner();
          clearConflict();
          retryRef.current = 0;
          runningRef.current = false;
          setStatus("idle");
          await runSync();
          return;
        }

        // A. 保留本地：以本机完整聚合值覆盖云端对应数据
        const progress = loadProgress();
        const classify = loadClassifyProgress();
        const classifyWrong = loadClassifyWrongBook();
        const grammar = loadGrammarProgress();
        const grammarWrong = loadGrammarWrongBook();
        // 每日 XP 只存在于设备贡献值中，覆盖时延续本设备已有的每日记录
        const aggregate = deviceStatsFromProgress(
          progress,
          loadDeviceStats()?.xpDaily ?? {},
          classify,
          grammar,
        );
        const snapshot = buildSnapshot(
          progress,
          aggregate,
          collectCheckins(progress),
          Date.now(),
          Date.now(),
          loadWrongBook(),
          classify,
          classifyWrong,
          grammar,
          grammarWrong,
          loadCurrentBook(),
        );
        const replaced = await putSync(snapshot, deviceId, "replace");
        saveDeviceStats(aggregate);
        bindOwner();
        applySyncedSnapshot(replaced.snapshot, currentUid, usernameRef.current);
        clearConflict();
        if (!mountedRef.current) return;
        syncedUidRef.current = currentUid;
        setInitialSyncDone(true);
        setLastSyncedAt(Date.now());
        setStatus("synced");
      } catch {
        if (!mountedRef.current) return;
        setStatus("error");
        setError("sync_failed");
      } finally {
        runningRef.current = false;
        if (pendingRef.current && mountedRef.current) {
          pendingRef.current = false;
          void runSync();
        }
      }
    },
    [applySyncedSnapshot, clearConflict, runSync],
  );

  const value = useMemo(
    () => ({
      status,
      lastSyncedAt,
      error,
      initialSyncDone,
      conflict,
      syncNow,
      resolveConflict,
    }),
    [status, lastSyncedAt, error, initialSyncDone, conflict, syncNow, resolveConflict],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error("useSync 必须在 SyncProvider 内使用");
  return ctx;
}
