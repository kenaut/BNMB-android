/**
 * 后端 API 客户端。开发环境由 Vite 代理 /api 到本地 Worker；
 * 生产环境通过 VITE_API_BASE_URL 指向 Worker 地址（需配置 APP_ORIGIN）。
 */
import type { DeviceStats } from "../storage/deviceStats";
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
