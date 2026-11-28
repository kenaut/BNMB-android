import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthUser } from "../api/client";
import { useAuth } from "../auth/AuthProvider";
import type { AuthSessionState } from "../auth/sessionState";
import type { CachedIdentity } from "./identityCache";
import {
  clearAccountMode,
  loadAccountMode,
  resolveAccountType,
  resolveEntry,
  saveAccountMode,
  type AccountMode,
  type AccountType,
  type EntryView,
} from "./mode";

export interface AccountContextValue {
  /** 登录状态与本地模式均已确定 */
  ready: boolean;
  /** 统一账户类型（本地 / 云端在线 / 云端离线 / 需重新登录 / 未选择） */
  type: AccountType;
  /** 首次进入应展示的视图 */
  entry: EntryView;
  /** 云端会话状态：区分未登录、网络不可用与会话失效 */
  session: AuthSessionState;
  /** 当前云端用户（本地 / 离线模式下可能为 null） */
  user: AuthUser | null;
  /** 本机缓存的云端身份（仅用于离线显示） */
  identity: CachedIdentity | null;
  /** 持久化的模式选择 */
  mode: AccountMode | null;
  /** 选择本地账户（停止云端同步，保留本机数据） */
  chooseLocal: () => void;
  /** 选择云端账户（登录 / 注册成功后调用） */
  chooseCloud: () => void;
  /** 退出云端账号后回到“未选择”，下次进入重新选择 */
  resetMode: () => void;
}

const AccountContext = createContext<AccountContextValue | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const { user, identity, session, ready: authReady } = useAuth();
  const [mode, setMode] = useState<AccountMode | null>(() => loadAccountMode());

  const hasUser = Boolean(user);
  const hasCachedIdentity = Boolean(identity);
  const type = resolveAccountType({ hasUser, mode, session, hasCachedIdentity });
  const entry = resolveEntry({ authReady, hasUser, mode, session, hasCachedIdentity });

  const chooseLocal = useCallback(() => {
    saveAccountMode("local");
    setMode("local");
  }, []);

  const chooseCloud = useCallback(() => {
    saveAccountMode("cloud");
    setMode("cloud");
  }, []);

  const resetMode = useCallback(() => {
    clearAccountMode();
    setMode(null);
  }, []);

  const value = useMemo(
    () => ({
      ready: authReady,
      type,
      entry,
      session,
      user,
      identity,
      mode,
      chooseLocal,
      chooseCloud,
      resetMode,
    }),
    [
      authReady,
      type,
      entry,
      session,
      user,
      identity,
      mode,
      chooseLocal,
      chooseCloud,
      resetMode,
    ],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountContextValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount 必须在 AccountProvider 内使用");
  return ctx;
}
