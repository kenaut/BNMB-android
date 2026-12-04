import { describe, expect, it, vi } from "vitest";
import { AUTH_FORM_ERROR_TEXT, validateAuthForm, type AuthFormInput } from "./authGate";

function input(overrides: Partial<AuthFormInput> = {}): AuthFormInput {
  return {
    mode: "login",
    username: "user_a",
    password: "Passw0rd!",
    confirm: "Passw0rd!",
    agreed: true,
    ...overrides,
  };
}

describe("登录 / 注册协议门禁", () => {
  it("登录未勾选协议时不能提交", () => {
    expect(validateAuthForm(input({ mode: "login", agreed: false }))).toBe("agreement_required");
  });

  it("注册未勾选协议时不能提交", () => {
    expect(validateAuthForm(input({ mode: "register", agreed: false }))).toBe("agreement_required");
  });

  it("勾选协议且字段完整时允许提交", () => {
    expect(validateAuthForm(input({ mode: "login" }))).toBeNull();
    expect(validateAuthForm(input({ mode: "register" }))).toBeNull();
  });

  it("缺少用户名或密码时拦截", () => {
    expect(validateAuthForm(input({ username: "   " }))).toBe("missing_fields");
    expect(validateAuthForm(input({ password: "" }))).toBe("missing_fields");
  });

  it("注册时两次密码不一致被拦截", () => {
    expect(validateAuthForm(input({ mode: "register", confirm: "different" }))).toBe(
      "password_mismatch",
    );
  });

  it("登录不校验确认密码", () => {
    expect(validateAuthForm(input({ mode: "login", confirm: "" }))).toBeNull();
  });

  it("注册用户名含敏感词时拦截（词库来自环境变量）", async () => {
    vi.stubEnv("VITE_SENSITIVE_WORDS", "badword,测试词");
    vi.resetModules();
    const mod = await import("./authGate");
    expect(mod.validateAuthForm(input({ mode: "register", username: "badword_user" }))).toBe(
      "username_blocked",
    );
    expect(mod.validateAuthForm(input({ mode: "register", username: "测试词玩家" }))).toBe(
      "username_blocked",
    );
    vi.unstubAllEnvs();
  });

  it("登录不校验既有用户名的敏感词（历史账号仍可登录）", async () => {
    vi.stubEnv("VITE_SENSITIVE_WORDS", "badword,测试词");
    vi.resetModules();
    const mod = await import("./authGate");
    expect(mod.validateAuthForm(input({ mode: "login", username: "badword_user" }))).toBeNull();
    vi.unstubAllEnvs();
  });

  it("每种拦截原因都有明确提示文案", () => {
    for (const text of Object.values(AUTH_FORM_ERROR_TEXT)) {
      expect(text.length).toBeGreaterThan(0);
    }
  });
});
