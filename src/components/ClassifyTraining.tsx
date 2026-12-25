import { useCallback, useEffect, useRef, useState } from "react";
import { playSound } from "../audio/sound";
import { VERB_TYPE_LABELS } from "../domain/conjugate";
import type { VerbLevel } from "../domain/types";
import { filterVerbsByLevels, VERB_LEVELS, verbs } from "../data/verbs";
import { useEconomy } from "../economy/EconomyProvider";
import { coinsForSession } from "../economy/rules";
import {
  createClassifyQuestion,
  createClassifyQuestions,
  type ClassifyQuestion,
} from "../quiz/classification";
import { recordCheckin } from "../storage/checkins";
import { recordExtraXp, recordModeContribution } from "../storage/deviceStats";
import {
  applyClassifySession,
  applyClassifyToProgress,
  xpForClassifySession,
  type ClassifyAnswerRecord,
  type ClassifySessionSummary,
} from "../training/classifyUpdate";
import { loadClassifyProgress, saveClassifyProgress } from "../storage/classifyProgress";
import { addClassifyWrongEntry, type ClassifyWrongEntry } from "../storage/classifyWrongbook";
import { loadProgress, saveProgress } from "../storage/persistence";
import { toLocalDate } from "../training/streak";
import { formatClock } from "../training/format";
import type { PracticeActivity } from "../training/Training";
import ClassifyHome from "./ClassifyHome";
import ClassifyQuestionCard from "./ClassifyQuestionCard";
import ConfirmDialog from "./ConfirmDialog";
import RubyText from "./RubyText";

/** 分类训练默认每回合题数 */
const CLASSIFY_ROUND_SIZE = 10;

const VERB_BY_ID = new Map(verbs.map((v) => [v.id, v]));

interface RoundState {
  questions: ClassifyQuestion[];
  index: number;
  answered: number;
  correct: number;
  startedAt: number;
  endedAt: number | null;
  feedback: boolean;
  lastCorrect: boolean;
  records: ClassifyAnswerRecord[];
  /** 计分训练（计入统计与 50% XP）；错题练习不计分 */
  scored: boolean;
  finished: boolean;
}

interface ClassifyTrainingProps {
  active?: boolean;
  onImmersiveChange?: (immersive: boolean, activity?: PracticeActivity) => void;
}

/**
 * 形辩（动词类型判断）模块容器：
 * 入口（统计 / 错题本 / 等级自选）→ 答题 → 结算。
 * 与变形训练完全独立：独立题库、独立统计、独立错题本、独立记录。
 */
export default function ClassifyTraining({
  active = true,
  onImmersiveChange,
}: ClassifyTrainingProps) {
  const economy = useEconomy();
  const [round, setRound] = useState<RoundState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** 退出练习二次确认弹窗（必须在所有条件返回之前声明） */
  const [confirmOpen, setConfirmOpen] = useState(false);
  const committedRef = useRef<number | null>(null);
  /** 「再来一局」沿用上次的等级范围 */
  const lastLevelsRef = useRef<VerbLevel[]>([...VERB_LEVELS]);

  // 计分回合结束后统一结算一次（XP 50% + 连胜 + 独立统计/记录）
  useEffect(() => {
    if (!round || !round.finished || !round.scored) return;
    if (committedRef.current === round.startedAt) return;
    committedRef.current = round.startedAt;

    const endedAt = round.endedAt ?? Date.now();
    const durationMs = Math.max(0, endedAt - round.startedAt);
    const accuracy =
      round.answered === 0 ? 0 : round.correct / round.answered;
    const summary: ClassifySessionSummary = {
      total: round.questions.length,
      correct: round.correct,
      accuracy,
      startedAt: round.startedAt,
      endedAt,
      durationMs,
      records: round.records,
    };
    saveClassifyProgress(applyClassifySession(loadClassifyProgress(), summary));
    const progress = loadProgress();
    saveProgress(applyClassifyToProgress(progress, summary));
    // XP 只累加到设备贡献值，使分类训练的 50% XP 也能随同步计入排行榜
    recordExtraXp(xpForClassifySession(summary));
    recordModeContribution("classify", summary);
    recordCheckin(toLocalDate(endedAt));
    economy.queueReward({
      eventId: `${round.startedAt}|${summary.total}|${summary.correct}|classify`,
      mode: "classify",
      total: summary.total,
      correct: summary.correct,
    });
    playSound("complete", progress.soundVolume);
  }, [round, economy]);

  // 计时器：仅在答题阶段且页面可见时刷新
  useEffect(() => {
    if (!round || round.finished || !active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [round, active]);

  const immersive = round !== null;
  const activity: PracticeActivity = round && !round.scored ? "wrong" : "classify";

  useEffect(() => {
    onImmersiveChange?.(immersive, activity);
  }, [immersive, activity, onImmersiveChange]);

  useEffect(() => () => onImmersiveChange?.(false), [onImmersiveChange]);

  const startRound = useCallback((levels: VerbLevel[]) => {
    lastLevelsRef.current = levels.length > 0 ? [...levels] : [...VERB_LEVELS];
    const pool = filterVerbsByLevels(levels.length > 0 ? levels : [...VERB_LEVELS]);
    const questions = createClassifyQuestions(CLASSIFY_ROUND_SIZE, pool);
    if (questions.length === 0) return;
    committedRef.current = null;
    setNow(Date.now());
    setRound({
      questions,
      index: 0,
      answered: 0,
      correct: 0,
      startedAt: Date.now(),
      endedAt: null,
      feedback: false,
      lastCorrect: false,
      records: [],
      scored: true,
      finished: false,
    });
  }, []);

  const startWrongPractice = useCallback((entries: ClassifyWrongEntry[]) => {
    // 从错题本条目重建题目（动词必须仍存在且顺序固定）
    const picked = entries
      .map((e) => VERB_BY_ID.get(e.verbId))
      .filter((v): v is NonNullable<typeof v> => v !== undefined)
      .map((verb) => createClassifyQuestion(verb));
    if (picked.length === 0) return;
    committedRef.current = null;
    setNow(Date.now());
    setRound({
      questions: picked,
      index: 0,
      answered: 0,
      correct: 0,
      startedAt: Date.now(),
      endedAt: null,
      feedback: false,
      lastCorrect: false,
      records: [],
      scored: false,
      finished: false,
    });
  }, []);

  const answer = useCallback(
    (ok: boolean, chosenLabel: string) => {
      if (!round || round.feedback) return;
      const question = round.questions[round.index];
      // 答错即收录到分类训练独立错题本（按动词去重）
      if (!ok && question) addClassifyWrongEntry(question.verb);
      const answered = round.answered + 1;
      const correct = round.correct + (ok ? 1 : 0);
      const isLast = answered >= round.questions.length;
      setRound({
        ...round,
        answered,
        correct,
        feedback: true,
        lastCorrect: ok,
        endedAt: isLast ? Date.now() : round.endedAt,
        records: question
          ? [
              ...round.records,
              { verbId: question.verb.id, correct: ok, userAnswer: chosenLabel },
            ]
          : round.records,
      });
    },
    [round],
  );

  const next = useCallback(() => {
    if (!round || !round.feedback) return;
    if (round.index + 1 >= round.questions.length) {
      setRound({ ...round, finished: true });
      return;
    }
    setRound({
      ...round,
      index: round.index + 1,
      feedback: false,
      lastCorrect: false,
    });
  }, [round]);

  const exit = useCallback(() => setRound(null), []);

  if (!round) {
    return <ClassifyHome onStart={startRound} onStartWrong={startWrongPractice} />;
  }

  if (round.finished) {
    return (
      <ClassifyResult
        round={round}
        onAgain={() => {
          if (round.scored) {
            startRound(lastLevelsRef.current);
          } else {
            setRound({ ...round, index: 0, answered: 0, correct: 0, feedback: false, lastCorrect: false, records: [], endedAt: null, finished: false, startedAt: Date.now() });
          }
        }}
        onHome={exit}
      />
    );
  }

  const question = round.questions[round.index];
  const elapsedMs = round.endedAt !== null ? round.endedAt - round.startedAt : now - round.startedAt;
  const isLast = round.answered + 1 >= round.questions.length;
  const progressPercent = Math.min(100, (round.answered / round.questions.length) * 100);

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
            第 {Math.min(round.index + 1, round.questions.length)} / {round.questions.length} 题
          </span>
          <span style={{ fontVariantNumeric: "tabular-nums" }}>⏱ {formatClock(Math.max(0, elapsedMs))}</span>
          <span style={{ color: "var(--success)" }}>✓ {round.correct} 题正确</span>
          {!round.scored && <span style={{ color: "var(--text-secondary)" }}>不计分</span>}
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
          退出练习
        </button>
      </div>

      <div style={{ height: 8, backgroundColor: "var(--border-muted)", borderRadius: 4, overflow: "hidden", marginBottom: 16 }}>
        <div
          style={{
            height: "100%",
            width: `${progressPercent}%`,
            backgroundColor: "var(--success-strong)",
            transition: "width 0.2s ease",
          }}
        />
      </div>

      <ClassifyQuestionCard
        key={`${round.startedAt}-${round.index}`}
        question={question}
        onAnswered={answer}
        onContinue={next}
        continueLabel={isLast && round.feedback ? "查看结果" : "下一题"}
      />

      <ConfirmDialog
        open={confirmOpen}
        title="退出本局练习？"
        message="退出后本局进度不会保存，已答题目也不会计入统计。确定要退出吗？"
        onConfirm={() => {
          setConfirmOpen(false);
          exit();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

function ClassifyResult({
  round,
  onAgain,
  onHome,
}: {
  round: RoundState;
  onAgain: () => void;
  onHome: () => void;
}) {
  const total = round.questions.length;
  const accuracy = total === 0 ? 0 : round.correct / total;
  const percent = Math.round(accuracy * 100);
  const statusText =
    accuracy >= 0.8 ? "太棒了！" : accuracy >= 0.5 ? "继续加油！" : "再练一练会更好！";
  // 做题偏好：控制逐题回顾是否显示振假名（与变形训练结果页一致）
  const [prefs] = useState(() => loadProgress().preferences);
  // records 与题目顺序一致（第 i 条判分记录对应 questions[i]）
  const rows = round.questions.map((question, i) => ({
    question,
    record: round.records[i] as ClassifyAnswerRecord | undefined,
  }));

  const summary: ClassifySessionSummary = {
    total,
    correct: round.correct,
    accuracy,
    startedAt: round.startedAt,
    endedAt: round.endedAt ?? round.startedAt,
    durationMs: Math.max(0, (round.endedAt ?? round.startedAt) - round.startedAt),
    records: round.records,
  };
  const xp = round.scored ? xpForClassifySession(summary) : 0;

  return (
    <section
      className="result-pop"
      style={{
        backgroundColor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: "40px 24px",
        textAlign: "center",
      }}
    >
      <h2 style={{ marginTop: 0 }}>{round.scored ? "分类训练完成！" : "错题练习完成！"}</h2>
      <p style={{ fontSize: 18 }}>{statusText}</p>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: 24,
          flexWrap: "wrap",
          margin: "24px 0",
        }}
      >
        <ResultStat label="正确率" value={`${percent}%`} />
        <ResultStat label="答对" value={`${round.correct}/${total}`} />
        {round.scored && <ResultStat label="获得 XP" value={`+${xp}`} />}
        {round.scored && (
          <ResultStat
            label="获得にま币"
            value={`+${coinsForSession("classify", total, round.correct)}`}
          />
        )}
      </div>
      {round.scored && (
        <p style={{ fontSize: 13, color: "var(--text-tertiary)", marginTop: -8 }}>
          分类训练 XP 为变形训练的 50%，并计入火花连胜。
        </p>
      )}
      {rows.length > 0 && (
        <div style={{ marginTop: 24, textAlign: "left" }}>
          <h3 style={{ margin: "0 0 10px", fontSize: 16 }}>逐题回顾</h3>
          <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
            {rows.map(({ question, record }, i) => {
              const correctLabel = VERB_TYPE_LABELS[question.answer];
              const ok = record?.correct ?? false;
              return (
                <li
                  key={`${question.verb.id}-${i}`}
                  className="list-in"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "8px 12px",
                    borderRadius: 6,
                    border: `1px solid ${ok ? "var(--success-border)" : "var(--danger)"}`,
                    backgroundColor: ok ? "var(--success-bg)" : "var(--danger-bg)",
                  }}
                >
                  <span style={{ color: "var(--text-secondary)", fontSize: 13, minWidth: 24 }}>
                    {i + 1}.
                  </span>
                  <span
                    aria-label={ok ? "答对" : "答错"}
                    style={{
                      fontWeight: 700,
                      color: ok ? "var(--success)" : "var(--danger)",
                      minWidth: 18,
                    }}
                  >
                    {ok ? "✓" : "✗"}
                  </span>
                  <span
                    style={{
                      flex: 1,
                      fontSize: 18,
                      display: "flex",
                      alignItems: "baseline",
                      gap: 6,
                      flexWrap: "wrap",
                    }}
                  >
                    <RubyText
                      kanji={question.verb.kanji}
                      kana={question.verb.kana}
                      showReading={prefs.showFurigana}
                    />
                    {record && !record.correct ? (
                      <>
                        <span style={reviewLabelStyle}>你选：</span>
                        <span style={{ fontWeight: 600, color: "var(--danger)" }}>
                          {record.userAnswer ?? "—"}
                        </span>
                        <span style={reviewLabelStyle}>正确：</span>
                        <span style={{ fontWeight: 600, color: "var(--success)" }}>
                          {correctLabel}
                        </span>
                      </>
                    ) : (
                      <>
                        <span style={reviewLabelStyle}>类型：</span>
                        <span style={{ fontWeight: 600 }}>{correctLabel}</span>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", marginTop: 28 }}>
        <button onClick={onAgain} className="btn-primary" style={{ minWidth: 140 }}>
          {round.scored ? "再来一局" : "再练一遍"}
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
          返回
        </button>
      </div>
    </section>
  );
}

/** 逐题回顾里的字段标签（你选 / 正确 / 类型） */
const reviewLabelStyle: React.CSSProperties = { fontSize: 13, color: "var(--text-secondary)" };

function ResultStat({ label, value }: { label: string; value: string }) {  return (
    <div style={{ minWidth: 90 }}>
      <div style={{ fontSize: 28, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{label}</div>
    </div>
  );
}
