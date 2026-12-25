import { useState } from "react";
import type { RepairChallenge } from "../api/client";
import { useEconomy } from "../economy/EconomyProvider";
import type { FormId } from "../domain/types";
import { createQuestionFromEntry, type Question } from "../quiz/quiz";
import ConfirmDialog from "./ConfirmDialog";
import QuestionCard from "./QuestionCard";

interface MakeupChallengeProps {
  challenge: RepairChallenge;
  onSuccess: (targetDate: string) => void;
  onCancel: () => void;
}

/** 补签专属 20 题挑战：仅已解锁形态，禁用提示与看答案，成功才扣卡并补签 */
export default function MakeupChallenge({
  challenge,
  onSuccess,
  onCancel,
}: MakeupChallengeProps) {
  const { completeRepair, abandonRepair } = useEconomy();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);

  const item = challenge.items[index];
  const question: Question | null = item
    ? createQuestionFromEntry({
        verbId: item.verbId,
        form: item.form as FormId,
        direction: item.direction,
        kind: item.kind,
      })
    : null;

  const finish = async (finalAnswers: string[]) => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await completeRepair(challenge.challengeId, finalAnswers);
      if (result.ok) {
        onSuccess(challenge.targetDate);
      } else {
        setMessage("挑战未通过，补签卡未扣除。可以重新发起补签挑战。");
      }
    } catch {
      setMessage("提交失败，请检查网络后重试；补签卡不会扣除。");
      setBusy(false);
    }
  };

  const next = () => {
    if (busy) return;
    if (index + 1 < challenge.items.length) {
      setIndex(index + 1);
      return;
    }
    void finish(answers);
  };

  return (
    <div className="overlay-fade" style={overlayStyle}>
      <div className="modal-pop" style={{ width: "100%", maxWidth: 820, maxHeight: "92vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>
            补签挑战 · {challenge.targetDate}（第 {Math.min(index + 1, challenge.items.length)} /{" "}
            {challenge.items.length} 题）
          </span>
          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            style={{
              border: "none",
              background: "none",
              color: "var(--text-secondary)",
              cursor: "pointer",
              fontSize: 14,
              padding: 4,
            }}
          >
            退出挑战
          </button>
        </div>
        <p style={{ margin: "0 0 12px", fontSize: 12, color: "var(--text-tertiary)" }}>
          仅使用已解锁形态，共 20 题；不提供提示与看答案。全部答对才消耗 1 张补签卡并完成补签，失败或退出不扣卡。
        </p>

        {message ? (
          <div style={{ ...cardStyle, textAlign: "center" }}>
            <p style={{ margin: "0 0 16px", color: "var(--danger)", fontSize: 15 }}>{message}</p>
            <button type="button" className="btn-primary" onClick={onCancel}>
              返回日历
            </button>
          </div>
        ) : question ? (
          <QuestionCard
            key={`${challenge.challengeId}-${index}`}
            question={question}
            allowAssist={false}
            continueLabel={index + 1 >= challenge.items.length ? "完成挑战" : "下一题"}
            onAnswered={(ok, userAnswer) => {
              setAnswers((prev) => {
                const next = [...prev];
                next[index] = ok ? (userAnswer || question.answer.kanji) : "";
                return next;
              });
            }}
            onContinue={next}
          />
        ) : (
          <div style={cardStyle}>题目加载中…</div>
        )}

        {busy && (
          <p style={{ textAlign: "center", fontSize: 13, color: "var(--text-secondary)" }}>
            正在校验挑战结果…
          </p>
        )}

        <ConfirmDialog
          open={confirmExit}
          title="退出补签挑战？"
          message="中途退出不会扣除补签卡，但本次挑战不生效。"
          confirmLabel="确认退出"
          cancelLabel="继续挑战"
          onCancel={() => setConfirmExit(false)}
          onConfirm={() => {
            setConfirmExit(false);
            void abandonRepair(challenge.challengeId).finally(onCancel);
          }}
        />
      </div>
    </div>
  );
}

const overlayStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  backgroundColor: "var(--overlay)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 16,
  zIndex: 130,
};

const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: 24,
};
