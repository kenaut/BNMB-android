/** 认证相关错误码到中文提示的统一映射 */
import { ApiError } from "../api/client";

export const AUTH_ERROR_TEXT: Record<string, string> = {
  username_invalid: "用户名需为 3–32 位字母、数字、下划线或中文。",
  username_blocked: "用户名包含不适宜的词，请更换。",
  password_invalid: "密码长度需为 8–128 位。",
  username_taken: "该用户名已被注册，换一个试试。",
  invalid_credentials: "用户名或密码不正确。",
  rate_limited: "尝试次数过多，请稍后再试。",
  unauthorized: "登录状态已失效，请重新登录。",
  invalid_payload: "提交的数据格式不正确。",
  network_error: "无法连接服务器，请确认本地 Worker 已启动。",
};

export function describeAuthError(err: unknown): string {
  if (err instanceof ApiError) return AUTH_ERROR_TEXT[err.code] ?? "操作失败，请稍后重试。";
  return "操作失败，请稍后重试。";
}
