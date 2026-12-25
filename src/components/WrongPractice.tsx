import { useState } from "react";
import type { Question } from "../quiz/quiz";
import { addWrongEntry } from "../storage/wrongbook";
import ConfirmDialog from "./ConfirmDialog";
import QuestionCard from "./QuestionCard";

interface WrongPracticeProps {
  /** 本轮要练习的错题（顺序固定） */
  questions: Question[];
  onBack: () => void;
}

/** 错题练习：按顺序过一遍选中的错题，答错继续累计到错题本（自动去重） */
export default function WrongPractice({ questions, onBack }: WrongPracticeProps) {
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const question = questions[index];

  const handleAnswered = (ok: boolean) => {
    if (!ok && question) addWrongEntry(question);
  };

  const next = () => {
    if (index + 1 >= questions.length) setFinished(true);
    else setIndex(index + 1);
  };

  if (finished) {
    return (
      <section
        className="fade-slide-in"
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: "32px 24px",
          textAlign: "center",
        }}
      >
        <h2 style={{ marginTop: 0 }}>错题练习完成！</h2>
        <p style={{ color: "var(--text-secondary)" }}>本轮共练习 {questions.length} 题。</p>
        <div
          style={{
            marginTop: 24,
            display: "flex",
            gap: 12,
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          <button
            onClick={() => {
              setIndex(0);
              setFinished(false);
            }}
            className="btn-primary"
            style={{ minWidth: 140 }}
          >
            再练一遍
          </button>
          <button
            onClick={onBack}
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

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 12,
        }}
      >
        <span style={{ fontSize: 15, fontWeight: 600 }}>
          错题练习 第 {index + 1} / {questions.length} 题
        </span>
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
          退出练习
        </button>
      </div>

      <QuestionCard
        key={`${index}-${question.verb.id}-${question.form}-${question.direction}`}
        question={question}
        onAnswered={handleAnswered}
        onContinue={next}
        continueLabel={index + 1 >= questions.length ? "完成练习" : "下一题"}
      />

      <ConfirmDialog
        open={confirmOpen}
        title="退出错题练习？"
        message="退出后本轮未完成的错题不会继续练习，确定要退出吗？"
        onConfirm={() => {
          setConfirmOpen(false);
          onBack();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
