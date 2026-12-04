import { describe, expect, it } from "vitest";
import { xpForSession } from "./xp";

describe("xpForSession", () => {
  it("全对：完成奖励 + 每题奖励 + 全对奖励", () => {
    expect(xpForSession({ total: 10, correct: 10 })).toBe(140);
  });

  it("按答对题数计算，未全对时没有全对奖励", () => {
    expect(xpForSession({ total: 10, correct: 8 })).toBe(90);
    expect(xpForSession({ total: 10, correct: 0 })).toBe(10);
  });

  it("没有题目时不发放 XP", () => {
    expect(xpForSession({ total: 0, correct: 0 })).toBe(0);
  });

  it("异常输入不会产生负数或超过满分", () => {
    expect(xpForSession({ total: 5, correct: 99 })).toBe(90);
    expect(xpForSession({ total: -3, correct: 2 })).toBe(0);
  });
});
