import type { SessionResult } from "./session";

/** 完成一局的固定 XP */
export const XP_COMPLETION_BONUS = 10;
/** 每答对 1 题获得的 XP */
export const XP_PER_CORRECT = 10;
/** 全部答对的额外奖励 */
export const XP_PERFECT_BONUS = 30;

/**
 * 单局 XP 结算（纯函数）：
 * 完成 +10；每答对 1 题 +10；全部答对额外 +30。
 * 未完成或没有题目（total = 0）时不发放。
 */
export function xpForSession(
  result: Pick<SessionResult, "total" | "correct">,
): number {
  const total = Math.max(0, Math.floor(result.total));
  if (total === 0) return 0;
  const correct = Math.min(total, Math.max(0, Math.floor(result.correct)));
  return (
    XP_COMPLETION_BONUS +
    correct * XP_PER_CORRECT +
    (correct === total ? XP_PERFECT_BONUS : 0)
  );
}
