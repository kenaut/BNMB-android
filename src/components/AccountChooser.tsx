import { useState } from "react";
import { useAccount } from "../account/AccountProvider";
import type { LegalDocument } from "../legal/documents";
import AuthForm from "./AuthForm";
import LegalDialog from "./LegalDialog";
import { linkButtonStyle } from "./AuthForm";

type ChooserView = "choice" | "login" | "register";

/**
 * 首次进入的账户选择页：登录云端账号 / 注册云端账号 / 使用本地账户。
 * 本地账户无需注册或登录即可使用完整的练习功能。
 */
export default function AccountChooser() {
  const { chooseLocal, chooseCloud } = useAccount();
  const [view, setView] = useState<ChooserView>("choice");
  const [legalOpen, setLegalOpen] = useState<LegalDocument["id"] | null>(null);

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
          gap: 16,
        }}
      >
        <div>
          <h2 style={{ margin: "0 0 4px", fontSize: 20 }}>选择账户方式</h2>
          <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)" }}>
            云端账户可在不同设备间同步学习进度；本地账户的数据只保存在当前设备。
          </p>
        </div>

        {view === "choice" ? (
          <div style={{ display: "grid", gap: 12 }}>
            <EntryButton
              title="登录 BNMB Cloudflare User"
              desc="已有云端账号，登录后自动同步学习数据。"
              onClick={() => setView("login")}
            />
            <EntryButton
              title="注册 BNMB Cloudflare User"
              desc="创建云端账号，在多个设备间共享同一份学习进度。"
              onClick={() => setView("register")}
            />
            <EntryButton
              title="使用本地账户"
              desc="无需注册或登录，直接在当前离线设备上练习，数据保存在本机。"
              onClick={chooseLocal}
            />
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <button
              type="button"
              onClick={() => setView("choice")}
              style={{ justifySelf: "start", ...linkButtonStyle, fontSize: 13 }}
            >
              ← 返回账户选择
            </button>
            <h3 style={{ margin: 0, fontSize: 17 }}>
              {view === "login" ? "登录 BNMB Cloudflare User" : "注册 BNMB Cloudflare User"}
            </h3>
            <AuthForm initialMode={view} onSuccess={chooseCloud} />
          </div>
        )}

        <p style={{ margin: 0, fontSize: 12, color: "var(--text-tertiary)", lineHeight: 1.6 }}>
          查看
          <button type="button" onClick={() => setLegalOpen("terms")} style={linkButtonStyle}>
            《用户协议》
          </button>
          ·
          <button type="button" onClick={() => setLegalOpen("privacy")} style={linkButtonStyle}>
            《隐私政策》
          </button>
        </p>
      </section>

      <LegalDialog doc={legalOpen} onClose={() => setLegalOpen(null)} />
    </main>
  );
}

function EntryButton({
  title,
  desc,
  onClick,
}: {
  title: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        textAlign: "left",
        cursor: "pointer",
        backgroundColor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: "16px 20px",
        color: "var(--text)",
      }}
    >
      <span style={{ fontSize: 17, fontWeight: 600 }}>{title}</span>
      <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>{desc}</p>
    </button>
  );
}
