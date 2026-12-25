import { useState } from "react";
import ConfirmDialog from "./ConfirmDialog";
import type { ConjugatableFormId } from "../domain/conjugate";
import type { VerbLevel } from "../domain/types";
import { filterVerbsByLevels } from "../data/verbs";
import { createQuestion, type DirectionMode, type Question } from "../quiz/quiz";
import { loadProgress } from "../storage/persistence";
import { addWrongEntry } from "../storage/wrongbook";
import { resolveQuestionForms } from "../training/mastery";
import QuestionCard from "./QuestionCard";

interface QuizProps {
  /** 自选变形范围（空/不传 = 按练习模式默认范围） */
  forms?: ConjugatableFormId[];
  /** 单词等级范围（空/不传 = 全部级别） */
  levels?: readonly VerbLevel[];
  /** 出题方向（默认双向混合） */
  directionMode?: DirectionMode;
  onBack?: () => void;
}

/** 自由练习：指定等级与形态范围的词库 + 混合题型与方向 */
function nextQuestion(
  forms?: ConjugatableFormId[],
  levels?: readonly VerbLevel[],
  directionMode: DirectionMode = "both",
): Question {
  // 自选形态需与当前模式的可用范围取交集：闯关模式下不会逆向考未解锁形态
  const scope = resolveQuestionForms(loadProgress(), forms);
  const direction =
    directionMode === "reverse-only"
      ? "reverse"
      : directionMode === "forward-only"
        ? "forward"
        : Math.random() < 0.5
          ? "reverse"
          : "forward";
  return createQuestion(
    filterVerbsByLevels(levels),
    scope,
    Math.random,
    Math.random() < 0.5 ? "choice" : "input",
    direction,
  );
}

/** 自由练习（不计分、不限题数）：原有功能，改为复用 QuestionCard */
export default function Quiz({ forms, levels, directionMode = "both", onBack }: QuizProps) {
  const [question, setQuestion] = useState<Question>(() =>
    nextQuestion(forms, levels, directionMode),
  );
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div>
      {onBack && (
        <button
          onClick={() => setConfirmOpen(true)}
          style={{
            marginBottom: 12,
            border: "none",
            background: "none",
            color: "var(--accent)",
            cursor: "pointer",
            fontSize: 14,
            padding: 0,
          }}
        >
          ← 返回首页
        </button>
      )}
      <QuestionCard
        key={`${question.verb.id}-${question.form}-${question.direction}-${question.kind}`}
        question={question}
        onAnswered={(ok) => {
          // 自由练习中答错的题同样收录到错题本
          if (!ok) addWrongEntry(question);
        }}
        onContinue={() => setQuestion(nextQuestion(forms, levels, directionMode))}
      />
      <ConfirmDialog
        open={confirmOpen}
        title="退出自由练习？"
        message="退出后将返回首页，本轮练习进度不会保留。确定要退出吗？"
        onConfirm={() => {
          setConfirmOpen(false);
          onBack?.();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
