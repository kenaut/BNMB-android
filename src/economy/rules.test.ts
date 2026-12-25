import { describe, expect, it } from "vitest";
import { coinsForSession, xpForMode } from "./rules";

describe("coinsForSession", () => {
  it("按 XP × 正确率 × 0.25 四舍五入", () => {
    // 变形 10/10: XP 140, accuracy 1 => 35
    expect(xpForMode("conjugation", 10, 10)).toBe(140);
    expect(coinsForSession("conjugation", 10, 10)).toBe(35);
    // 变形 10/8: XP 90, accuracy 0.8 => 18
    expect(xpForMode("conjugation", 10, 8)).toBe(90);
    expect(coinsForSession("conjugation", 10, 8)).toBe(18);
    // 形辩 10/10: XP 70, accuracy 1 => 17.5 => 18
    expect(xpForMode("classify", 10, 10)).toBe(70);
    expect(coinsForSession("classify", 10, 10)).toBe(18);
    // 语法 10/8: XP 90 => 18
    expect(coinsForSession("grammar", 10, 8)).toBe(18);
    // 0 题或全错正确率 0
    expect(coinsForSession("conjugation", 0, 0)).toBe(0);
    expect(coinsForSession("conjugation", 10, 0)).toBe(0);
  });

  it("越界 correct 被 clamp 到 total", () => {
    expect(coinsForSession("conjugation", 10, 99)).toBe(35);
    expect(coinsForSession("conjugation", -3, 2)).toBe(0);
  });
});
