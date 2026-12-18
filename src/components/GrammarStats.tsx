import { useMemo } from "react";
import { GRAMMAR_KIND_LABELS, type GrammarQuestionKind } from "../grammar/types";
import {
  loadGrammarProgress,
  type GrammarProgress,
  type GrammarRecentResult,
} from "../storage/grammarProgress";
import { formatClock } from "../training/format";

const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: 16,
};

function accuracyLabel(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

interface GrammarStatsProps {
  /** 练习结束后递增，触发重新读取本地统计 */
  refreshKey?: number;
}

/** 语法活用独立统计：正确率、局数、题数、用时与最近记录（含解析） */
export default function GrammarStats({ refreshKey = 0 }: GrammarStatsProps) {
  const progress: GrammarProgress = useMemo(
    () => loadGrammarProgress(),
    [refreshKey],
  );
  const accuracy =
    progress.totalQuestions === 0 ? 0 : progress.correctAnswers / progress.totalQuestions;
  const best = progress.recentResults.reduce(
    (max, record) => Math.max(max, record.accuracy),
    0,
  );

  return (
    <section style={{ ...cardStyle, display: "grid", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>语法活用统计</h2>
        <span style={{ fontSize: 13, color: "var(--text-tertiary)" }}>
          与变形训练、形辩训练分开统计
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
          gap: 10,
        }}
      >
        <Stat label="正确率" value={accuracyLabel(accuracy)} />
        <Stat label="已完成局数" value={`${progress.totalSessions}`} />
        <Stat label="累计题数" value={`${progress.totalQuestions}`} />
        <Stat label="累计用时" value={formatClock(progress.totalElapsedMs)} />
        <Stat label="最佳单局" value={accuracyLabel(best)} />
      </div>

      <div style={{ display: "grid", gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>最近记录</h3>
        {progress.recentResults.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-tertiary)" }}>
            还没有记录，完成一局后这里会显示成绩与逐题解析。
          </p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
            {progress.recentResults.map((record, index) => (
              <RecordItem key={`${record.date}-${index}`} record={record} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        border: "1px solid var(--border)",
        borderRadius: 6,
        padding: "10px 12px",
        backgroundColor: "var(--surface-subtle)",
      }}
    >
      <div style={{ fontSize: 12, color: "var(--text-tertiary)" }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </div>
    </div>
  );
}

/** 单条记录：默认折叠，展开后看逐题解析 */
function RecordItem({ record }: { record: GrammarRecentResult }) {
  const details = record.details ?? [];
  return (
    <li
      className="list-in"
      style={{
        border: "1px solid var(--border)",
        borderRadius: 6,
        padding: "10px 12px",
        backgroundColor: "var(--surface-subtle)",
      }}
    >
      <details>
        <summary style={{ cursor: "pointer", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "baseline" }}>
          <b style={{ fontSize: 14 }}>{record.setTitle}</b>
          <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>{record.date}</span>
          <span style={{ fontSize: 13 }}>
            {record.correctAnswers}/{record.totalQuestions} 题 · {accuracyLabel(record.accuracy)} ·{" "}
            {formatClock(record.elapsedMs)}
          </span>
          {details.length === 0 && (
            <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>（旧记录无逐题明细）</span>
          )}
        </summary>
        {details.length > 0 && (
          <ol style={{ margin: "10px 0 0", paddingLeft: 20, display: "grid", gap: 8 }}>
            {details.map((detail) => (
              <li key={detail.questionId} style={{ fontSize: 13, lineHeight: 1.7 }}>
                <span
                  style={{
                    color: detail.correct ? "var(--success)" : "var(--danger)",
                    fontWeight: 600,
                  }}
                >
                  {detail.correct ? "✓" : "✗"}
                </span>{" "}
                <span style={{ color: "var(--text-tertiary)" }}>
                  [{GRAMMAR_KIND_LABELS[detail.kind as GrammarQuestionKind] ?? detail.kind}]
                </span>{" "}
                {detail.prompt}
                <div style={{ color: "var(--text-secondary)" }}>
                  你的答案：{detail.userAnswer || "（空）"} · 正确答案：{detail.answer}
                </div>
                {detail.explanation && (
                  <div style={{ color: "var(--text-tertiary)" }}>解析：{detail.explanation}</div>
                )}
              </li>
            ))}
          </ol>
        )}
      </details>
    </li>
  );
}
