import { useCallback, useEffect, useRef, useState } from "react";
import { playSound } from "../audio/sound";
import { loadGrammarSets } from "../grammar/api";
import {
  GRAMMAR_KIND_LABELS,
  type GrammarQuestion,
  type GrammarQuestionKind,
} from "../grammar/types";
import { useEconomy } from "../economy/EconomyProvider";
import { coinsForSession } from "../economy/rules";
import { recordCheckin } from "../storage/checkins";
import { recordExtraXp, recordModeContribution } from "../storage/deviceStats";
import {
  loadGrammarProgress,
  saveGrammarProgress,
} from "../storage/grammarProgress";
import { addGrammarWrongEntry, type GrammarWrongEntry } from "../storage/grammarWrongbook";
import { loadProgress, saveProgress } from "../storage/persistence";
import { formatClock } from "../training/format";
import {
  applyGrammarSession,
  applyGrammarToProgress,
  xpForGrammarSession,
  type GrammarAnswerRecord,
  type GrammarSessionSummary,
} from "../training/grammarUpdate";
import { toLocalDate } from "../training/streak";
import type { PracticeActivity } from "../training/Training";
import GrammarHome from "./GrammarHome";
import ConfirmDialog from "./ConfirmDialog";
import GrammarQuestionCard from "./GrammarQuestionCard";

/** 每回合题数 */
const GRAMMAR_ROUND_SIZE = 10;

/** 一道题 + 它所属的语法集标题 */
interface RoundItem {
  question: GrammarQuestion;
  setTitle: string;
}

interface RoundState {
  items: RoundItem[];
  index: number;
  answered: number;
  correct: number;
  startedAt: number;
  endedAt: number | null;
  feedback: boolean;
  records: GrammarAnswerRecord[];
  /** 计分训练（计入统计与 XP）；错题练习不计分 */
  scored: boolean;
  finished: boolean;
  /** 记录用的语法集名称 */
  label: string;
}

interface GrammarTrainingProps {
  active?: boolean;
  onImmersiveChange?: (immersive: boolean, activity?: PracticeActivity) => void;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 活用（语法活用）模块容器：入口 → 答题 → 结算。
 * 与变形训练、形辩完全独立：独立统计、独立错题本、独立记录。
 */
export default function GrammarTraining({
  active = true,
  onImmersiveChange,
}: GrammarTrainingProps) {
  const economy = useEconomy();
  const [round, setRound] = useState<RoundState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** 首次拉取题目期间的加载态，避免按钮无反馈 */
  const [starting, setStarting] = useState(false);
  /** 退出练习二次确认弹窗（必须在所有条件返回之前声明） */
  const [confirmOpen, setConfirmOpen] = useState(false);
  const committedRef = useRef<number | null>(null);
  /** 「再来一局」沿用上次选择的语法集 */
  const lastSetsRef = useRef<{ id: string; title: string }[]>([]);

  // 计分回合结束后统一结算一次（XP 与变形训练相同 + 连胜 + 独立统计/记录）
  useEffect(() => {
    if (!round || !round.finished || !round.scored) return;
    if (committedRef.current === round.startedAt) return;
    committedRef.current = round.startedAt;

    const endedAt = round.endedAt ?? Date.now();
    const durationMs = Math.max(0, endedAt - round.startedAt);
    const summary: GrammarSessionSummary = {
      setId: lastSetsRef.current.map((s) => s.id).join(",") || "mixed",
      setTitle: round.label,
      total: round.items.length,
      correct: round.correct,
      startedAt: round.startedAt,
      endedAt,
      durationMs,
      records: round.records,
    };
    saveGrammarProgress(applyGrammarSession(loadGrammarProgress(), summary));
    const progress = loadProgress();
    saveProgress(applyGrammarToProgress(progress, summary));
    // XP 计入设备贡献值，随同步进入排行榜（满额，同变形训练）
    recordExtraXp(xpForGrammarSession(summary));
    recordModeContribution("grammar", summary);
    recordCheckin(toLocalDate(endedAt));
    economy.queueReward({
      eventId: `${round.startedAt}|${summary.total}|${summary.correct}|grammar`,
      mode: "grammar",
      total: summary.total,
      correct: summary.correct,
    });
    playSound("complete", progress.soundVolume);
    setRefreshKey((v) => v + 1);
  }, [round, economy]);

  // 计时器：答题中且页面可见时刷新
  useEffect(() => {
    if (!round || round.finished || !active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [round, active]);

  const immersive = round !== null;
  const activity: PracticeActivity = round && !round.scored ? "wrong" : "grammar";

  useEffect(() => {
    onImmersiveChange?.(immersive, activity);
  }, [immersive, activity, onImmersiveChange]);

  useEffect(() => () => onImmersiveChange?.(false), [onImmersiveChange]);

  const startRound = useCallback(async (sets: { id: string; title: string }[]) => {
    if (sets.length === 0 || starting) return;
    lastSetsRef.current = [...sets];
    setLoadError(null);
    setStarting(true);
    try {
      const loaded = await loadGrammarSets(sets.map((set) => set.id));
      const pool: RoundItem[] = loaded.flatMap((result) =>
        result.detail.questions.map((question) => ({
          question,
          setTitle: result.detail.set.title,
        })),
      );
      if (pool.length === 0) {
        setLoadError("所选语法集没有题目，请换一个语法集。");
        return;
      }
      const items = shuffle(pool).slice(0, GRAMMAR_ROUND_SIZE);
      committedRef.current = null;
      setNow(Date.now());
      setRound({
        items,
        index: 0,
        answered: 0,
        correct: 0,
        startedAt: Date.now(),
        endedAt: null,
        feedback: false,
        records: [],
        scored: true,
        finished: false,
        label:
          sets.length === 1 ? sets[0].title : `混合语法集（${sets.length} 个）`,
      });
    } catch {
      setLoadError("语法集加载失败，请检查网络后重试，或先把语法集缓存到本机。");
    } finally {
      setStarting(false);
    }
  }, [starting]);

  const startWrongPractice = useCallback((entries: GrammarWrongEntry[]) => {
    if (entries.length === 0) return;
    setLoadError(null);
    committedRef.current = null;
    setNow(Date.now());
    setRound({
      items: shuffle(entries.map((entry) => ({ question: entry.question, setTitle: entry.setTitle }))),
      index: 0,
      answered: 0,
      correct: 0,
      startedAt: Date.now(),
      endedAt: null,
      feedback: false,
      records: [],
      scored: false,
      finished: false,
      label: "语法活用错题练习",
    });
  }, []);

  const answer = useCallback(
    (ok: boolean, userAnswer: string) => {
      if (!round || round.feedback) return;
      const item = round.items[round.index];
      if (!ok && item) addGrammarWrongEntry(item.question, item.setTitle);
      const answered = round.answered + 1;
      const correct = round.correct + (ok ? 1 : 0);
      const isLast = answered >= round.items.length;
      setRound({
        ...round,
        answered,
        correct,
        feedback: true,
        endedAt: isLast ? Date.now() : round.endedAt,
        records: item
          ? [
              ...round.records,
              {
                questionId: item.question.id,
                kind: item.question.kind,
                prompt: item.question.sentence || item.question.prompt,
                userAnswer,
                answer: item.question.answer,
                explanation: item.question.explanation,
                correct: ok,
              },
            ]
          : round.records,
      });
    },
    [round],
  );

  const next = useCallback(() => {
    if (!round || !round.feedback) return;
    if (round.index + 1 >= round.items.length) {
      setRound({ ...round, finished: true });
      return;
    }
    setRound({ ...round, index: round.index + 1, feedback: false });
  }, [round]);

  const exit = useCallback(() => setRound(null), []);

  if (!round) {
    return (
      <div>
        {loadError && (
          <p role="alert" style={{ marginTop: 0, fontSize: 13, color: "var(--danger)" }}>
            {loadError}
          </p>
        )}
        <GrammarHome
          onStart={(sets) => void startRound(sets)}
          onStartWrong={startWrongPractice}
          refreshKey={refreshKey}
          starting={starting}
        />
      </div>
    );
  }

  if (round.finished) {
    return (
      <GrammarResult
        round={round}
        onAgain={() => {
          if (round.scored) {
            void startRound(lastSetsRef.current);
          } else {
            setRound({
              ...round,
              index: 0,
              answered: 0,
              correct: 0,
              feedback: false,
              records: [],
              endedAt: null,
              finished: false,
              startedAt: Date.now(),
            });
          }
        }}
        onHome={exit}
      />
    );
  }

  const item = round.items[round.index];
  const elapsedMs =
    round.endedAt !== null ? round.endedAt - round.startedAt : now - round.startedAt;
  const isLast = round.answered + 1 >= round.items.length;
  const progressPercent = Math.min(100, (round.answered / round.items.length) * 100);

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
            第 {Math.min(round.index + 1, round.items.length)} / {round.items.length} 题
          </span>
          <span style={{ fontVariantNumeric: "tabular-nums" }}>
            ⏱ {formatClock(Math.max(0, elapsedMs))}
          </span>
          <span style={{ color: "var(--success)" }}>✓ {round.correct} 题正确</span>
          {!round.scored && (
            <span style={{ color: "var(--text-secondary)" }}>不计分</span>
          )}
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

      <div
        style={{
          height: 8,
          backgroundColor: "var(--border-muted)",
          borderRadius: 4,
          overflow: "hidden",
          marginBottom: 16,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progressPercent}%`,
            backgroundColor: "var(--success-strong)",
            transition: "width 0.2s ease",
          }}
        />
      </div>

      <GrammarQuestionCard
        key={`${round.startedAt}-${round.index}`}
        question={item.question}
        setTitle={item.setTitle}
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

/** 结算页：正确率、XP 与逐题记录（含解析） */
function GrammarResult({
  round,
  onAgain,
  onHome,
}: {
  round: RoundState;
  onAgain: () => void;
  onHome: () => void;
}) {
  const total = round.items.length;
  const accuracy = total === 0 ? 0 : round.correct / total;
  const elapsedMs = Math.max(0, (round.endedAt ?? round.startedAt) - round.startedAt);
  const xp = round.scored ? xpForGrammarSession({ total, correct: round.correct }) : 0;

  return (
    <section
      className="result-pop"
      style={{
        backgroundColor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: 24,
        display: "grid",
        gap: 16,
      }}
    >
      <h2 style={{ margin: 0, fontSize: 24 }}>
        {round.scored ? "语法活用完成！" : "错题练习完成！"}
      </h2>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
          gap: 10,
        }}
      >
        <ResultStat label="正确率" value={`${(accuracy * 100).toFixed(1)}%`} />
        <ResultStat label="答对" value={`${round.correct} / ${total}`} />
        <ResultStat label="用时" value={formatClock(elapsedMs)} />
        {round.scored && <ResultStat label="获得 XP" value={`+${xp}`} />}
        {round.scored && (
          <ResultStat
            label="获得にま币"
            value={`+${coinsForSession("grammar", total, round.correct)}`}
          />
        )}
      </div>

      {!round.scored && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--text-tertiary)" }}>
          错题练习不计入统计与 XP。
        </p>
      )}

      <div style={{ display: "grid", gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>逐题回顾</h3>
        <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 10 }}>
          {round.records.map((record, index) => (
            <li
              key={`${record.questionId}-${index}`}
              className="list-in"
              style={{ fontSize: 14, lineHeight: 1.7 }}
            >
              <span
                style={{
                  color: record.correct ? "var(--success)" : "var(--danger)",
                  fontWeight: 600,
                }}
              >
                {record.correct ? "✓" : "✗"}
              </span>{" "}
              <span style={{ color: "var(--text-tertiary)", fontSize: 12 }}>
                [{GRAMMAR_KIND_LABELS[record.kind as GrammarQuestionKind] ?? record.kind}]
              </span>{" "}
              {record.prompt}
              <div style={{ color: "var(--text-secondary)" }}>
                你的答案：{record.userAnswer || "（空）"} · 正确答案：{record.answer}
              </div>
              {record.explanation && (
                <div style={{ color: "var(--text-tertiary)", fontSize: 13 }}>
                  解析：{record.explanation}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" onClick={onAgain} className="btn-primary" style={{ minWidth: 120 }}>
          再来一局
        </button>
        <button
          type="button"
          onClick={onHome}
          style={{
            minHeight: 40,
            padding: "8px 20px",
            fontSize: 15,
            border: "1px solid var(--border)",
            borderRadius: 6,
            cursor: "pointer",
            backgroundColor: "var(--surface-subtle)",
            color: "var(--text)",
          }}
        >
          返回入口
        </button>
      </div>
    </section>
  );
}

function ResultStat({ label, value }: { label: string; value: string }) {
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
