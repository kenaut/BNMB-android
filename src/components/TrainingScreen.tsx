import { useState } from "react";
import { getAccuracy, getCurrentNumber, type SessionState } from "../training/session";
import { formatClock } from "../training/format";
import ConfirmDialog from "./ConfirmDialog";
import QuestionCard from "./QuestionCard";
import type { Question } from "../quiz/quiz";

interface TrainingScreenProps {
  state: SessionState;
  question: Question;
  elapsedMs: number;
  onAnswered: (isCorrect: boolean, userAnswer: string) => void;
  onContinue: () => void;
  onQuit: () => void;
}

/** 训练中：进度 / 计时 / 正确数 + 作答题卡 */
export default function TrainingScreen({
  state,
  question,
  elapsedMs,
  onAnswered,
  onContinue,
  onQuit,
}: TrainingScreenProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const current = getCurrentNumber(state);
  // 继续按钮只在判分后出现；最后一题判分后按钮变为「查看结果」
  const isLast = state.feedback && state.answered === state.total;
  const progress = Math.min(100, (state.answered / state.total) * 100);

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 8,
        }}
      >
        <div style={{ display: "flex", gap: 16, fontSize: 15, fontWeight: 600, flexWrap: "wrap" }}>
          <span>
            第 {current} / {state.total} 题
          </span>
          <span style={{ fontVariantNumeric: "tabular-nums" }}>⏱ {formatClock(elapsedMs)}</span>
          <span style={{ color: "var(--success)" }}>✓ {state.correct} 题正确</span>
        </div>
        <button
          onClick={() => setConfirmOpen(true)}
          style={{
            border: "none",
            background: "none",
            color: "var(--text-secondary)",
            cursor: "pointer",
            fontSize: 14,
            padding: 4,
          }}
        >
          退出训练
        </button>
      </div>

      <div style={{ height: 8, backgroundColor: "var(--border-muted)", borderRadius: 4, overflow: "hidden", marginBottom: 16 }}>
        <div
          style={{
            height: "100%",
            width: `${progress}%`,
            backgroundColor: "var(--success-strong)",
            transition: "width 0.2s ease",
          }}
        />
      </div>

      <QuestionCard
        key={`${state.index}-${question.verb.id}-${question.form}`}
        question={question}
        onAnswered={onAnswered}
        onContinue={onContinue}
        continueLabel={isLast ? "查看结果" : "下一题"}
      />

      <p style={{ color: "var(--text-tertiary)", fontSize: 13, textAlign: "center", marginTop: 10 }}>
        正确率 {Math.round(getAccuracy(state) * 100)}%
      </p>

      <ConfirmDialog
        open={confirmOpen}
        title="退出本局训练？"
        message="退出后本局进度不会保存，已答题目也不会计入统计。确定要退出吗？"
        onConfirm={() => {
          setConfirmOpen(false);
          onQuit();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
