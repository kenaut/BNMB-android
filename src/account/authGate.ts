/**
 * 登录 / 注册表单的提交前校验（纯函数）。
 * 登录和注册都要求主动勾选《用户协议》与《隐私政策》。
 */
import { containsSensitiveWord } from "../profile/sensitive";

export type AuthMode = "login" | "register";

export type AuthFormError =
  | "agreement_required"
  | "missing_fields"
  | "password_mismatch"
  | "username_blocked";

export interface AuthFormInput {
  mode: AuthMode;
  username: string;
  password: string;
  confirm: string;
  agreed: boolean;
}

/** 返回 null 表示可以提交；否则返回拦截原因 */
export function validateAuthForm(input: AuthFormInput): AuthFormError | null {
  if (!input.agreed) return "agreement_required";
  if (input.username.trim() === "" || input.password === "") return "missing_fields";
  if (input.mode === "register" && containsSensitiveWord(input.username)) {
    return "username_blocked";
  }
  if (input.mode === "register" && input.password !== input.confirm) return "password_mismatch";
  return null;
}

export const AUTH_FORM_ERROR_TEXT: Record<AuthFormError, string> = {
  agreement_required: "请先阅读并同意《用户协议》和《隐私政策》。",
  missing_fields: "请填写用户名和密码。",
  password_mismatch: "两次输入的密码不一致。",
  username_blocked: "用户名包含不适宜的词，请更换。",
};
