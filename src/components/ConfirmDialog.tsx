import { useEffect, useRef } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** 通用二次确认弹窗（练习中途退出等防误触场景） */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "确认退出",
  cancelLabel = "继续练习",
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onCancel}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        backgroundColor: "rgba(0, 0, 0, 0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        className="result-pop"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 380,
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 24,
          boxShadow: "0 12px 40px rgba(0, 0, 0, 0.35)",
        }}
      >
        <h2 id="confirm-dialog-title" style={{ margin: "0 0 8px", fontSize: 18 }}>
          {title}
        </h2>
        <p style={{ margin: "0 0 20px", fontSize: 14, lineHeight: 1.7, color: "var(--text-secondary)" }}>
          {message}
        </p>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            style={{
              minHeight: 40,
              padding: "8px 18px",
              fontSize: 14,
              borderRadius: 6,
              border: "1px solid var(--border)",
              backgroundColor: "var(--surface-subtle)",
              color: "var(--text)",
              cursor: "pointer",
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{
              minHeight: 40,
              padding: "8px 18px",
              fontSize: 14,
              borderRadius: 6,
              border: "1px solid var(--danger)",
              backgroundColor: "var(--danger-bg)",
              color: "var(--danger)",
              cursor: "pointer",
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
