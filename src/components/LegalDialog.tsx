import { LEGAL_DOCUMENTS, type LegalDocument } from "../legal/documents";

/** 协议 / 隐私政策弹窗（内容来自 src/legal/documents.ts） */
export default function LegalDialog({
  doc,
  onClose,
}: {
  doc: LegalDocument["id"] | null;
  onClose: () => void;
}) {
  if (!doc) return null;
  const document = LEGAL_DOCUMENTS[doc];

  return (
    <div
      className="overlay-fade"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 120,
        backgroundColor: "var(--overlay)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={document.title}
        className="modal-pop"
        onClick={(event) => event.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 680,
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "var(--surface)",
          borderRadius: 12,
          border: "1px solid var(--border)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "16px 20px",
            borderBottom: "1px solid var(--border)",
          }}
        >
          <h2 style={{ margin: 0, fontSize: 18 }}>{document.title}</h2>
          <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>更新于 {document.updatedAt}</span>
          <button
            onClick={onClose}
            aria-label="关闭"
            style={{
              marginLeft: "auto",
              border: "1px solid var(--border)",
              backgroundColor: "var(--surface-subtle)",
              color: "var(--text)",
              borderRadius: 6,
              minHeight: 32,
              padding: "2px 14px",
              cursor: "pointer",
              fontSize: 13,
            }}
          >
            关闭
          </button>
        </div>
        <div style={{ padding: "16px 20px 24px", overflowY: "auto", lineHeight: 1.75, fontSize: 14 }}>
          <p style={{ margin: "0 0 16px", color: "var(--text-secondary)" }}>{document.intro}</p>
          {document.sections.map((section) => (
            <section key={section.heading} style={{ marginBottom: 16 }}>
              <h3 style={{ margin: "0 0 6px", fontSize: 15 }}>{section.heading}</h3>
              {section.paragraphs.map((text) => (
                <p key={text} style={{ margin: "0 0 8px", color: "var(--text-secondary)" }}>
                  {text}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
