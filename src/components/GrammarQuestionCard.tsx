import { useEffect, useMemo, useRef, useState } from "react";
import { playSound } from "../audio/sound";
import {
  GRAMMAR_KIND_LABELS,
  checkGrammarAnswer,
  isChoiceQuestion,
  type GrammarQuestion,
} from "../grammar/types";
import { loadProgress } from "../storage/persistence";
import { isTtsReady, loadTtsConfig } from "../tts/config";
import { playSpeech } from "../tts/speech";
import AnnotatedRuby from "./AnnotatedRuby";
import { useImeEnter } from "./useImeEnter";

/** 朗读喇叭图标 */
function SpeakerIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 9.5v5h3.5L12.5 18V6L7.5 9.5H4z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const secondaryBtnStyle: React.CSSProperties = {
  minHeight: 40,
  padding: "8px 16px",
  fontSize: 15,
  border: "1px solid var(--border)",
  borderRadius: 6,
  cursor: "pointer",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
};

/** 根据题型生成轻量提示：只给思路，不直接给出答案 */
function buildHints(question: GrammarQuestion): string[] {
  const hints: string[] = [];
  if (question.verb) hints.push(`先确认「${question.verb}」属于哪种动词，再进行活用。`);
  if (question.targetForm) hints.push(`目标语法是「${question.targetForm}」，注意它的前接形式。`);
  if (isChoiceQuestion(question.kind)) {
    hints.push("先看句子的主语与助词，判断动作方向，再用排除法。");
  } else if (question.kind === "conjugation_fill") {
    hints.push("只填括号里的动词变形／接续部分，不用写整句；汉字或假名均可。");
  } else {
    hints.push("输入转换／组合后的完整句子；汉字或假名均可，句末标点可省略。");
  }
  switch (question.kind) {
    case "context_choice":
      hints.push("注意受身、使役、条件等形式的语感差异。");
      break;
    case "conjugation_fill":
      hints.push("回忆动词类型（五段／一段／不规则）与目标形式的接续规则。");
      break;
    case "sentence_rewrite":
      hints.push("保持原句意思，只改变动词形式与必要的助词。");
      break;
    case "error_find":
      hints.push("逐段检查助词与动词活用，找出最不自然的一处。");
      break;
    case "sentence_combine":
      hints.push("先确定两句的主语关系，再套用目标语法连接。");
      break;
  }
  return hints;
}

interface GrammarQuestionCardProps {
  question: GrammarQuestion;
  /** 所属语法集标题 */
  setTitle: string;
  /** 判分瞬间回调（每题一次），带用户作答文本 */
  onAnswered?: (isCorrect: boolean, userAnswer: string) => void;
  onContinue: () => void;
  continueLabel?: string;
}

/**
 * 语法活用答题卡：五类题型（选择 / 填空 / 转换 / 错误识别 / 组合）。
 * 判分后展示正确答案与解析，并支持 TTS 朗读。
 */
export default function GrammarQuestionCard({
  question,
  setTitle,
  onAnswered,
  onContinue,
  continueLabel = "下一题",
}: GrammarQuestionCardProps) {
  const [input, setInput] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<boolean | null>(null);
  /** 提示面板：只给解题思路，使用提示不影响正确率 */
  const [hintOpen, setHintOpen] = useState(false);
  const [speakError, setSpeakError] = useState(false);
  const [tts] = useState(() => loadTtsConfig());
  const ttsReady = isTtsReady(tts);
  /** 做题偏好：是否显示振假名（与变形训练共用同一开关） */
  const [prefs] = useState(() => loadProgress().preferences);
  const autoSpokenRef = useRef(false);
  const continueRef = useRef<HTMLButtonElement>(null);
  const judged = result !== null;
  const choice = isChoiceQuestion(question.kind);
  const fillInBlank = question.kind === "conjugation_fill";
  /** 当前题目的提示条目 */
  const hints = useMemo(() => buildHints(question), [question]);
  /** 朗读文本：优先题库给的朗读文本，其次用原句 */
  const speakText = question.audioText || question.sentence;

  const playFeedback = (ok: boolean) => {
    playSound(ok ? "correct" : "wrong", loadProgress().soundVolume);
  };

  const speak = (text: string, silent = false) => {
    if (!ttsReady || !tts || text.trim() === "") return;
    setSpeakError(false);
    void playSpeech(text, tts).catch(() => {
      if (!silent) setSpeakError(true);
    });
  };

  const judge = (ok: boolean, userAnswer: string) => {
    setResult(ok);
    playFeedback(ok);
    onAnswered?.(ok, userAnswer);
  };

  const submit = () => {
    if (judged || input.trim() === "") return;
    judge(checkGrammarAnswer(input, question), input.trim());
  };

  const choose = (option: string) => {
    if (judged) return;
    setSelected(option);
    judge(checkGrammarAnswer(option, question), option);
  };

  /** 看答案：直接判定为答错（计入正确率与错题本），并高亮正确答案 */
  const reveal = () => {
    if (judged) return;
    setResult(false);
    playFeedback(false);
    onAnswered?.(false, "看答案");
  };

  const ime = useImeEnter(() => (judged ? onContinue() : submit()));

  // 进入题目时自动朗读一次（被浏览器拦截则静默）
  useEffect(() => {
    if (!ttsReady || autoSpokenRef.current) return;
    autoSpokenRef.current = true;
    speak(speakText, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 判分后聚焦继续按钮，回车进入下一题
  useEffect(() => {
    if (judged) continueRef.current?.focus();
  }, [judged]);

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
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span
          style={{
            display: "inline-block",
            backgroundColor: "var(--accent-bg)",
            color: "var(--accent)",
            borderRadius: 12,
            padding: "2px 12px",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {GRAMMAR_KIND_LABELS[question.kind]}
        </span>
        <span style={{ fontSize: 13, color: "var(--text-tertiary)" }}>{setTitle}</span>
        {ttsReady && (
          <button
            type="button"
            onClick={() => speak(speakText)}
            aria-label="朗读题目"
            title="朗读题目"
            style={{
              marginLeft: "auto",
              border: "1px solid var(--border)",
              background: "var(--surface-subtle)",
              color: "var(--text-secondary)",
              borderRadius: 6,
              padding: "4px 8px",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
          >
            <SpeakerIcon />
            朗读
          </button>
        )}
      </div>

      <p style={{ margin: "16px 0 8px", fontSize: 14, color: "var(--text-secondary)" }}>
        {question.prompt}
      </p>

      <h2 style={{ margin: "0 0 8px", fontSize: 22, lineHeight: 1.7 }}>
        <AnnotatedRuby
          annotated={question.sentenceRuby}
          fallback={question.sentence}
          showReading={prefs.showFurigana}
        />
      </h2>

      {prefs.showGrammarTranslation && question.translation && (
        <p style={{ margin: "0 0 12px", fontSize: 14, color: "var(--text-tertiary)" }}>
          句意：{question.translation}
        </p>
      )}

      {question.verb && (
        <p style={{ margin: "0 0 12px", fontSize: 15, color: "var(--text-secondary)" }}>
          目标动词：
          <b>
            <AnnotatedRuby
              annotated={question.verbRuby}
              fallback={question.verb}
              showReading={prefs.showFurigana}
            />
          </b>
          {question.targetForm && <> · 目标语法：<b>{question.targetForm}</b></>}
        </p>
      )}
      {!question.verb && question.targetForm && (
        <p style={{ margin: "0 0 12px", fontSize: 15, color: "var(--text-secondary)" }}>
          目标语法：<b>{question.targetForm}</b>
        </p>
      )}

      {choice ? (
        <div className="choice-grid">
          {question.choices.map((option, index) => {
            const isAnswer = checkGrammarAnswer(option, question);
            const isPicked = selected === option;
            let bg = "var(--surface)";
            let border = "var(--border)";
            if (judged && isAnswer) {
              bg = "var(--success-bg)";
              border = "var(--success-border)";
            } else if (judged && isPicked) {
              bg = "var(--danger-bg)";
              border = "var(--danger)";
            } else if (judged) {
              bg = "var(--surface-subtle)";
            }
            return (
              <button
                key={option}
                type="button"
                onClick={() => choose(option)}
                disabled={judged}
                className={
                  judged
                    ? isAnswer
                      ? "judged-correct"
                      : isPicked
                        ? "judged-wrong"
                        : undefined
                    : undefined
                }
                style={{
                  fontSize: 17,
                  padding: "14px 10px",
                  backgroundColor: bg,
                  border: `2px solid ${border}`,
                  borderRadius: 8,
                  cursor: judged ? "default" : "pointer",
                  color: "var(--text)",
                  opacity: judged && !isAnswer && !isPicked ? 0.55 : 1,
                  lineHeight: 1.5,
                }}
              >
                <AnnotatedRuby
                  annotated={question.choicesRuby?.[index]}
                  fallback={option}
                  showReading={prefs.showFurigana}
                />
              </button>
            );
          })}
        </div>
      ) : (
        <>
          <p style={{ margin: "0 0 6px", fontSize: 12, color: "var(--text-tertiary)" }}>
            {fillInBlank
              ? "作答范围：只填括号里的变形／接续，不要写整句"
              : "作答范围：写出完整句子（句号可省略）"}
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={ime.onKeyDown}
              disabled={judged}
              placeholder={fillInBlank ? "只填括号里的动词形式" : "输入完整句子"}
              aria-label="输入答案"
              style={{
                flex: "1 1 260px",
                minHeight: 44,
                padding: "8px 12px",
                fontSize: 17,
                borderRadius: 6,
                border: `2px solid ${
                  judged ? (result ? "var(--success-border)" : "var(--danger)") : "var(--border)"
                }`,
                backgroundColor: judged
                  ? result
                    ? "var(--success-bg)"
                    : "var(--danger-bg)"
                  : "var(--surface)",
                color: "var(--text)",
              }}
            />
            {!judged && (
              <button onClick={submit} className="btn-primary" style={{ minWidth: 100 }}>
                提交
              </button>
            )}
          </div>
        </>
      )}

      <div
        className={hintOpen && !judged ? "expandable expandable-open" : "expandable"}
        aria-hidden={!(hintOpen && !judged)}
      >
        <div className="expandable-inner">
          <div
            style={{
              marginTop: 12,
              padding: "10px 14px",
              borderRadius: 6,
              border: "1px solid var(--border)",
              backgroundColor: "var(--surface-subtle)",
              fontSize: 14,
              lineHeight: 1.7,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 4 }}>提示 · 解题思路</div>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {hints.map((hint) => (
                <li key={hint}>{hint}</li>
              ))}
            </ul>
            <div style={{ marginTop: 4, fontSize: 12, color: "var(--text-tertiary)" }}>
              使用提示不影响本局正确率。
            </div>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
        {judged ? (
          <>
            <button
              ref={continueRef}
              onClick={onContinue}
              className="btn-primary"
              style={{ minWidth: 120 }}
            >
              {continueLabel}
            </button>
            {ttsReady && (
              <button
                type="button"
                onClick={() => speak(question.answer)}
                style={secondaryBtnStyle}
              >
                朗读答案
              </button>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setHintOpen((open) => !open)}
              aria-expanded={hintOpen}
              style={secondaryBtnStyle}
            >
              {hintOpen ? "收起提示" : "提示"}
            </button>
            <button type="button" onClick={reveal} style={secondaryBtnStyle}>
              看答案
            </button>
          </>
        )}
      </div>

      {speakError && (
        <p style={{ marginTop: 8, marginBottom: 0, fontSize: 13, color: "var(--danger)" }}>
          朗读失败，请检查设置中的 AI 接入配置。
        </p>
      )}

      {judged && (
        <div className="feedback-in" style={{ marginTop: 16, display: "grid", gap: 10 }}>
          <p
            style={{
              margin: 0,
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
                正确答案：
                <b>
                  <AnnotatedRuby
                    annotated={question.answerRuby}
                    fallback={question.answer}
                    showReading={prefs.showFurigana}
                  />
                </b>
              </>
            )}
          </p>

          <div
            style={{
              padding: "12px 14px",
              borderRadius: 6,
              border: "1px solid var(--border)",
              backgroundColor: "var(--surface-subtle)",
              fontSize: 14,
              lineHeight: 1.8,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 4 }}>解析</div>
            <div>{question.explanation}</div>
          </div>
        </div>
      )}
    </section>
  );
}
