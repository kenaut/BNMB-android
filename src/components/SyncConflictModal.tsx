import { useEffect, useState } from "react";
import {
  CONFLICT_RESOLUTION_TEXT,
  requiresOverwriteConfirm,
  type ConflictResolution,
  type DataSummary,
} from "../sync/conflict";
import { useSync } from "../sync/SyncProvider";

const SUMMARY_FIELDS: Array<{ key: keyof DataSummary; label: string }> = [
  { key: "totalQuestions", label: "累计题数" },
  { key: "correctAnswers", label: "答对题数" },
  { key: "totalSessions", label: "训练次数" },
  { key: "checkinDays", label: "签到天数" },
  { key: "recentCount", label: "最近成绩" },
];

/**
 * 本地 / 云端数据冲突弹窗。
 * 用户未做出选择前，同步保持暂停，不会上传或覆盖任何一方的数据。
 * 「保留本地」「保留云端」属于覆盖操作，需要二次确认。
 */
export default function SyncConflictModal() {
  const { conflict, resolveConflict } = useSync();
  const [confirming, setConfirming] = useState<ConflictResolution | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setConfirming(null);
    setError(null);
  }, [conflict]);

  if (!conflict) return null;

  const pick = (resolution: ConflictResolution) => {
    setError(null);
    if (requiresOverwriteConfirm(resolution)) {
      setConfirming(resolution);
      return;
    }
    void run(resolution);
  };

  const run = async (resolution: ConflictResolution) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await resolveConflict(resolution);
      setConfirming(null);
    } catch {
      setError("操作失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  };

  const crossAccount = conflict.kind === "cross-account";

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
        zIndex: 110,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="处理本地与云端的数据差异"
        className="modal-pop"
        style={{
          backgroundColor: "var(--surface)",
          borderRadius: 12,
          padding: 24,
          maxWidth: 560,
          width: "100%",
          maxHeight: "88vh",
          overflowY: "auto",
        }}
      >
        <h2 style={{ margin: "0 0 6px", fontSize: 20 }}>已暂停同步：需要你确认数据处理方式</h2>
        <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
          {crossAccount
            ? `当前设备上的数据最近属于账号「${conflict.ownerUsername ?? "未知账号"}」，与当前登录账号不一致。为避免把其他账号的数据写入当前账号，请选择处理方式。`
            : "当前设备上有本地数据，云端账号也已有数据。为避免重复计数或数据丢失，请选择处理方式。"}
          在你完成选择前，不会自动上传或覆盖任何一方数据。
        </p>

        <SummaryTable local={conflict.local} cloud={conflict.cloud} />

        <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
          <OptionButton
            title={CONFLICT_RESOLUTION_TEXT["keep-local"]}
            desc="以当前设备数据为准，上传并覆盖云端的对应数据。云端原有数据会被替换。"
            onClick={() => pick("keep-local")}
            disabled={busy}
          />
          <OptionButton
            title={CONFLICT_RESOLUTION_TEXT["keep-cloud"]}
            desc="以云端数据为准，下载并替换当前设备的数据。本机原有数据会被替换。"
            onClick={() => pick("keep-cloud")}
            disabled={busy}
          />
          <OptionButton
            title={CONFLICT_RESOLUTION_TEXT.merge}
            desc="签到取并集，最近成绩按稳定 ID 去重，个人设置按最近修改时间取一方，统计按设备基线与增量合并，避免重复计数。"
            onClick={() => pick("merge")}
            disabled={busy}
          />
        </div>

        <p style={{ margin: "14px 0 0", fontSize: 12, color: "var(--text-tertiary)", lineHeight: 1.6 }}>
          无法自动安全合并的内容会以你选择的处理方式为准，不会静默覆盖。TTS API Key 等密钥始终只保存在本机，不参与同步。
        </p>

        {confirming && (
          <div
            role="alert"
            style={{
              marginTop: 16,
              padding: "12px 14px",
              borderRadius: 6,
              border: "1px solid var(--danger)",
              backgroundColor: "var(--danger-bg)",
              display: "grid",
              gap: 10,
              fontSize: 13,
              lineHeight: 1.6,
            }}
          >
            <strong style={{ color: "var(--danger)" }}>
              {confirming === "keep-local"
                ? "确认覆盖云端数据？"
                : "确认覆盖当前设备的数据？"}
            </strong>
            <span style={{ color: "var(--text-secondary)" }}>
              {confirming === "keep-local"
                ? "云端该账号现有的统计、签到、最近成绩与设置将被当前设备的数据替换，此操作无法自动撤销。"
                : "当前设备现有的统计、签到、最近成绩与设置将被云端数据替换，此操作无法自动撤销。"}
            </span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => void run(confirming)}
                disabled={busy}
                style={{
                  minHeight: 34,
                  padding: "4px 14px",
                  fontSize: 13,
                  borderRadius: 6,
                  border: "1px solid var(--danger)",
                  backgroundColor: "var(--danger)",
                  color: "#fff",
                  cursor: "pointer",
                }}
              >
                {busy ? "处理中…" : "确认覆盖"}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(null)}
                disabled={busy}
                style={secondaryButtonStyle}
              >
                取消
              </button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" style={{ margin: "12px 0 0", fontSize: 13, color: "var(--danger)" }}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function SummaryTable({ local, cloud }: { local: DataSummary; cloud: DataSummary }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr auto auto",
        gap: "6px 14px",
        fontSize: 13,
        padding: "12px 14px",
        borderRadius: 6,
        border: "1px solid var(--border-muted)",
        backgroundColor: "var(--surface-subtle)",
      }}
    >
      <span style={{ color: "var(--text-tertiary)" }}>数据概况</span>
      <span style={{ color: "var(--text-secondary)", textAlign: "right" }}>本机</span>
      <span style={{ color: "var(--text-secondary)", textAlign: "right" }}>云端</span>
      {SUMMARY_FIELDS.map((field) => (
        <span key={field.key} style={{ display: "contents" }}>
          <span style={{ color: "var(--text-secondary)" }}>{field.label}</span>
          <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{local[field.key]}</span>
          <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{cloud[field.key]}</span>
        </span>
      ))}
    </div>
  );
}

function OptionButton({
  title,
  desc,
  onClick,
  disabled,
}: {
  title: string;
  desc: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        textAlign: "left",
        cursor: disabled ? "not-allowed" : "pointer",
        backgroundColor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: "12px 16px",
        color: "var(--text)",
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <span style={{ fontSize: 15, fontWeight: 600 }}>{title}</span>
      <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.6 }}>{desc}</p>
    </button>
  );
}

const secondaryButtonStyle: React.CSSProperties = {
  minHeight: 34,
  padding: "4px 14px",
  fontSize: 13,
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
  cursor: "pointer",
};
