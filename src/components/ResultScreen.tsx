import { useState } from "react";
import type { FormId } from "../domain/types";
import { FORM_LABELS } from "../domain/conjugate";
import type { Question } from "../quiz/quiz";
import type { SessionResult } from "../training/session";
import { coinsForSession } from "../economy/rules";
import { formatClock, formatPercent, formatSeconds } from "../training/format";
import { xpForSession } from "../training/xp";
import { loadProgress } from "../storage/persistence";
import RubyText from "./RubyText";

interface ResultScreenProps {
  result: SessionResult;
  /** 本回合题目（与 result.records 按答题顺序一一对应），用于逐题对错回顾 */
  questions?: Question[];
  onRestart: () => void;
  onHome: () => void;
}

/** 回合结果：正确率 / 答对数量 / 总用时 / 平均每题用时 + 逐题对错回顾 */
export default function ResultScreen({ result, questions, onRestart, onHome }: ResultScreenProps) {
  const allCorrect = result.correct === result.total;
  // 做题偏好：组件挂载时读取一次，控制逐题回顾里是否显示振假名
  const [prefs] = useState(() => loadProgress().preferences);
  // records 与题目顺序一致（第 i 条判分记录对应 questions[i]）
  const rows = questions?.length ? result.records.map((record, i) => ({ record, question: questions[i] })) : [];

  return (
    <section
      className="result-pop"
      style={{
        backgroundColor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: "32px 24px",
        textAlign: "center",
      }}
    >
      <h2 style={{ marginTop: 0 }}>{allCorrect ? "全部答对，太棒了！" : "训练完成！"}</h2>

      <div style={{ fontSize: 56, fontWeight: 700, color: "var(--success-strong)", lineHeight: 1.1 }}>
        {formatPercent(result.accuracy)}
      </div>
      <p style={{ color: "var(--text-secondary)", marginTop: 4 }}>正确率</p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: 12,
          marginTop: 20,
        }}
      >
        <StatBox label="答对题数" value={`${result.correct} / ${result.total}`} />
        <StatBox label="本局 XP" value={`+${xpForSession(result)}`} />
        <StatBox
          label="本局にま币"
          value={`+${coinsForSession("conjugation", result.total, result.correct)}`}
        />
        <StatBox label="总用时" value={formatClock(result.durationMs)} />
        <StatBox label="平均每题" value={formatSeconds(result.averageMs)} />
      </div>

      {rows.length > 0 && (
        <div style={{ marginTop: 24, textAlign: "left" }}>
          <h3 style={{ margin: "0 0 10px", fontSize: 16 }}>逐题回顾</h3>
          <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
            {rows.map(({ record, question }, i) => {
              const targetLabel = question
                ? FORM_LABELS[question.direction === "reverse" ? "dictionary" : question.form]
                : (FORM_LABELS[record.form as FormId] ?? record.form);
              const answerText = question ? (
                <RubyText
                  kanji={question.answer.kanji}
                  kana={question.answer.kana}
                  showReading={prefs.showFurigana}
                />
              ) : (
                "—"
              );
              return (
                <li
                  key={i}
                  className="list-in"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: `1px solid ${record.correct ? "var(--success-border)" : "var(--danger)"}`,
                    backgroundColor: record.correct ? "var(--success-bg)" : "var(--danger-bg)",
                  }}
                >
                  <span
                    style={{ color: "var(--text-secondary)", fontSize: 13, minWidth: 24 }}
                  >
                    {i + 1}.
                  </span>
                  <span
                    aria-label={record.correct ? "答对" : "答错"}
                    style={{
                      fontWeight: 700,
                      color: record.correct ? "var(--success)" : "var(--danger)",
                      minWidth: 18,
                    }}
                  >
                    {record.correct ? "✓" : "✗"}
                  </span>
                  <span style={{ flex: 1, fontSize: 18 }}>
                    {question ? (
                      <RubyText
                        kanji={question.given.kanji}
                        kana={question.given.kana}
                        showReading={prefs.showFurigana}
                      />
                    ) : (
                      record.verbId
                    )}
                    <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                      {" → "}
                      {targetLabel}：
                    </span>
                    <span style={{ fontWeight: 600 }}>{answerText}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div style={{ marginTop: 28, display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
        <button onClick={onRestart} className="btn-primary" style={{ minWidth: 140 }}>
          再来一局
        </button>
        <button
          onClick={onHome}
          style={{
            minWidth: 140,
            minHeight: 40,
            padding: "8px 24px",
            fontSize: 16,
            border: "1px solid var(--border)",
            borderRadius: 6,
            cursor: "pointer",
            backgroundColor: "var(--surface-subtle)",
            color: "var(--text)",
          }}
        >
          返回首页
        </button>
      </div>
    </section>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: "14px 8px",
        backgroundColor: "var(--surface-subtle)",
      }}
    >
      <div style={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      <div style={{ color: "var(--text-secondary)", fontSize: 13, marginTop: 4 }}>{label}</div>
    </div>
  );
}
