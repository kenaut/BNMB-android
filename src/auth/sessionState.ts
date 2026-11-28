import { ApiError } from "../api/client";

/**
 * 云端会话状态。
 * - loading：正在校验会话
 * - authenticated：服务端确认会话有效
 * - unauthenticated：确认未登录（且本机没有可用的身份缓存）
 * - offline：网络错误 / 超时 / Worker 暂时不可用，不能据此判定退出登录
 * - expired：服务端明确返回认证失败（HTTP 401）
 */
export type AuthSessionState =
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "offline"
  | "expired";

export type AuthFailureKind = "expired" | "offline";

/**
 * 只有服务端明确返回 HTTP 401 才视为会话失效。
 * 网络错误、请求超时、5xx、429 等一律视为「暂时不可用」，不得当作退出登录。
 */
export function classifyAuthFailure(err: unknown): AuthFailureKind {
  if (err instanceof ApiError && err.status === 401) return "expired";
  return "offline";
}

/**
 * 校验失败后应进入的状态。
 * 没有身份缓存时，401 表示从未登录，使用 unauthenticated（可展示账户选择页）；
 * 有身份缓存时，401 表示原云端登录已失效，使用 expired（保留缓存并提示重新登录）。
 */
export function sessionOnFailure(
  kind: AuthFailureKind,
  hasCachedIdentity: boolean,
): AuthSessionState {
  if (kind === "expired") return hasCachedIdentity ? "expired" : "unauthenticated";
  return "offline";
}
