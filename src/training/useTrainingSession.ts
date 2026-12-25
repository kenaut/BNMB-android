import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { playSound } from "../audio/sound";
import type { ConjugatableFormId } from "../domain/conjugate";
import type { VerbLevel } from "../domain/types";
import { filterVerbsByLevels } from "../data/verbs";
import { useEconomy } from "../economy/EconomyProvider";
import { createQuestions, type DirectionMode, type Question } from "../quiz/quiz";
import { recordCheckin } from "../storage/checkins";
import { recordDeviceContribution } from "../storage/deviceStats";
import { loadProgress, saveProgress } from "../storage/persistence";
import { addWrongEntry } from "../storage/wrongbook";
import { resolveQuestionForms } from "./mastery";
import { applySessionResult } from "./progressUpdate";
import { toLocalDate } from "./streak";
import {
  answerSession,
  continueSession,
  createIdleSession,
  getElapsedMs,
  getResult,
  resetSession,
  startSession,
  DEFAULT_QUESTION_COUNT,
  type AnswerRecord,
  type SessionState,
} from "./session";

type Action =
  | { type: "start"; total: number; now: number }
  | { type: "answer"; isCorrect: boolean; now: number; record?: Omit<AnswerRecord, "correct"> }
  | { type: "continue" }
  | { type: "reset" };

function reducer(state: SessionState, action: Action): SessionState {
  switch (action.type) {
    case "start":
      return startSession(action.total, action.now);
    case "answer":
      return answerSession(state, action.isCorrect, action.now, action.record);
    case "continue":
      return continueSession(state);
    case "reset":
      return resetSession(state);
    default:
      return state;
  }
}

export interface TrainingSession {
  state: SessionState;
  /** 本回合预生成的题目（开始时固定，不随答题变化） */
  questions: Question[];
  /** 当前题（finished 时为最后一题） */
  currentQuestion: Question | null;
  /** 已用毫秒（由时间戳计算，组件按此渲染） */
  elapsedMs: number;
  /** 开始一局；forms/levels 传自选范围，directionMode 控制正逆方向（默认双向） */
  start: (
    total?: number,
    forms?: ConjugatableFormId[],
    levels?: VerbLevel[],
    directionMode?: DirectionMode,
  ) => void;
  answer: (isCorrect: boolean, userAnswer?: string) => void;
  next: () => void;
  restart: () => void;
  home: () => void;
}

/**
 * 训练回合 Hook。
 * 计时数据只来自 startedAt/endedAt（Date.now 时间戳）；
 * 250ms 的 interval 仅用于驱动 UI 重新读取 Date.now() 显示已用时间，
 * 不参与任何计时累加。active 为 false（页面不可见）时暂停该 interval，
 * 保留当前回合状态，返回后继续刷新。
 */
export function useTrainingSession(active = true): TrainingSession {
  const economy = useEconomy();
  const [state, dispatch] = useReducer(reducer, undefined, createIdleSession);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const totalRef = useRef(DEFAULT_QUESTION_COUNT);
  /** 自选变形范围（null = 按练习模式默认）；「再来一局」沿用同一范围 */
  const formsRef = useRef<ConjugatableFormId[] | null>(null);
  /** 自选等级范围（null = 全部级别）；「再来一局」沿用同一范围 */
  const levelsRef = useRef<VerbLevel[] | null>(null);
  /** 自选出题方向；「再来一局」沿用同一设置 */
  const directionModeRef = useRef<DirectionMode>("both");
  const savedResultAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (state.phase !== "playing" || !active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [state.phase, active]);

  // 回合结束时统一写入本次成绩（每局只写一次；「再来一局」startedAt 不同不会重复累计）
  useEffect(() => {
    if (state.phase !== "finished") return;
    const result = getResult(state);
    if (!result || savedResultAtRef.current === result.startedAt) return;
    savedResultAtRef.current = result.startedAt;
    const progress = loadProgress();
    saveProgress(applySessionResult(progress, result));
    recordCheckin(toLocalDate(result.endedAt));
    // 本设备贡献值：同步时按增量上传，保证多设备并发练习不互相覆盖
    recordDeviceContribution(result);
    // にま币由云端按同一事件 ID 幂等发放，离线时入队等待恢复网络
    economy.queueReward({
      eventId: `${result.startedAt}|${result.total}|${result.correct}|conjugation`,
      mode: "conjugation",
      total: result.total,
      correct: result.correct,
    });
    // 完成提示音：与成绩写入共用同一把「每局一次」的守卫，避免 StrictMode 重放
    playSound("complete", progress.soundVolume);
  }, [state, economy]);

  const begin = useCallback(
    (
      total: number,
      forms?: ConjugatableFormId[],
      levels?: readonly VerbLevel[],
      directionMode: DirectionMode = "both",
    ) => {
      totalRef.current = total;
      // 出题范围：自选变形优先，否则按练习模式（自由=全部 / 闯关=按批解锁）；
      // 自选形态还会与当前模式可用范围取交集，正向 / 逆向共用同一范围。
      // 等级按自选范围过滤；全组合洗牌后取前 N，回合内组合不重复
      formsRef.current = forms && forms.length > 0 ? forms : null;
      levelsRef.current = levels && levels.length > 0 ? [...levels] : null;
      directionModeRef.current = directionMode;
      const scope = resolveQuestionForms(loadProgress(), formsRef.current ?? undefined);
      const pool = filterVerbsByLevels(levelsRef.current ?? undefined);
      setQuestions(createQuestions(total, pool, scope, Math.random, 0.5, directionMode));
      dispatch({ type: "start", total, now: Date.now() });
    },
    [],
  );

  const currentQuestion = questions[state.index] ?? null;

  const start = useCallback(
    (
      total = DEFAULT_QUESTION_COUNT,
      forms?: ConjugatableFormId[],
      levels?: VerbLevel[],
      directionMode: DirectionMode = "both",
    ) => begin(total, forms, levels, directionMode),
    [begin],
  );
  const restart = useCallback(
    () =>
      begin(
        totalRef.current,
        formsRef.current ?? undefined,
        levelsRef.current ?? undefined,
        directionModeRef.current,
      ),
    [begin],
  );
  const next = useCallback(() => dispatch({ type: "continue" }), []);
  const home = useCallback(() => dispatch({ type: "reset" }), []);
  const answer = useCallback(
    (isCorrect: boolean, userAnswer?: string) => {
      // 答错自动收录到错题本（按动词 × 形态 × 方向去重）
      if (!isCorrect && currentQuestion) addWrongEntry(currentQuestion);
      dispatch({
        type: "answer",
        isCorrect,
        now: Date.now(),
        record: currentQuestion
          ? {
              verbId: currentQuestion.verb.id,
              form: currentQuestion.form,
              direction: currentQuestion.direction,
              ...(userAnswer && userAnswer.trim() !== ""
                ? { userAnswer: userAnswer.trim() }
                : {}),
            }
          : undefined,
      });
    },
    [currentQuestion],
  );

  return {
    state,
    questions,
    currentQuestion,
    elapsedMs: getElapsedMs(state, now),
    start,
    answer,
    next,
    restart,
    home,
  };
}
