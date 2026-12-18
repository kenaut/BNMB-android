import { useState } from "react";
import { accountDisplayName } from "../account/mode";
import { useAccount } from "../account/AccountProvider";
import { loadKeepDataOnLogout, saveKeepDataOnLogout } from "../account/logoutPrefs";
import { useAuth } from "../auth/AuthProvider";
import { describeAuthError } from "../auth/errors";
import type { LegalDocument } from "../legal/documents";
import { clearLocalAccountData } from "../storage/localData";
import { loadProgress } from "../storage/persistence";
import { syncStatusLabel, type SyncStatus } from "../sync/status";
import { useSync } from "../sync/SyncProvider";
import AuthForm from "./AuthForm";
import { Avatar } from "./Avatar";
import LegalDialog from "./LegalDialog";

const STATUS_COLOR: Record<SyncStatus, { color: string; background: string }> = {
  idle: { color: "var(--text-secondary)", background: "var(--surface)" },
  syncing: { color: "var(--accent)", background: "var(--accent-bg)" },
  synced: { color: "var(--success)", background: "var(--success-bg)" },
  offline: { color: "var(--text-secondary)", background: "var(--surface)" },
  error: { color: "var(--danger)", background: "var(--danger-bg)" },
  "needs-confirm": { color: "var(--danger)", background: "var(--danger-bg)" },
  "needs-login": { color: "var(--danger)", background: "var(--danger-bg)" },
};

function formatTime(ms: number): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString("zh-CN", { hour12: false });
}

/**
 * 账号设置：统一展示当前账户类型（本地 / 云端），
 * 提供登录注册入口、切换本地模式、退出云端账号、同步状态与立即同步、协议入口。
 * 退出云端账号默认清除本机账号数据（可勾选保留）；切换本地模式不删除本机数据。
 */
export default function AccountSettings() {
  const { type, user, identity, chooseLocal, chooseCloud, resetMode } = useAccount();
  const { ready, refresh, logout, changePassword, deleteAccount } = useAuth();
  const { status, lastSyncedAt, syncNow } = useSync();

  const progress = loadProgress();
  const isCloudLike = type === "cloud" || type === "cloud-offline" || type === "cloud-expired";
  const displayUsername = user?.username ?? identity?.username;
  const displayName = isCloudLike
    ? progress.profile.nickname || identity?.nickname || "BNMB Cloudflare User"
    : accountDisplayName(type);
  const displayAvatar = isCloudLike ? progress.profile.avatar ?? identity?.avatar : undefined;
  const typeDetail =
    type === "cloud"
      ? "BNMB Cloudflare User · 云端账户"
      : type === "cloud-offline"
        ? "BNMB Cloudflare User · 云端离线，数据已保存在本机"
        : type === "cloud-expired"
          ? "BNMB Cloudflare User · 云端登录已失效，请重新登录后同步"
          : "本地用户 · 数据保存在当前设备";

  const [showAuth, setShowAuth] = useState(false);
  const [legalOpen, setLegalOpen] = useState<LegalDocument["id"] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  /** 退出登录时是否保留本机学习数据（默认不保留） */
  const [keepData, setKeepData] = useState(() => loadKeepDataOnLogout());

  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");

  const [delOpen, setDelOpen] = useState(false);
  const [delPwd, setDelPwd] = useState("");

  const submitPassword = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await changePassword(currentPwd, newPwd);
      setPwdOpen(false);
      setCurrentPwd("");
      setNewPwd("");
      setMessage({ ok: true, text: "密码已修改，其他设备已退出登录。" });
    } catch (err) {
      setMessage({ ok: false, text: describeAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const doLogout = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await logout();
      // 默认清除本机账号数据；用户勾选「保留」时保留本机学习数据
      if (!keepData) clearLocalAccountData();
      // 清除模式选择：回到账户选择页
      resetMode();
    } catch (err) {
      setMessage({ ok: false, text: describeAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    if (busy) return;
    if (!window.confirm("删除账号会同时删除云端全部学习数据，且无法恢复。确定继续吗？")) return;
    setBusy(true);
    setMessage(null);
    try {
      await deleteAccount(delPwd);
      // 账号已删除，本机数据一并清除
      clearLocalAccountData();
      setDelOpen(false);
      setDelPwd("");
      resetMode();
    } catch (err) {
      setMessage({ ok: false, text: describeAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section style={cardStyle}>
      <h2 style={{ margin: "0 0 4px", fontSize: 20 }}>账户与云同步</h2>
      <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--text-secondary)" }}>
        {type === "cloud"
          ? "当前使用云端账户，学习数据会自动同步到云端。"
          : type === "cloud-offline"
            ? "当前处于云端离线状态：练习仍照常进行，数据已保存在本机，网络恢复后会自动同步。"
            : type === "cloud-expired"
              ? "云端登录已失效：本地学习数据仍然保留，重新登录后可继续同步。"
              : "当前使用本地账户，学习数据只保存在当前设备；无需登录也能正常练习。"}
      </p>

      {!ready && <p style={{ margin: 0, fontSize: 13, color: "var(--text-tertiary)" }}>正在检查登录状态…</p>}

      {ready && (
        <>
          {/* 当前账户类型 */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 14px",
              borderRadius: 8,
              border: "1px solid var(--border-muted)",
              backgroundColor: "var(--surface-subtle)",
            }}
          >
            <Avatar avatar={displayAvatar} size={40} />
            <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 15, fontWeight: 600 }}>
                {displayName}
                {displayUsername && (
                  <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 400, color: "var(--text-tertiary)" }}>
                    @{displayUsername}
                  </span>
                )}
              </span>
              <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>{typeDetail}</span>
            </div>
          </div>

          {/* 本地模式 */}
          {type === "local" && (
            <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
              {user ? (
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  当前设备已登录 @{user.username}，但处于本地模式：云端数据不会被读取或上传。切换回云端模式后会重新开始同步。
                </p>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  登录或注册云端账户后，可在多台设备间同步学习进度。现有本地数据会在登录后按你的选择合并或覆盖。
                </p>
              )}

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {user ? (
                  <button type="button" onClick={chooseCloud} disabled={busy} style={smallButtonStyle}>
                    切换回云端模式
                  </button>
                ) : (
                  <button type="button" onClick={() => setShowAuth(true)} disabled={busy} style={smallButtonStyle}>
                    登录 / 注册云端账户
                  </button>
                )}
                {user && (
                  <button type="button" onClick={() => void doLogout()} disabled={busy} style={smallButtonStyle}>
                    退出云端账号
                  </button>
                )}
              </div>

              {showAuth && !user && (
                <div style={{ paddingTop: 4 }}>
                  <AuthForm onSuccess={() => { setShowAuth(false); chooseCloud(); }} />
                </div>
              )}
            </div>
          )}

          {/* 云端模式 */}
          {type === "cloud" && (
            <div style={{ display: "grid", gap: 14, marginTop: 16 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                  padding: "10px 12px",
                  borderRadius: 6,
                  backgroundColor: "var(--surface-subtle)",
                  border: "1px solid var(--border-muted)",
                  fontSize: 13,
                }}
              >
                <span
                  style={{
                    padding: "2px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    border: "1px solid var(--border-muted)",
                    ...STATUS_COLOR[status],
                  }}
                >
                  {syncStatusLabel(status)}
                </span>
                <span style={{ color: "var(--text-tertiary)" }}>上次同步：{formatTime(lastSyncedAt)}</span>
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  disabled={status === "syncing" || status === "needs-confirm"}
                  style={{ ...smallButtonStyle, marginLeft: "auto" }}
                >
                  立即同步
                </button>
              </div>

              {status === "needs-confirm" && (
                <p role="alert" style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>
                  已检测到本机与云端数据存在差异，同步已暂停，请在弹窗中选择处理方式。
                </p>
              )}

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" onClick={() => setPwdOpen((v) => !v)} style={smallButtonStyle}>
                  修改密码
                </button>
                <button type="button" onClick={chooseLocal} disabled={busy} style={smallButtonStyle}>
                  切换本地模式
                </button>
                <button type="button" onClick={() => void doLogout()} disabled={busy} style={smallButtonStyle}>
                  退出云端账号
                </button>
                <button
                  type="button"
                  onClick={() => setDelOpen((v) => !v)}
                  style={{ ...smallButtonStyle, color: "var(--danger)" }}
                >
                  删除账号
                </button>
              </div>

              {pwdOpen && (
                <div style={{ display: "grid", gap: 10, paddingTop: 4 }}>
                  <label style={labelStyle}>
                    当前密码
                    <input
                      type="password"
                      value={currentPwd}
                      onChange={(e) => setCurrentPwd(e.target.value)}
                      autoComplete="current-password"
                      style={inputStyle}
                    />
                  </label>
                  <label style={labelStyle}>
                    新密码
                    <input
                      type="password"
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                      autoComplete="new-password"
                      placeholder="至少 8 位"
                      style={inputStyle}
                    />
                  </label>
                  <div>
                    <button type="button" onClick={() => void submitPassword()} disabled={busy} style={primaryButtonStyle}>
                      {busy ? "处理中…" : "确认修改"}
                    </button>
                  </div>
                </div>
              )}

              {delOpen && (
                <div style={{ display: "grid", gap: 10, paddingTop: 4 }}>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>
                    删除账号会清除云端数据（本机学习数据保留）。请输入密码确认。
                  </p>
                  <input
                    type="password"
                    value={delPwd}
                    onChange={(e) => setDelPwd(e.target.value)}
                    autoComplete="current-password"
                    style={inputStyle}
                  />
                  <div>
                    <button
                      type="button"
                      onClick={() => void doDelete()}
                      disabled={busy}
                      style={{ ...primaryButtonStyle, backgroundColor: "var(--danger)", borderColor: "var(--danger)" }}
                    >
                      {busy ? "处理中…" : "永久删除账号"}
                    </button>
                  </div>
                </div>
              )}

              <p style={{ margin: 0, fontSize: 12, color: "var(--text-tertiary)", lineHeight: 1.6 }}>
                同步内容为学习进度、统计、签到、偏好与个人资料；TTS API Key 始终只保存在本设备，不会上传。
              </p>
            </div>
          )}

          {/* 云端离线：网络不可用，不等同于退出登录，也不切换到本地账户 */}
          {type === "cloud-offline" && (
            <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                  padding: "10px 12px",
                  borderRadius: 6,
                  backgroundColor: "var(--surface-subtle)",
                  border: "1px solid var(--border-muted)",
                  fontSize: 13,
                }}
              >
                <span
                  style={{
                    padding: "2px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    border: "1px solid var(--border-muted)",
                    ...STATUS_COLOR.offline,
                  }}
                >
                  {syncStatusLabel("offline")}
                </span>
                <span style={{ color: "var(--text-tertiary)" }}>上次同步：{formatTime(lastSyncedAt)}</span>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  style={{ ...smallButtonStyle, marginLeft: "auto" }}
                >
                  重新连接
                </button>
              </div>

              <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}>
                网络暂时不可用时不会上传、覆盖或切换账号，设备标识与统计基线保持不变。恢复网络后会自动重新校验会话并增量同步。
              </p>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" onClick={chooseLocal} style={smallButtonStyle}>
                  切换本地模式
                </button>
                <button type="button" onClick={() => void doLogout()} disabled={busy} style={smallButtonStyle}>
                  退出云端账号
                </button>
              </div>
            </div>
          )}

          {/* 云端会话失效：明确提示重新登录，保留本地数据与身份缓存 */}
          {type === "cloud-expired" && (
            <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                  padding: "10px 12px",
                  borderRadius: 6,
                  backgroundColor: "var(--danger-bg)",
                  border: "1px solid var(--border-muted)",
                  fontSize: 13,
                }}
              >
                <span
                  style={{
                    padding: "2px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    border: "1px solid var(--border-muted)",
                    ...STATUS_COLOR["needs-login"],
                  }}
                >
                  {syncStatusLabel("needs-login")}
                </span>
              </div>

              <p role="alert" style={{ margin: 0, fontSize: 13, color: "var(--danger)", lineHeight: 1.6 }}>
                云端登录已失效，请重新登录后同步。你的本地学习数据仍然保留，不会被删除。
              </p>

              <AuthForm onSuccess={() => chooseCloud()} />

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" onClick={chooseLocal} style={smallButtonStyle}>
                  切换本地模式
                </button>
                <button type="button" onClick={() => void doLogout()} disabled={busy} style={smallButtonStyle}>
                  退出云端账号
                </button>
              </div>
            </div>
          )}

          {isCloudLike && (
            <label
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                marginTop: 16,
                fontSize: 13,
                color: "var(--text-secondary)",
                lineHeight: 1.6,
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={keepData}
                onChange={(e) => {
                  setKeepData(e.target.checked);
                  saveKeepDataOnLogout(e.target.checked);
                }}
                style={{
                  marginTop: 3,
                  width: 16,
                  height: 16,
                  accentColor: "var(--accent)",
                  cursor: "pointer",
                }}
              />
              <span>
                退出登录时保留本机学习数据（默认不保留：退出后清除本机账号数据，避免下一位使用者看到你的进度）
              </span>
            </label>
          )}

          <p style={{ margin: "14px 0 0", fontSize: 12, color: "var(--text-tertiary)", lineHeight: 1.6 }}>
            查看
            <button type="button" onClick={() => setLegalOpen("terms")} style={linkButtonStyle}>
              《用户协议》
            </button>
            ·
            <button type="button" onClick={() => setLegalOpen("privacy")} style={linkButtonStyle}>
              《隐私政策》
            </button>
          </p>
        </>
      )}

      {message && (
        <p
          role="status"
          style={{
            margin: "14px 0 0",
            padding: "8px 12px",
            borderRadius: 6,
            fontSize: 14,
            ...(message.ok
              ? { backgroundColor: "var(--success-bg)", color: "var(--success)", border: "1px solid var(--success-border)" }
              : { backgroundColor: "var(--danger-bg)", color: "var(--danger)", border: "1px solid var(--danger)" }),
          }}
        >
          {message.text}
        </p>
      )}

      <LegalDialog doc={legalOpen} onClose={() => setLegalOpen(null)} />
    </section>
  );
}

const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: 24,
};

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

const smallButtonStyle: React.CSSProperties = {
  minHeight: 34,
  padding: "4px 14px",
  fontSize: 13,
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
  cursor: "pointer",
};

const linkButtonStyle: React.CSSProperties = {
  border: "none",
  background: "none",
  padding: 0,
  margin: 0,
  color: "var(--accent)",
  cursor: "pointer",
  fontSize: "inherit",
  fontFamily: "inherit",
};
