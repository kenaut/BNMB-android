import { useState } from "react";
import { conjugate, CONJUGATABLE_FORMS, FORM_LABELS, type ConjugatableFormId } from "../domain/conjugate";
import { verbs } from "../data/verbs";
import { loadProgress } from "../storage/persistence";
import type { RecentResult, RecentResultQuestion, UserProgress } from "../storage/progress";
import { formatClock, formatPercent } from "../training/format";
import RubyText from "./RubyText";
import DataSettings from "./DataSettings";

const verbById = new Map(verbs.map((v) => [v.id, v]));

/** 学习进度：总体统计（含连续学习）+ 分形态正确率 + 弱项动词 + 历史成绩 + 数据管理 */
export default function StatsScreen() {
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [selected, setSelected] = useState<RecentResult | null>(null);
  const refresh = () => setProgress(loadProgress());

  const accuracy = progress.totalQuestions === 0 ? 0 : progress.correctAnswers / progress.totalQuestions;
  const bestAccuracy = progress.recentResults.reduce((m, r) => Math.max(m, r.accuracy), 0);

  const formStats = CONJUGATABLE_FORMS.map((f) => ({
    key: f as string,
    label: FORM_LABELS[f],
    ...(progress.forms[f as string] ?? { attempts: 0, correct: 0 }),
  })).filter((s) => s.attempts > 0);

  const weakVerbs = Object.entries(progress.verbs)
    .map(([key, c]) => ({ key, ...c, accuracy: c.attempts === 0 ? 0 : c.correct / c.attempts }))
    .filter((s) => s.attempts >= 2 && s.accuracy < 1)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts)
    .slice(0, 5);

  if (progress.totalSessions === 0) {
    return (
      <>
        <section style={cardStyle}>
          <p style={{ color: "var(--text-secondary)", textAlign: "center", margin: 0 }}>
            还没有训练记录。完成一次训练回合后，这里会显示正确率走势、弱项分析和历史成绩。
          </p>
        </section>
        <DataSettings onChanged={refresh} />
      </>
    );
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section style={cardStyle}>
        <h3 style={sectionTitleStyle}>总体进度</h3>
        <div style={statGridStyle}>
          <StatBox label="训练局数" value={String(progress.totalSessions)} />
          <StatBox label="累计题数" value={String(progress.totalQuestions)} />
          <StatBox label="总正确率" value={formatPercent(accuracy)} />
          <StatBox label="最佳单局" value={formatPercent(bestAccuracy)} />
          <StatBox label="累计用时" value={formatClock(progress.totalElapsedMs)} />
          <StatBox
            label="火花连胜"
            value={`🔥 ${progress.streak.current} 天`}
            sub={`最长 ${progress.streak.longest} 天`}
          />
        </div>
      </section>

      {formStats.length > 0 && (
        <section style={cardStyle}>
          <h3 style={sectionTitleStyle}>分形态正确率</h3>
          <div style={{ display: "grid", gap: 8 }}>
            {formStats.map((s) => (
              <AccuracyBar
                key={s.key}
                label={s.label}
                attempts={s.attempts}
                correct={s.correct}
                accuracy={s.correct / s.attempts}
              />
            ))}
          </div>
        </section>
      )}

      {weakVerbs.length > 0 && (
        <section style={cardStyle}>
          <h3 style={sectionTitleStyle}>需要复习的动词</h3>
          <div style={{ display: "grid", gap: 6 }}>
            {weakVerbs.map((s) => {
              const verb = verbById.get(s.key);
              return (
                <div
                  key={s.key}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}
                >
                  <span style={{ fontSize: 18 }}>
                    {verb ? <RubyText kanji={verb.kanji} kana={verb.kana} /> : s.key}
                    <span style={{ color: "var(--text-secondary)", fontSize: 13, marginLeft: 8 }}>
                      {verb?.meaning ?? ""}
                    </span>
                  </span>
                  <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                    <b style={{ color: s.accuracy < 0.5 ? "var(--danger)" : "var(--warning)" }}>
                      {formatPercent(s.accuracy)}
                    </b>
                    <span style={{ color: "var(--text-tertiary)", fontSize: 13 }}>
                      （{s.correct}/{s.attempts}）
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section style={cardStyle}>
        <h3 style={sectionTitleStyle}>最近成绩</h3>
        <p style={{ margin: "-4px 0 10px", fontSize: 13, color: "var(--text-tertiary)" }}>
          点击任意一局可查看逐题作答与答案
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
                <b style={{ color: r.accuracy >= 0.8 ? "var(--success)" : r.accuracy >= 0.5 ? "var(--warning)" : "var(--danger)" }}>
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

      <DataSettings onChanged={refresh} />

      {selected && <RecentResultDialog result={selected} onClose={() => setSelected(null)} />}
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

function StatBox({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "12px 8px", backgroundColor: "var(--surface-subtle)", textAlign: "center" }}>
      <div style={{ fontSize: 20, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      <div style={{ color: "var(--text-secondary)", fontSize: 13, marginTop: 4 }}>
        {label}
        {sub && <div style={{ fontSize: 12, color: "var(--text-tertiary)" }}>{sub}</div>}
      </div>
    </div>
  );
}

function AccuracyBar({
  label,
  attempts,
  correct,
  accuracy,
}: {
  label: string;
  attempts: number;
  correct: number;
  accuracy: number;
}) {
  const percent = Math.round(accuracy * 100);
  const color = accuracy >= 0.8 ? "var(--success-strong)" : accuracy >= 0.5 ? "var(--warning)" : "var(--danger)";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <span style={{ width: 56, flexShrink: 0 }}>{label}</span>
      <div style={{ flex: 1, height: 10, backgroundColor: "var(--border-muted)", borderRadius: 5, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${percent}%`, backgroundColor: color }} />
      </div>
      <span style={{ width: 96, flexShrink: 0, textAlign: "right", fontVariantNumeric: "tabular-nums", fontSize: 14 }}>
        <b style={{ color }}>{percent}%</b>
        <span style={{ color: "var(--text-tertiary)" }}>（{correct}/{attempts}）</span>
      </span>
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
  maxWidth: 560,
  maxHeight: "82vh",
  overflowY: "auto",
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: 20,
};

const closeButtonStyle: React.CSSProperties = {
  border: "none",
  background: "none",
  color: "var(--text-secondary)",
  fontSize: 18,
  cursor: "pointer",
  padding: 4,
  lineHeight: 1,
};

const detailRowStyle: React.CSSProperties = {
  border: "1px solid var(--border-muted)",
  borderRadius: 8,
  padding: "10px 12px",
  backgroundColor: "var(--surface-subtle)",
};

const detailLabelStyle: React.CSSProperties = {
  color: "var(--text-tertiary)",
  fontSize: 12,
  marginRight: 8,
  display: "inline-block",
  minWidth: 56,
};

const detailMetaStyle: React.CSSProperties = {
  color: "var(--text-secondary)",
  fontSize: 13,
  marginLeft: 6,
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

/** 单局成绩详情：逐题展示题目、用户作答、正确答案与对错 */
function RecentResultDialog({ result, onClose }: { result: RecentResult; onClose: () => void }) {
  const details = result.details ?? [];
  return (
    <div style={overlayStyle} className="overlay-fade" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="训练成绩详情"
        className="modal-pop"
        style={dialogStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 17 }}>{result.date} 训练成绩</h3>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
              {result.correctAnswers}/{result.totalQuestions} 题 · 正确率 {formatPercent(result.accuracy)} · 用时{" "}
              {formatClock(result.elapsedMs)}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭成绩详情" style={closeButtonStyle}>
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
              <DetailRow key={`${d.verbId}-${d.form}-${i}`} index={i} detail={d} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** 单题明细：题目 / 用户答案 / 正确答案 / 对错 */
function DetailRow({ index, detail }: { index: number; detail: RecentResultQuestion }) {
  const verb = verbById.get(detail.verbId);
  const formLabel = FORM_LABELS[detail.form as ConjugatableFormId] ?? detail.form;
  const conjugated =
    verb && CONJUGATABLE_FORMS.includes(detail.form as ConjugatableFormId)
      ? conjugate(verb, detail.form as ConjugatableFormId)
      : null;

  let questionNode: React.ReactNode = detail.verbId;
  let answerNode: React.ReactNode = "—";
  if (verb) {
    if (detail.direction === "forward") {
      questionNode = (
        <>
          <RubyText kanji={verb.kanji} kana={verb.kana} />
          <span style={detailMetaStyle}>→ {formLabel}</span>
        </>
      );
      answerNode = conjugated ? (
        <RubyText kanji={conjugated.kanji} kana={conjugated.kana} />
      ) : (
        "—"
      );
    } else {
      questionNode = (
        <>
          {conjugated ? <RubyText kanji={conjugated.kanji} kana={conjugated.kana} /> : formLabel}
          <span style={detailMetaStyle}>→ 辞书形</span>
        </>
      );
      answerNode = <RubyText kanji={verb.kanji} kana={verb.kana} />;
    }
  }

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
          <span style={detailLabelStyle}>题目</span>
          {questionNode}
        </div>
        <div>
          <span style={detailLabelStyle}>你的答案</span>
          {detail.userAnswer ?? "未记录"}
        </div>
        <div>
          <span style={detailLabelStyle}>正确答案</span>
          {answerNode}
        </div>
      </div>
    </div>
  );
}
