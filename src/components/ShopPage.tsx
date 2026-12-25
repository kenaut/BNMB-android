import { useState } from "react";
import { useAccount } from "../account/AccountProvider";
import { useEconomy } from "../economy/EconomyProvider";
import ConfirmDialog from "./ConfirmDialog";

const MAKEUP_CARD_PRICE = 1000;

const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: "16px 20px",
};

/** 独立商城页：第一版仅开放补签卡兑换，全部操作经云端校验 */
export default function ShopPage() {
  const { type } = useAccount();
  const { wallet, balance, makeupCards, canTransact, pendingCount, purchase } = useEconomy();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const offlineHint =
    type === "cloud-offline"
      ? "当前云端离线，无法兑换；恢复网络后可继续。"
      : type === "cloud-expired"
        ? "云端登录已失效，请到设置页重新登录。"
        : !canTransact
          ? "商城仅对云端账号开放，请登录云端账号后使用。"
          : null;

  const doPurchase = async () => {
    setConfirmOpen(false);
    setBusy(true);
    setMessage(null);
    try {
      await purchase("makeup_card");
      setMessage({ ok: true, text: "兑换成功！补签卡已到账。" });
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setMessage({
        ok: false,
        text: code === "insufficient_balance" ? "にま币不足，无法兑换。" : "兑换失败，请稍后重试。",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section style={cardStyle}>
        <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>にま币商城</h2>
        <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--text-secondary)" }}>
          练习获得 XP 后按公式结算にま币；余额与道具由云端记账，多设备实时一致。
        </p>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
            gap: 10,
          }}
        >
          <div style={{ ...statBoxStyle }}>
            <div style={statLabelStyle}>にま币余额</div>
            <div style={statValueStyle}>{canTransact ? balance : "—"}</div>
          </div>
          <div style={{ ...statBoxStyle }}>
            <div style={statLabelStyle}>补签卡库存</div>
            <div style={statValueStyle}>{canTransact ? makeupCards : "—"}</div>
          </div>
          <div style={{ ...statBoxStyle }}>
            <div style={statLabelStyle}>待结算奖励</div>
            <div style={statValueStyle}>{pendingCount}</div>
          </div>
        </div>
        {offlineHint && (
          <p style={{ margin: "12px 0 0", fontSize: 13, color: "var(--warning-text)" }}>
            {offlineHint}
          </p>
        )}
      </section>

      <section style={cardStyle}>
        <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>商品</h3>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 12,
          }}
        >
          <div style={productStyle}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 30, lineHeight: 1 }} aria-hidden>
                🎫
              </span>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>补签卡</div>
                <div style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
                  已持有 {canTransact ? makeupCards : "—"} 张
                </div>
              </div>
            </div>
            <p style={{ margin: "12px 0", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
              用于连胜日历补签历史漏签日期。补签需先完成 20 题专属挑战，挑战成功才消耗 1 张卡；失败或退出不扣卡。
            </p>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 700 }}>
                {MAKEUP_CARD_PRICE} <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>にま币 / 张</span>
              </span>
              <button
                type="button"
                className="btn-primary"
                disabled={!canTransact || busy || balance < MAKEUP_CARD_PRICE}
                onClick={() => setConfirmOpen(true)}
                style={{ minWidth: 96, opacity: canTransact && balance >= MAKEUP_CARD_PRICE ? 1 : 0.5 }}
              >
                兑换
              </button>
            </div>
          </div>

          <div style={{ ...productStyle, opacity: 0.65 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 30, lineHeight: 1 }} aria-hidden>
                🪙
              </span>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700 }}>词元卡</div>
                <div style={{ fontSize: 12, color: "var(--text-tertiary)" }}>即将开放</div>
              </div>
            </div>
            <p style={{ margin: "12px 0", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
              本次暂不开放兑换，后续开发 AI 词元消耗系统时上线。
            </p>
            <button type="button" disabled style={{ ...secondaryButtonStyle, opacity: 0.6 }}>
              暂不开放
            </button>
          </div>
        </div>
      </section>

      {wallet && wallet.ledger.length > 0 && (
        <section style={cardStyle}>
          <h3 style={{ margin: "0 0 10px", fontSize: 16 }}>收支流水</h3>
          <div style={{ display: "grid", gap: 6 }}>
            {wallet.ledger.slice(0, 20).map((item) => (
              <div
                key={item.eventId}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  fontSize: 13,
                  padding: "6px 0",
                  borderBottom: "1px solid var(--border-muted)",
                }}
              >
                <span style={{ color: "var(--text-secondary)" }}>
                  {item.reason === "practice_reward" ? "练习奖励" : "商城兑换"}
                </span>
                <span style={{ color: item.delta > 0 ? "var(--success)" : "var(--danger)", fontWeight: 600 }}>
                  {item.delta > 0 ? `+${item.delta}` : item.delta}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {message && (
        <p
          role="status"
          style={{
            margin: 0,
            padding: "10px 14px",
            borderRadius: 6,
            fontSize: 14,
            backgroundColor: message.ok ? "var(--success-bg)" : "var(--danger-bg)",
            color: message.ok ? "var(--success)" : "var(--danger)",
          }}
        >
          {message.text}
        </p>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="确认兑换补签卡？"
        message={`将消耗 ${MAKEUP_CARD_PRICE} にま币兑换 1 张补签卡，兑换后余额由云端立即扣减。`}
        confirmLabel="确认兑换"
        cancelLabel="再想想"
        onConfirm={() => void doPurchase()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

const statBoxStyle: React.CSSProperties = {
  backgroundColor: "var(--surface-subtle)",
  border: "1px solid var(--border-muted)",
  borderRadius: 8,
  padding: "12px 14px",
};
const statLabelStyle: React.CSSProperties = { fontSize: 12, color: "var(--text-secondary)" };
const statValueStyle: React.CSSProperties = { fontSize: 22, fontWeight: 700, marginTop: 4 };
const productStyle: React.CSSProperties = {
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: 16,
  backgroundColor: "var(--surface-subtle)",
  display: "flex",
  flexDirection: "column",
  justifyContent: "space-between",
};
const secondaryButtonStyle: React.CSSProperties = {
  minHeight: 36,
  padding: "6px 14px",
  fontSize: 14,
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface)",
  color: "var(--text-secondary)",
  cursor: "not-allowed",
};
