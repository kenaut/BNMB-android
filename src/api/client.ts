/**
 * 后端 API 客户端。开发环境由 Vite 代理 /api 到本地 Worker；
 * 生产环境通过 VITE_API_BASE_URL 指向 Worker 地址（需配置 APP_ORIGIN）。
 */
import type { DeviceStats } from "../storage/deviceStats";
import type { GrammarBook, GrammarSetDetail, GrammarSetSummary } from "../grammar/types";
import type { SyncSnapshot } from "../sync/types";

export interface AuthUser {
  id: string;
  username: string;
  createdAt: number;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string) {
    super(code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ?? "";

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      credentials: "include",
      ...init,
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(0, "network_error");
  }
  if (!response.ok) {
    let code = "request_failed";
    try {
      const data: unknown = await response.json();
      if (typeof data === "object" && data !== null && typeof (data as { error?: unknown }).error === "string") {
        code = (data as { error: string }).error;
      }
    } catch {
      /* 响应不是 JSON 时使用默认错误码 */
    }
    throw new ApiError(response.status, code);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function register(username: string, password: string): Promise<{ user: AuthUser }> {
  return request("/api/auth/register", { method: "POST", body: JSON.stringify({ username, password }) });
}

export function login(username: string, password: string): Promise<{ user: AuthUser }> {
  return request("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password }) });
}

export function logout(): Promise<{ ok: boolean }> {
  return request("/api/auth/logout", { method: "POST" });
}

/** 获取当前登录用户；未登录（HTTP 401）会抛出 ApiError，网络错误同样抛出 ApiError(status=0) */
export const FETCH_ME_TIMEOUT_MS = 8000;

export async function fetchMe(timeoutMs = FETCH_ME_TIMEOUT_MS): Promise<AuthUser | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const data = await request<{ user: AuthUser }>("/api/auth/me", { signal: controller.signal });
    return data.user;
  } finally {
    clearTimeout(timer);
  }
}

export function changePassword(currentPassword: string, newPassword: string): Promise<{ ok: boolean }> {
  return request("/api/auth/password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export function deleteAccount(password: string): Promise<{ ok: boolean }> {
  return request("/api/auth/account", { method: "DELETE", body: JSON.stringify({ password }) });
}

/** 社交列表中的公开资料（不含敏感字段） */
export interface PublicUser {
  id: string;
  username: string;
  nickname: string;
  gender?: string;
  country?: string;
  region?: string;
  jlpt?: string;
  avatar?: string;
  totalQuestions: number;
  correctAnswers: number;
  totalSessions: number;
  /** 累计 XP，用于公开显示与排行榜 */
  xp: number;
  /** 云端权威にま币余额 */
  balance: number;
  /** 正确率（0~100 的整数） */
  accuracy: number;
  /** 连续学习天数 */
  streak: { current: number; longest: number };
  /** 账号注册时间（秒级时间戳） */
  joinedAt: number;
  isFollowing: boolean;
  isFollower: boolean;
  /** 互相关注即为好友 */
  isFriend: boolean;
  followedAt?: number;
  /** 联系方式仅互关好友可见 */
  contact?: { platform: string; id: string };
}

export type FollowListType = "following" | "followers" | "friends";

export interface FollowListResult {
  users: PublicUser[];
  followingCount: number;
  followerCount: number;
  friendCount: number;
}

export interface FollowActionResult {
  ok: boolean;
  isFollowing: boolean;
  isFollower: boolean;
  isFriend: boolean;
}

/** 按用户名或昵称搜索用户 */
export function searchUsers(query: string): Promise<{ users: PublicUser[] }> {
  return request(`/api/users/search?q=${encodeURIComponent(query)}`);
}

/** 我的关注 / 粉丝 / 好友（互关）列表 */
export function getFollows(type: FollowListType): Promise<FollowListResult> {
  return request(`/api/follows?type=${type}`);
}

export function followUser(userId: string): Promise<FollowActionResult> {
  return request(`/api/follows/${encodeURIComponent(userId)}`, { method: "POST" });
}

export function unfollowUser(userId: string): Promise<FollowActionResult> {
  return request(`/api/follows/${encodeURIComponent(userId)}`, { method: "DELETE" });
}

export type LeaderboardType = "xp" | "streak";
/** 排行榜周期：日 / 周 / 月 / 总榜（周期只对 XP 榜生效） */
export type LeaderboardPeriod = "day" | "week" | "month" | "all";

export interface LeaderboardUser extends PublicUser {
  rank: number;
  /** 本期（日 / 周 / 月）获得的 XP；总榜与连胜榜不返回 */
  periodXp?: number;
}

export interface PublicProfile extends PublicUser {
  isSelf: boolean;
  followingCount: number;
  followerCount: number;
  friendCount: number;
}

/**
 * 排行榜：全部云端用户，按累计 XP、期间 XP 或连胜排序。
 * 传入 today（本地日期 YYYY-MM-DD）让服务端按用户当地时间计算日 / 周 / 月区间。
 */
export function getLeaderboard(
  type: LeaderboardType,
  period: LeaderboardPeriod = "all",
  today?: string,
): Promise<{
  type: LeaderboardType;
  period: LeaderboardPeriod;
  from?: string;
  to?: string;
  users: LeaderboardUser[];
}> {
  const params = new URLSearchParams({ type });
  if (period !== "all") params.set("period", period);
  if (today) params.set("date", today);
  return request(`/api/leaderboard?${params.toString()}`);
}

/** 查看他人（或自己）的公开个人主页 */
export function getPublicUser(userId: string): Promise<{ user: PublicProfile }> {
  return request(`/api/users/${encodeURIComponent(userId)}`);
}

/** 语法书架（书 + 章节），内容来自 bnmb-edu，公开只读 */
export function getGrammarBooks(): Promise<{ books: GrammarBook[] }> {
  return request("/api/edu/grammar-books");
}

/** 语法集列表（兼容旧接口） */
export function getGrammarSets(): Promise<{ sets: GrammarSetSummary[] }> {
  return request("/api/edu/grammar-sets");
}

/** 单个语法集详情（含题目与解析） */
export function getGrammarSet(id: string): Promise<GrammarSetDetail> {
  return request(`/api/edu/grammar-sets/${encodeURIComponent(id)}`);
}

export interface SyncGetResult {
  snapshot: SyncSnapshot;
  serverTime: number;
  /** 仅在请求时传入 deviceId 才返回：该设备上次上报的累计值 */
  deviceBaseline?: DeviceStats;
}

export function getSync(deviceId?: string): Promise<SyncGetResult> {
  const query = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : "";
  return request(`/api/sync${query}`);
}

/**
 * 上传本设备快照。
 * mode = "replace" 时表示「保留本地」：用本机完整聚合值覆盖云端对应数据，
 * 其它情况按设备增量合并（默认）。
 */
export function putSync(
  snapshot: SyncSnapshot,
  deviceId: string,
  mode?: "replace",
): Promise<{ snapshot: SyncSnapshot; serverTime: number }> {
  return request("/api/sync", {
    method: "PUT",
    body: JSON.stringify({ snapshot, deviceId, ...(mode ? { mode } : {}) }),
  });
}

// ---------- にま币经济系统（云端权威） ----------

export type RewardMode = "conjugation" | "classify" | "grammar";

export interface LedgerEntry {
  eventId: string;
  delta: number;
  balanceAfter: number;
  reason: string;
  refType: string;
  refId: string;
  createdAt: number;
}

export interface WalletState {
  balance: number;
  inventory: Record<string, number>;
  ledger: LedgerEntry[];
  repairs: Array<{ targetDate: string; challengeId: string; createdAt: number }>;
  checkins: string[];
  streak: { current: number; longest: number; lastStudyDate: string | null };
  serverTime: number;
}

export interface RewardRequest {
  eventId: string;
  mode: RewardMode;
  total: number;
  correct: number;
}

export interface RepairChallengeItem {
  verbId: string;
  form: string;
  direction: "forward" | "reverse";
  kind: "choice" | "input";
}

export interface RepairChallenge {
  challengeId: string;
  targetDate: string;
  items: RepairChallengeItem[];
  expiresAt: number;
}

export function getWallet(): Promise<WalletState> {
  return request("/api/economy/wallet");
}

export function postReward(body: RewardRequest): Promise<{
  balance: number;
  coins: number;
  duplicate: boolean;
}> {
  return request("/api/economy/reward", { method: "POST", body: JSON.stringify(body) });
}

export function postShopPurchase(
  itemId: string,
  idempotencyKey: string,
): Promise<{ ok: true; balance: number; inventory: Record<string, number> }> {
  return request("/api/economy/shop/purchase", {
    method: "POST",
    body: JSON.stringify({ itemId, idempotencyKey }),
  });
}

export function postRepairStart(targetDate: string): Promise<RepairChallenge> {
  return request("/api/economy/repair/challenge", {
    method: "POST",
    body: JSON.stringify({ targetDate }),
  });
}

export function postRepairComplete(
  challengeId: string,
  answers: string[],
): Promise<{
  ok: boolean;
  reason?: string;
  targetDate?: string;
  streak?: { current: number; longest: number; lastStudyDate: string | null };
  inventory?: Record<string, number>;
  checkins?: string[];
}> {
  return request("/api/economy/repair/complete", {
    method: "POST",
    body: JSON.stringify({ challengeId, answers }),
  });
}

export function postRepairAbandon(challengeId: string): Promise<{ ok: true }> {
  return request("/api/economy/repair/abandon", {
    method: "POST",
    body: JSON.stringify({ challengeId }),
  });
}
