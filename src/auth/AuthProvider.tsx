import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import * as api from "../api/client";
import {
  clearIdentityCache,
  loadIdentityCache,
  saveIdentityCache,
  type CachedIdentity,
} from "../account/identityCache";
import { loadProgress } from "../storage/persistence";
import {
  classifyAuthFailure,
  sessionOnFailure,
  type AuthSessionState,
} from "./sessionState";

interface AuthContextValue {
  user: api.AuthUser | null;
  /** 本机缓存的云端身份（仅用于离线显示，不能作为认证凭证） */
  identity: CachedIdentity | null;
  /** 云端会话状态：区分未登录、网络不可用与会话失效 */
  session: AuthSessionState;
  /** 首次获取登录状态是否完成 */
  ready: boolean;
  /** 重新向服务端校验会话（网络恢复、点击重新连接时使用） */
  refresh: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<api.AuthUser | null>(null);
  const [identity, setIdentity] = useState<CachedIdentity | null>(() => loadIdentityCache());
  const [session, setSession] = useState<AuthSessionState>("loading");

  /** 成功登录 / 校验后写入离线身份缓存（只含白名单字段） */
  const remember = useCallback((me: api.AuthUser) => {
    const progress = loadProgress();
    const next: CachedIdentity = {
      userId: me.id,
      username: me.username,
      lastVerifiedAt: Date.now(),
    };
    if (progress.profile.nickname) next.nickname = progress.profile.nickname;
    if (progress.profile.avatar) next.avatar = progress.profile.avatar;
    saveIdentityCache(next);
    setIdentity(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const me = await api.fetchMe();
      if (me) {
        setUser(me);
        setSession("authenticated");
        remember(me);
      } else {
        setUser(null);
        setSession("unauthenticated");
      }
    } catch (err) {
      // 网络错误 / 超时 / 5xx 不等于退出登录；只有 401 才算会话失效
      setUser(null);
      const cached = loadIdentityCache();
      setIdentity(cached);
      setSession(sessionOnFailure(classifyAuthFailure(err), Boolean(cached)));
    }
  }, [remember]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // 浏览器网络状态变化：离线只需降级显示，恢复后重新校验会话
  useEffect(() => {
    const onOffline = () => {
      setUser(null);
      setSession((current) => (current === "authenticated" ? "offline" : current));
    };
    const onOnline = () => {
      void refresh();
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, [refresh]);

  const login = useCallback(
    async (username: string, password: string) => {
      const data = await api.login(username, password);
      setUser(data.user);
      setSession("authenticated");
      remember(data.user);
    },
    [remember],
  );

  const register = useCallback(
    async (username: string, password: string) => {
      const data = await api.register(username, password);
      setUser(data.user);
      setSession("authenticated");
      remember(data.user);
    },
    [remember],
  );

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
    setSession("unauthenticated");
    clearIdentityCache();
    setIdentity(null);
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    await api.changePassword(currentPassword, newPassword);
  }, []);

  const deleteAccount = useCallback(async (password: string) => {
    await api.deleteAccount(password);
    setUser(null);
    setSession("unauthenticated");
    clearIdentityCache();
    setIdentity(null);
  }, []);

  const ready = session !== "loading";

  const value = useMemo(
    () => ({
      user,
      identity,
      session,
      ready,
      refresh,
      login,
      register,
      logout,
      changePassword,
      deleteAccount,
    }),
    [user, identity, session, ready, refresh, login, register, logout, changePassword, deleteAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth 必须在 AuthProvider 内使用");
  return ctx;
}
