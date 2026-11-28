import { useEffect, useState } from "react";
import { accountDisplayName } from "../account/mode";
import { useAccount } from "../account/AccountProvider";
import { useAuth } from "../auth/AuthProvider";
import { loadProgress, PROGRESS_CHANGED_EVENT, SETTINGS_APPLIED_EVENT } from "../storage/persistence";
import { syncStatusLabel, type SyncStatus } from "../sync/status";
import { useSync } from "../sync/SyncProvider";
import { Avatar } from "./Avatar";

const STATUS_COLOR: Record<SyncStatus, { color: string; background: string }> = {
  idle: { color: "var(--text-secondary)", background: "var(--surface)" },
  syncing: { color: "var(--accent)", background: "var(--accent-bg)" },
  synced: { color: "var(--success)", background: "var(--success-bg)" },
  offline: { color: "var(--text-secondary)", background: "var(--surface)" },
  error: { color: "var(--danger)", background: "var(--danger-bg)" },
  "needs-confirm": { color: "var(--danger)", background: "var(--danger-bg)" },
  "needs-login": { color: "var(--danger)", background: "var(--danger-bg)" },
};

/**
 * 主页账户身份徽章。
 * 账户类型来自统一账户状态（useAccount），不以是否填写昵称来判断。
 * 云端离线与云端会话失效是两种不同状态：
 * - cloud-offline：网络不可用，数据保存在本机，可「重新连接」
 * - cloud-expired：服务端明确返回 401，需「重新登录」，但不删除本地数据
 */
export default function AccountBadge({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const { type, user, identity } = useAccount();
  const { refresh } = useAuth();
  const { status } = useSync();
  const [progress, setProgress] = useState(() => loadProgress());
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    const refreshProfile = () => setProgress(loadProgress());
    window.addEventListener(PROGRESS_CHANGED_EVENT, refreshProfile);
    window.addEventListener(SETTINGS_APPLIED_EVENT, refreshProfile);
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, refreshProfile);
      window.removeEventListener(SETTINGS_APPLIED_EVENT, refreshProfile);
    };
  }, []);

  if (type === "undecided") return null;

  const isCloud = type === "cloud" || type === "cloud-offline" || type === "cloud-expired";
  const username = user?.username ?? identity?.username;
  const name = isCloud ? progress.profile.nickname : accountDisplayName(type);
  const detail = isCloud
    ? `BNMB Cloudflare User${username ? ` · @${username}` : ""}`
    : "数据保存在当前设备";

  const reconnect = async () => {
    if (reconnecting) return;
    setReconnecting(true);
    try {
      await refresh();
    } finally {
      setReconnecting(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        borderRadius: 8,
        border: "1px solid var(--border-muted)",
        backgroundColor: "var(--surface-subtle)",
        flexWrap: "wrap",
      }}
    >
      <Avatar avatar={isCloud ? progress.profile.avatar : undefined} size={36} />
      <div style={{ minWidth: 0, display: "grid", gap: 1 }}>
        <span style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>{name}</span>
        <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{detail}</span>
      </div>

      {type === "cloud" && (
        <span style={{ marginLeft: "auto", ...statusChipStyle, ...STATUS_COLOR[status] }}>
          {syncStatusLabel(status)}
        </span>
      )}

      {type === "cloud-offline" && (
        <>
          <span style={{ marginLeft: "auto", ...statusChipStyle, ...STATUS_COLOR.offline }}>
            {syncStatusLabel("offline")}
          </span>
          <button type="button" onClick={() => void reconnect()} disabled={reconnecting} style={smallButtonStyle}>
            {reconnecting ? "连接中…" : "重新连接"}
          </button>
        </>
      )}

      {type === "cloud-expired" && (
        <>
          <span style={{ marginLeft: "auto", ...statusChipStyle, ...STATUS_COLOR["needs-login"] }}>
            {syncStatusLabel("needs-login")}
          </span>
          {onOpenSettings && (
            <button type="button" onClick={onOpenSettings} style={smallButtonStyle}>
              重新登录
            </button>
          )}
        </>
      )}
    </div>
  );
}

const statusChipStyle: React.CSSProperties = {
  padding: "2px 10px",
  borderRadius: 999,
  fontSize: 12,
  border: "1px solid var(--border-muted)",
};

const smallButtonStyle: React.CSSProperties = {
  minHeight: 28,
  padding: "2px 10px",
  fontSize: 12,
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface)",
  color: "var(--text)",
  cursor: "pointer",
};
