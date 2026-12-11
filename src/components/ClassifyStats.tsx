import { useState } from "react";
import { VERB_TYPE_LABELS } from "../domain/conjugate";
import { verbs } from "../data/verbs";
import {
  loadClassifyProgress,
  type ClassifyProgress,
  type ClassifyRecentResult,
  type ClassifyResultQuestion,
} from "../storage/classifyProgress";
import { formatClock, formatPercent } from "../training/format";

const VERB_BY_ID = new Map(verbs.map((v) => [v.id, v]));

/** 形辩独立统计：分类训练的正确率 / 局数 / 记录（与变形训练分开） */
export default function ClassifyStats() {
  const [progress] = useState<ClassifyProgress>(() => loadClassifyProgress());
  const [selected, setSelected] = useState<ClassifyRecentResult | null>(null);

  const accuracy =
    progress.totalQuestions === 0 ? 0 : progress.correctAnswers / progress.totalQuestions;
  const bestAccuracy = progress.recentResults.reduce((m, r) => Math.max(m, r.accuracy), 0);

  if (progress.totalSessions === 0) {
    return (
      <section style={cardStyle}>
        <h3 style={sectionTitleStyle}>分类训练统计</h3>
        <p style={{ color: "var(--text-secondary)", textAlign: "center", margin: 0 }}>
          还没有分类训练记录。完成一局形辩训练后，这里会显示独立的正确率与历史记录。
        </p>
      </section>
    );
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section style={cardStyle}>
        <h3 style={sectionTitleStyle}>分类训练统计</h3>
        <div style={statGridStyle}>
          <StatBox label="训练局数" value={String(progress.totalSessions)} />
          <StatBox label="累计题数" value={String(progress.totalQuestions)} />
          <StatBox label="总正确率" value={formatPercent(accuracy)} />
          <StatBox label="最佳单局" value={formatPercent(bestAccuracy)} />
          <StatBox label="累计用时" value={formatClock(progress.totalElapsedMs)} />
        </div>
      </section>

      <section style={cardStyle}>
        <h3 style={sectionTitleStyle}>分类训练记录</h3>
        <p style={{ margin: "-4px 0 10px", fontSize: 13, color: "var(--text-tertiary)" }}>
          与变形训练记录分开保存；点击任意一局可查看逐题作答
        </p>
        <div style={{ display: "grid", gap: 6 }}>
          {progress.recentResults.slice(0, 10).map((r, i) => (
            <button
              key={`${r.date}-${i}`}
              type="button"
              onClick={() => setSelected(r)}
              style={resultRowStyle}
            >
              <span style={{ color: "var(--text-secondary)" }}>{r.date}</span>
              <span>
                <b
                  style={{
                    color:
                      r.accuracy >= 0.8
                        ? "var(--success)"
                        : r.accuracy >= 0.5
                          ? "var(--warning)"
                          : "var(--danger)",
                  }}
                >
                  {formatPercent(r.accuracy)}
                </b>
                <span style={{ color: "var(--text-secondary)", marginLeft: 8 }}>
                  {r.correctAnswers}/{r.totalQuestions} 题 · {formatClock(r.elapsedMs)}
                </span>
                <span style={{ color: "var(--text-tertiary)", marginLeft: 8 }}>›</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {selected && <ClassifyResultDialog result={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: 20,
};

const sectionTitleStyle: React.CSSProperties = { margin: "0 0 12px", fontSize: 17 };

const statGridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
  gap: 10,
};

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: "12px 8px",
        backgroundColor: "var(--surface-subtle)",
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      <div style={{ color: "var(--text-secondary)", fontSize: 13, marginTop: 4 }}>{label}</div>
    </div>
  );
}

const resultRowStyle: React.CSSProperties = {
  width: "100%",
  display: "flex",
  justifyContent: "space-between",
  gap: 8,
  flexWrap: "wrap",
  padding: "8px 4px",
  border: "none",
  borderBottom: "1px solid var(--border-muted)",
  background: "none",
  color: "inherit",
  font: "inherit",
  textAlign: "left",
  cursor: "pointer",
  fontVariantNumeric: "tabular-nums",
};

const overlayStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  backgroundColor: "var(--overlay)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 16,
  zIndex: 60,
};

const dialogStyle: React.CSSProperties = {
  width: "100%",
  maxWidth: 520,
  maxHeight: "82vh",
  overflowY: "auto",
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: 20,
};

const detailRowStyle: React.CSSProperties = {
  border: "1px solid var(--border-muted)",
  borderRadius: 8,
  padding: "10px 12px",
  backgroundColor: "var(--surface-subtle)",
};

const badgeStyle: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  borderRadius: 10,
  padding: "1px 8px",
};

const correctBadgeStyle: React.CSSProperties = {
  ...badgeStyle,
  color: "var(--success)",
  backgroundColor: "var(--success-bg)",
};

const wrongBadgeStyle: React.CSSProperties = {
  ...badgeStyle,
  color: "var(--danger)",
  backgroundColor: "var(--danger-bg)",
};

/** 单局分类训练详情：逐题展示动词 / 正确类型 / 用户选择 / 对错 */
function ClassifyResultDialog({
  result,
  onClose,
}: {
  result: ClassifyRecentResult;
  onClose: () => void;
}) {
  const details = result.details ?? [];
  return (
    <div style={overlayStyle} className="overlay-fade" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="分类训练成绩详情"
        className="modal-pop"
        style={dialogStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17 }}>{result.date} 分类训练成绩</h3>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
              {result.correctAnswers}/{result.totalQuestions} 题 · 正确率 {formatPercent(result.accuracy)} · 用时{" "}
              {formatClock(result.elapsedMs)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭分类成绩详情"
            style={{
              border: "none",
              background: "none",
              color: "var(--text-secondary)",
              fontSize: 18,
              cursor: "pointer",
              padding: 4,
              lineHeight: 1,
            }}
          >
            ✕
          </button>
        </div>

        {details.length === 0 ? (
          <p style={{ margin: "16px 0 0", color: "var(--text-secondary)", fontSize: 14 }}>
            该局为旧版本记录，暂无逐题明细。
          </p>
        ) : (
          <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
            {details.map((d, i) => (
              <ClassifyDetailRow key={`${d.verbId}-${i}`} index={i} detail={d} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ClassifyDetailRow({
  index,
  detail,
}: {
  index: number;
  detail: ClassifyResultQuestion;
}) {
  const verb = VERB_BY_ID.get(detail.verbId);
  return (
    <div style={detailRowStyle}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <span style={{ fontSize: 13, color: "var(--text-tertiary)" }}>第 {index + 1} 题</span>
        <span style={detail.correct ? correctBadgeStyle : wrongBadgeStyle}>
          {detail.correct ? "✓ 正确" : "✗ 错误"}
        </span>
      </div>
      <div style={{ display: "grid", gap: 4, fontSize: 15 }}>
        <div>
          <span style={{ color: "var(--text-tertiary)", fontSize: 12, marginRight: 8 }}>动词</span>
          {verb ? `${verb.kanji}（${verb.kana}）` : detail.verbId}
        </div>
        <div>
          <span style={{ color: "var(--text-tertiary)", fontSize: 12, marginRight: 8 }}>你的答案</span>
          {detail.userAnswer ?? "未记录"}
        </div>
        <div>
          <span style={{ color: "var(--text-tertiary)", fontSize: 12, marginRight: 8 }}>正确答案</span>
          {verb ? VERB_TYPE_LABELS[verb.type] : "—"}
        </div>
      </div>
    </div>
  );
}
