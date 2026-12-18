import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { UpdateState } from "../update/native";

/** 把更新日志压成弹窗里的纯文本摘要（去掉 Markdown 标记与空行） */
function summarizeChangelog(source?: string): string[] {
  if (!source) return [];
  const lines = source
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, "")
        .replace(/^\s*[-*+]\s+/, "· ")
        .replace(/\*\*|`/g, "")
        .trim(),
    )
    .filter((line) => line && !/^[-=]{3,}$/.test(line));
  return lines.slice(0, 6);
}

interface UpdatePromptModalProps {
  update: UpdateState;
  /** 立即更新：缓存包直接安装，未缓存时打开更新页下载 */
  onInstall: () => void;
  /** 稍后再说：本次运行不再弹窗，入口仍保留「发现新版本」标记 */
  onLater: () => void;
  /** 打开版本更新页 */
  onOpenDetails: () => void;
  /** 勾选「下次不要提示」关闭弹窗时调用 */
  onIgnore: () => void;
}

/**
 * 发现新版本弹窗：默认在后台检查到更新后出现。
 * 勾选「下次不要提示」后同一版本不再弹窗，但设置入口仍显示「发现新版本」。
 */
export default function UpdatePromptModal({
  update,
  onInstall,
  onLater,
  onOpenDetails,
  onIgnore,
}: UpdatePromptModalProps) {
  const [dontRemind, setDontRemind] = useState(false);
  const version = update.latestVersion ?? "";

  useEffect(() => {
    setDontRemind(false);
  }, [version]);

  const close = useCallback(
    (action: () => void) => {
      if (dontRemind) onIgnore();
      action();
    },
    [dontRemind, onIgnore],
  );

  const lines = summarizeChangelog(update.changelog);

  return (
    <div
      className="overlay-fade"
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "var(--overlay)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        zIndex: 120,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="发现新版本"
        className="modal-pop"
        style={{
          width: "100%",
          maxWidth: 420,
          maxHeight: "82vh",
          overflow: "auto",
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 14,
          padding: "20px 18px",
          display: "grid",
          gap: 12,
          boxShadow: "0 18px 48px rgba(0, 0, 0, 0.28)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            aria-hidden
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 20,
              backgroundColor: "var(--accent-bg)",
            }}
          >
            ⬆️
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 700 }}>发现新版本</div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              v{version}
              {update.cached ? " · 安装包已缓存，可直接安装" : ""}
            </div>
          </div>
        </div>

        {lines.length > 0 && (
          <div
            style={{
              border: "1px solid var(--border-muted)",
              borderRadius: 8,
              backgroundColor: "var(--surface-subtle)",
              padding: "10px 12px",
              fontSize: 13,
              lineHeight: 1.7,
              color: "var(--text-secondary)",
              maxHeight: 180,
              overflowY: "auto",
            }}
          >
            {lines.map((line, index) => (
              <div key={`${index}-${line.slice(0, 8)}`}>{line}</div>
            ))}
          </div>
        )}

        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: 40,
            fontSize: 14,
            color: "var(--text-secondary)",
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={dontRemind}
            onChange={(event) => setDontRemind(event.target.checked)}
            style={{ width: 18, height: 18, accentColor: "var(--accent)" }}
          />
          下次不要提示
        </label>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn-primary"
            onClick={() => close(onInstall)}
            style={{ flex: 1, minWidth: 130, minHeight: 44 }}
          >
            {update.cached ? "立即更新" : "去下载更新"}
          </button>
          <button
            type="button"
            onClick={() => close(onLater)}
            style={{ ...secondaryButtonStyle, flex: 1, minWidth: 96 }}
          >
            稍后
          </button>
        </div>

        <button
          type="button"
          onClick={() => close(onOpenDetails)}
          style={{
            border: "none",
            background: "none",
            padding: 0,
            minHeight: 36,
            fontSize: 13,
            color: "var(--accent)",
            cursor: "pointer",
          }}
        >
          查看更新详情
        </button>
      </div>
    </div>
  );
}

const secondaryButtonStyle: CSSProperties = {
  minHeight: 44,
  padding: "8px 18px",
  fontSize: 15,
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
  cursor: "pointer",
};
