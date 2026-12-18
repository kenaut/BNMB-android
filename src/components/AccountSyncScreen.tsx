import { useAccount } from "../account/AccountProvider";
import { useSync } from "../sync/SyncProvider";

/**
 * 登录后的账号同步加载页。
 * 首次同步（含冲突选择）完成前不进入主界面，避免先看到旧的本机数据。
 */
export default function AccountSyncScreen({ onSkip }: { onSkip: () => void }) {
  const { type, user: cloudUser, identity } = useAccount();
  const { status, syncNow } = useSync();
  const username = cloudUser?.username ?? identity?.username;

  const description =
    status === "needs-confirm"
      ? "检测到本机与云端的数据差异，请先在弹窗中选择处理方式。"
      : status === "needs-login"
        ? "云端登录已失效，请重新登录后再同步。"
        : status === "offline"
          ? "当前处于离线状态，联网后会自动同步；也可以先进入使用本机数据。"
          : status === "error"
            ? "同步失败，本机数据仍然可用。你可以重试，或先进入主界面。"
            : status === "synced"
              ? "同步完成，正在进入主界面…"
              : "正在获取云端学习数据，请稍候…";

  return (
    <main className="app-shell">
      <h1 style={{ marginBottom: 4 }}>变にまび</h1>
      <p className="subtitle">天天变，烦不烦？</p>

      <section
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: 24,
          display: "grid",
          gap: 14,
          justifyItems: "start",
        }}
      >
        <h2 style={{ margin: 0, fontSize: 20 }}>正在同步账号数据</h2>
        <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.7 }}>
          {username ? `账号：${username}` : "云端账号"}
          <br />
          正在把你的学习进度与云端合并，完成后自动进入主界面。
        </p>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {(status === "syncing" || status === "idle" || status === "synced") && (
            <span className="sync-spinner" aria-hidden />
          )}
          <span
            role="status"
            style={{
              fontSize: 14,
              color: status === "error" || status === "needs-confirm" ? "var(--danger)" : "var(--text)",
            }}
          >
            {description}
          </span>
        </div>

        <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.8 }}>
          <li>校验云端会话</li>
          <li>拉取云端学习数据</li>
          <li>合并本机数据后进入主界面</li>
        </ol>

        {(status === "error" || status === "offline") && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => void syncNow()}
              className="btn-primary"
              style={{ minWidth: 120 }}
            >
              重试同步
            </button>
            <button type="button" onClick={onSkip} style={secondaryButtonStyle}>
              先进入（稍后同步）
            </button>
          </div>
        )}

        {type === "cloud-expired" && (
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-tertiary)" }}>
            你的本机数据不会被删除，重新登录后可继续同步。
          </p>
        )}
      </section>
    </main>
  );
}

const secondaryButtonStyle: React.CSSProperties = {
  minHeight: 40,
  padding: "8px 20px",
  fontSize: 15,
  border: "1px solid var(--border)",
  borderRadius: 6,
  cursor: "pointer",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
};
