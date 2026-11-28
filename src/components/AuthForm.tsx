import { useState } from "react";
import { AUTH_FORM_ERROR_TEXT, validateAuthForm, type AuthMode } from "../account/authGate";
import { useAuth } from "../auth/AuthProvider";
import { describeAuthError } from "../auth/errors";
import type { LegalDocument } from "../legal/documents";
import LegalDialog from "./LegalDialog";

/**
 * 登录 / 注册共用表单。
 * 登录与注册都要求主动勾选《用户协议》和《隐私政策》，默认不勾选；
 * 未勾选时提交会被明确拦截。
 */
export default function AuthForm({
  initialMode = "login",
  onSuccess,
}: {
  initialMode?: AuthMode;
  onSuccess: () => void;
}) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [legalOpen, setLegalOpen] = useState<LegalDocument["id"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setConfirm("");
  };

  const submit = async () => {
    if (busy) return;
    const invalid = validateAuthForm({ mode, username, password, confirm, agreed });
    if (invalid) {
      setError(AUTH_FORM_ERROR_TEXT[invalid]);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") await login(username.trim(), password);
      else await register(username.trim(), password);
      onSuccess();
    } catch (err) {
      setError(describeAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" onClick={() => switchMode("login")} style={tabStyle(mode === "login")}>
          登录
        </button>
        <button type="button" onClick={() => switchMode("register")} style={tabStyle(mode === "register")}>
          注册
        </button>
      </div>

      <label style={labelStyle}>
        用户名
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          placeholder="3–32 位字母、数字、下划线或中文"
          style={inputStyle}
        />
      </label>
      <label style={labelStyle}>
        密码
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          placeholder="至少 8 位"
          style={inputStyle}
        />
      </label>
      {mode === "register" && (
        <label style={labelStyle}>
          确认密码
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            style={inputStyle}
          />
        </label>
      )}

      <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, lineHeight: 1.6 }}>
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          style={{ marginTop: 3 }}
        />
        <span style={{ color: "var(--text-secondary)" }}>
          我已阅读并同意
          <button type="button" onClick={() => setLegalOpen("terms")} style={linkButtonStyle}>
            《用户协议》
          </button>
          和
          <button type="button" onClick={() => setLegalOpen("privacy")} style={linkButtonStyle}>
            《隐私政策》
          </button>
        </span>
      </label>

      {error && (
        <p role="alert" style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>
          {error}
        </p>
      )}

      <div>
        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy || !agreed}
          style={{ ...primaryButtonStyle, opacity: busy || !agreed ? 0.6 : 1 }}
        >
          {busy ? "处理中…" : mode === "login" ? "登录" : "注册"}
        </button>
      </div>

      <LegalDialog doc={legalOpen} onClose={() => setLegalOpen(null)} />
    </div>
  );
}

const labelStyle: React.CSSProperties = { display: "grid", gap: 6, fontSize: 14 };

const inputStyle: React.CSSProperties = {
  minHeight: 38,
  padding: "6px 10px",
  fontSize: 14,
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
};

const primaryButtonStyle: React.CSSProperties = {
  minHeight: 38,
  padding: "6px 20px",
  fontSize: 14,
  fontWeight: 600,
  borderRadius: 6,
  border: "1px solid var(--accent)",
  backgroundColor: "var(--accent)",
  color: "#fff",
  cursor: "pointer",
};

function tabStyle(active: boolean): React.CSSProperties {
  return {
    padding: "6px 18px",
    fontSize: 14,
    borderRadius: 6,
    cursor: "pointer",
    border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
    backgroundColor: active ? "var(--accent-bg)" : "var(--surface-subtle)",
    color: "var(--text)",
  };
}

export const linkButtonStyle: React.CSSProperties = {
  border: "none",
  background: "none",
  padding: 0,
  margin: 0,
  color: "var(--accent)",
  cursor: "pointer",
  fontSize: "inherit",
  fontFamily: "inherit",
};
