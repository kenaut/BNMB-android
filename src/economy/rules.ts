/** にま币展示用计算（与 Worker src/economy/rules.ts 保持完全一致，权威值以服务端为准） */
import type { RewardMode } from "../api/client";
import { xpForSession } from "../training/xp";

export function xpForMode(mode: RewardMode, total: number, correct: number): number {
  const base = xpForSession({ total, correct });
  return mode === "classify" ? Math.floor(base * 0.5) : base;
}

export function coinsForSession(mode: RewardMode, total: number, correct: number): number {
  const t = Math.max(0, Math.floor(total));
  if (t === 0) return 0;
  const c = Math.min(t, Math.max(0, Math.floor(correct)));
  return Math.round(xpForMode(mode, t, c) * (c / t) * 0.25);
}
