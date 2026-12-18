import { useEffect, useRef, useState } from "react";
import { VERB_TYPE_LABELS } from "../domain/conjugate";
import { TYPE_JUDGE_STEPS } from "../domain/guides";
import type { VerbType } from "../domain/types";
import { checkClassify, type ClassifyQuestion } from "../quiz/classification";
import { playSound } from "../audio/sound";
import { loadProgress } from "../storage/persistence";
import RubyText from "./RubyText";

/** 次要按钮（提示 / 看答案）样式 */
const secondaryBtnStyle: React.CSSProperties = {
  minHeight: 40,
  padding: "8px 18px",
  fontSize: 15,
  border: "1px solid var(--border)",
  borderRadius: 6,
  cursor: "pointer",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
};

interface ClassifyQuestionCardProps {
  question: ClassifyQuestion;
  /** 判分瞬间回调（每题一次），带上用户选择的类型标签 */
  onAnswered?: (isCorrect: boolean, chosenLabel: string) => void;
  onContinue: () => void;
  continueLabel?: string;
}

/** 形辩答题卡：给出动词 → 在四个类型中选一个 → 即时判分 → 继续 */
export default function ClassifyQuestionCard({
  question,
  onAnswered,
  onContinue,
  continueLabel = "下一题",
}: ClassifyQuestionCardProps) {
  const [selected, setSelected] = useState<VerbType | null>(null);
  const [result, setResult] = useState<boolean | null>(null);
  /** 提示面板：展示动词类型判别方式，使用提示不影响正确率 */
  const [hintOpen, setHintOpen] = useState(false);
  const [prefs] = useState(() => loadProgress().preferences);
  const continueRef = useRef<HTMLButtonElement>(null);

  const choose = (type: VerbType) => {
    if (result !== null) return;
    const ok = checkClassify(type, question.answer);
    const volume = loadProgress().soundVolume;
    playSound(ok ? "correct" : "wrong", volume);
    setSelected(type);
    setResult(ok);
    onAnswered?.(ok, VERB_TYPE_LABELS[type]);
  };

  /** 看答案：直接判定为答错（计入正确率与错题本），并高亮正确类型 */
  const reveal = () => {
    if (result !== null) return;
    playSound("wrong", loadProgress().soundVolume);
    setResult(false);
    onAnswered?.(false, "看答案");
  };

  // 判分后聚焦「继续」，回车即可进入下一题
  useEffect(() => {
    if (result !== null) continueRef.current?.focus();
  }, [result]);

  const judged = result !== null;

  return (
    <section
      className="fade-slide-in"
      style={{
        backgroundColor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: 24,
      }}
    >
      <span
        style={{
          display: "inline-block",
          backgroundColor: "var(--accent-bg)",
          color: "var(--accent)",
          borderRadius: 12,
          padding: "2px 12px",
          fontSize: 14,
          fontWeight: 600,
        }}
      >
        判断动词类型
      </span>

      <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "16px 0 4px" }}>
        <h2 style={{ margin: 0, fontSize: 40 }}>
          <RubyText
            kanji={question.verb.kanji}
            kana={question.verb.kana}
            showReading={prefs.showFurigana}
          />
        </h2>
      </div>
      <p style={{ margin: "0 0 16px", color: "var(--text-secondary)" }}>
        {question.verb.meaning}
      </p>

      <p style={{ margin: "0 0 8px" }}>请选择它的动词类型：</p>

      <div className="choice-grid">
        {question.options.map((type) => {
          const isAnswer = type === question.answer;
          let bg = "var(--surface)";
          let border = "var(--border)";
          if (judged && isAnswer) {
            bg = "var(--success-bg)";
            border = "var(--success-border)";
          } else if (judged && type === selected) {
            bg = "var(--danger-bg)";
            border = "var(--danger)";
          } else if (judged) {
            bg = "var(--surface-subtle)";
          }
          return (
            <button
              key={type}
              onClick={() => choose(type)}
              disabled={judged}
              className={
                judged
                  ? isAnswer
                    ? "judged-correct"
                    : type === selected
                      ? "judged-wrong"
                      : undefined
                  : undefined
              }
              style={{
                fontSize: 22,
                padding: "14px 8px",
                backgroundColor: bg,
                border: `2px solid ${border}`,
                borderRadius: 8,
                cursor: judged ? "default" : "pointer",
                color: "var(--text)",
                opacity: judged && !isAnswer && type !== selected ? 0.55 : 1,
              }}
            >
              {VERB_TYPE_LABELS[type]}
            </button>
          );
        })}
      </div>

      <div
        className={hintOpen && !judged ? "expandable expandable-open" : "expandable"}
        aria-hidden={!(hintOpen && !judged)}
      >
        <div className="expandable-inner">
          <div
            style={{
              padding: "10px 14px",
              borderRadius: 6,
              border: "1px solid var(--border)",
              backgroundColor: "var(--surface-subtle)",
              fontSize: 14,
              lineHeight: 1.7,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 4 }}>
              提示 · 先判断「する／来る」，再看词尾
            </div>
            <ol style={{ margin: 0, paddingLeft: 20 }}>
              {TYPE_JUDGE_STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <div style={{ marginTop: 4, fontSize: 12, color: "var(--text-tertiary)" }}>
              使用提示不影响本局正确率。
            </div>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
        {judged ? (
          <button
            ref={continueRef}
            onClick={onContinue}
            className="btn-primary"
            style={{ minWidth: 120 }}
          >
            {continueLabel}
          </button>
        ) : (
          <>
            <button
              onClick={() => setHintOpen((open) => !open)}
              aria-expanded={hintOpen}
              style={secondaryBtnStyle}
            >
              {hintOpen ? "收起提示" : "提示"}
            </button>
            <button onClick={reveal} style={secondaryBtnStyle}>
              看答案
            </button>
          </>
        )}
      </div>

      {judged && (
        <p
          className="feedback-in"
          style={{
            marginTop: 16,
            marginBottom: 0,
            padding: "10px 14px",
            borderRadius: 6,
            fontSize: 16,
            ...(result
              ? {
                  backgroundColor: "var(--success-bg)",
                  color: "var(--success)",
                  border: "1px solid var(--success-border)",
                }
              : {
                  backgroundColor: "var(--danger-bg)",
                  color: "var(--danger)",
                  border: "1px solid var(--danger)",
                }),
          }}
        >
          {result ? (
            "回答正确！"
          ) : (
            <>
              正确答案：<b>{VERB_TYPE_LABELS[question.answer]}</b>
            </>
          )}
        </p>
      )}
    </section>
  );
}
