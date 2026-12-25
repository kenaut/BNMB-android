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
import { useAccount } from "../account/AccountProvider";
import { saveCheckins } from "../storage/checkins";
import { PROGRESS_CHANGED_EVENT } from "../storage/persistence";
import {
  getWallet,
  postRepairAbandon,
  postRepairComplete,
  postRepairStart,
  postReward,
  postShopPurchase,
  type RepairChallenge,
  type RewardRequest,
  type WalletState,
} from "../api/client";

const PENDING_KEY = "bnmb-pending-rewards";
const CACHE_KEY = "bnmb-wallet-cache";

function readPending(): RewardRequest[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RewardRequest =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as RewardRequest).eventId === "string" &&
        typeof (item as RewardRequest).mode === "string" &&
        typeof (item as RewardRequest).total === "number" &&
        typeof (item as RewardRequest).correct === "number",
    );
  } catch {
    return [];
  }
}

function writePending(items: RewardRequest[]): void {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(items));
  } catch {
    /* 忽略 */
  }
}

function readCachedWallet(): WalletState | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as WalletState) : null;
  } catch {
    return null;
  }
}

export interface EconomyContextValue {
  /** 云端权威钱包；离线时仅作只读展示缓存 */
  wallet: WalletState | null;
  balance: number;
  makeupCards: number;
  /** 仅云端在线账号可发起扣款/兑换/补签 */
  canTransact: boolean;
  /** 离线待发放的奖励笔数 */
  pendingCount: number;
  refresh: () => Promise<void>;
  queueReward: (req: RewardRequest) => void;
  purchase: (itemId: string) => Promise<{ balance: number; inventory: Record<string, number> }>;
  startRepair: (targetDate: string) => Promise<RepairChallenge>;
  completeRepair: (
    challengeId: string,
    answers: string[],
  ) => ReturnType<typeof postRepairComplete>;
  abandonRepair: (challengeId: string) => Promise<void>;
}

const EconomyContext = createContext<EconomyContextValue | null>(null);

export function EconomyProvider({ children }: { children: ReactNode }) {
  const { type, user } = useAccount();
  const online = type === "cloud" && Boolean(user);
  const [wallet, setWallet] = useState<WalletState | null>(() => readCachedWallet());
  const [pendingCount, setPendingCount] = useState(() => readPending().length);
  const flushingRef = useRef(false);
  const onlineRef = useRef(online);
  onlineRef.current = online;

  const saveWallet = useCallback((next: WalletState) => {
    setWallet(next);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    } catch {
      /* 忽略 */
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!onlineRef.current) return;
    try {
      saveWallet(await getWallet());
    } catch {
      /* 离线时保留只读缓存 */
    }
  }, [saveWallet]);

  const flushPending = useCallback(async () => {
    if (flushingRef.current || !onlineRef.current) return;
    flushingRef.current = true;
    try {
      let queue = readPending();
      while (onlineRef.current && queue.length > 0) {
        const first = queue[0];
        try {
          await postReward(first);
          queue = queue.slice(1);
          writePending(queue);
          setPendingCount(queue.length);
        } catch {
          // 网络断开或服务端短暂失败：保留队列，下次恢复在线再重放
          break;
        }
      }
      if (onlineRef.current) await refresh();
    } finally {
      flushingRef.current = false;
    }
  }, [refresh]);

  const queueReward = useCallback(
    (req: RewardRequest) => {
      const queue = readPending().filter((item) => item.eventId !== req.eventId);
      queue.push(req);
      writePending(queue);
      setPendingCount(queue.length);
      if (onlineRef.current) void flushPending();
    },
    [flushPending],
  );

  useEffect(() => {
    if (!online) return;
    void refresh();
    void flushPending();
  }, [online, refresh, flushPending]);

  useEffect(() => {
    const onOnline = () => {
      if (!onlineRef.current) return;
      void refresh();
      void flushPending();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [refresh, flushPending]);

  const ensureOnline = useCallback(() => {
    if (!onlineRef.current) throw new Error("economy_offline");
  }, []);

  const purchase = useCallback(
    async (itemId: string) => {
      ensureOnline();
      const key = crypto.randomUUID();
      const result = await postShopPurchase(itemId, key);
      await refresh();
      return { balance: result.balance, inventory: result.inventory };
    },
    [ensureOnline, refresh],
  );

  const startRepair = useCallback(
    async (targetDate: string) => {
      ensureOnline();
      return postRepairStart(targetDate);
    },
    [ensureOnline],
  );

  const completeRepair = useCallback(
    async (challengeId: string, answers: string[]) => {
      ensureOnline();
      const result = await postRepairComplete(challengeId, answers);
      if (result.ok && result.checkins) {
        saveCheckins(result.checkins);
        window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
      }
      await refresh();
      return result;
    },
    [ensureOnline, refresh],
  );

  const abandonRepair = useCallback(
    async (challengeId: string) => {
      try {
        await postRepairAbandon(challengeId);
      } catch {
        /* 放弃只需尽力通知，不扣卡 */
      }
    },
    [],
  );

  const value = useMemo<EconomyContextValue>(
    () => ({
      wallet,
      balance: wallet?.balance ?? 0,
      makeupCards: wallet?.inventory?.makeup_card ?? 0,
      canTransact: online,
      pendingCount,
      refresh,
      queueReward,
      purchase,
      startRepair,
      completeRepair,
      abandonRepair,
    }),
    [
      wallet,
      online,
      pendingCount,
      refresh,
      queueReward,
      purchase,
      startRepair,
      completeRepair,
      abandonRepair,
    ],
  );

  return <EconomyContext.Provider value={value}>{children}</EconomyContext.Provider>;
}

export function useEconomy(): EconomyContextValue {
  const ctx = useContext(EconomyContext);
  if (!ctx) throw new Error("useEconomy 必须在 EconomyProvider 内使用");
  return ctx;
}
