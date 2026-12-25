import { memo, useCallback, useEffect, useState } from "react";
import type { ConjugatableFormId } from "../domain/conjugate";
import type { VerbLevel } from "../domain/types";
import { VERB_LEVELS } from "../data/verbs";
import HomeScreen from "../components/HomeScreen";
import ProfileCard from "../components/ProfileCard";
import Quiz from "../components/Quiz";
import ResultScreen from "../components/ResultScreen";
import StatsScreen from "../components/StatsScreen";
import TrainingScreen from "../components/TrainingScreen";
import WrongBook from "../components/WrongBook";
import WrongPractice from "../components/WrongPractice";
import { createQuestionFromEntry, type DirectionMode, type Question } from "../quiz/quiz";
import type { WrongEntry } from "../storage/wrongbook";
import { getResult } from "./session";
import { useTrainingSession } from "./useTrainingSession";

/** 主页子面板与训练回合无关，缓存后避免切换标签时重复渲染 */
const MemoHomeScreen = memo(HomeScreen);
const MemoProfileCard = memo(ProfileCard);
const MemoStatsScreen = memo(StatsScreen);
const MemoWrongBook = memo(WrongBook);

/** 全屏练习中的活动类型：计分训练 / 自由练习 / 错题练习 / 形辩分类训练 */
export type PracticeActivity = "scored" | "free" | "wrong" | "classify" | "grammar";

/**
 * 训练模块容器：idle（首页/自由练习）→ playing（训练回合）→ finished（结果页）。
 * 以后接入连击 / XP / 每日任务时，在本层订阅 useTrainingSession 即可。
 */
export default function Training({
  active = true,
  onImmersiveChange,
  onOpenSettings,
}: {
  active?: boolean;
  /** 练习进行中通知外层进入全屏练习模式（隐藏标签栏），并告知当前活动类型 */
  onImmersiveChange?: (immersive: boolean, activity?: PracticeActivity) => void;
  /** 云端会话失效时从信息卡跳转到设置页重新登录 */
  onOpenSettings?: () => void;
}) {
  const session = useTrainingSession(active);
  // 自由练习的范围：null = 关闭；forms 为空 = 按练习模式默认；levels 为空 = 全部级别
  const [freeScope, setFreeScope] = useState<{
    forms: ConjugatableFormId[];
    levels: VerbLevel[];
    directionMode: DirectionMode;
  } | null>(null);
  // 错题练习：从错题本选中的条目重建题目后按顺序练习
  const [wrongPractice, setWrongPractice] = useState<Question[] | null>(null);

  const startWrongPractice = useCallback((entries: WrongEntry[]) => {
    const questions = entries
      .map((entry) => createQuestionFromEntry(entry))
      .filter((q): q is Question => q !== null);
    if (questions.length === 0) return;
    setWrongPractice(questions);
  }, []);

  const startDefault = useCallback(() => session.start(), [session.start]);

  const startFreePractice = useCallback(
    () => setFreeScope({ forms: [], levels: [...VERB_LEVELS], directionMode: "both" }),
    [],
  );

  const startCustom = useCallback(
    (forms: ConjugatableFormId[], levels: VerbLevel[], directionMode: DirectionMode) =>
      session.start(session.state.total, forms, levels, directionMode),
    [session.start, session.state.total],
  );

  const openCustomPractice = useCallback(
    (forms: ConjugatableFormId[], levels: VerbLevel[], directionMode: DirectionMode) =>
      setFreeScope({ forms, levels, directionMode }),
    [],
  );

  // 答题/自由练习/错题练习/结算页均属于练习过程，期间隐藏导航，禁止切换页面
  const immersive =
    wrongPractice !== null ||
    freeScope !== null ||
    session.state.phase === "playing" ||
    session.state.phase === "finished";

  const activity: PracticeActivity =
    wrongPractice !== null ? "wrong" : freeScope !== null ? "free" : "scored";

  useEffect(() => {
    onImmersiveChange?.(immersive, activity);
  }, [immersive, activity, onImmersiveChange]);

  // 卸载时恢复导航（例如账户切换导致训练区被移除）
  useEffect(() => () => onImmersiveChange?.(false), [onImmersiveChange]);

  if (wrongPractice !== null) {
    return (
      <WrongPractice questions={wrongPractice} onBack={() => setWrongPractice(null)} />
    );
  }

  if (freeScope !== null) {
    return (
      <Quiz
        forms={freeScope.forms}
        levels={freeScope.levels}
        directionMode={freeScope.directionMode}
        onBack={() => setFreeScope(null)}
      />
    );
  }

  switch (session.state.phase) {
    case "playing":
      return session.currentQuestion ? (
        <TrainingScreen
          state={session.state}
          question={session.currentQuestion}
          elapsedMs={session.elapsedMs}
          onAnswered={session.answer}
          onContinue={session.next}
          onQuit={session.home}
        />
      ) : null;
    case "finished": {
      const result = getResult(session.state);
      return result ? (
        <ResultScreen
          result={result}
          questions={session.questions}
          onRestart={session.restart}
          onHome={session.home}
        />
      ) : null;
    }
    case "idle":
    default:
      // 主页 = 训练入口 + 学习进度（完成回合返回时 StatsScreen 重新挂载并载入最新历史）
      return (
        <div style={{ display: "grid", gap: 16 }}>
          <MemoProfileCard onOpenSettings={onOpenSettings} />
          <MemoHomeScreen
            total={session.state.total}
            onStart={startDefault}
            onFreePractice={startFreePractice}
            onCustomStart={startCustom}
            onCustomPractice={openCustomPractice}
          />
          <MemoWrongBook onPractice={startWrongPractice} />
          <MemoStatsScreen />
        </div>
      );
  }
}
