import { describe, expect, it } from "vitest";
import {
  buildMonthGrid,
  countMonthCheckins,
  currentStreakDates,
  parseMonthOf,
  shiftMonth,
} from "./streakCalendar";

describe("buildMonthGrid", () => {
  it("按周日起点补前置空白，并补齐整周", () => {
    // 2026-12-01 是周二，因此前面补 2 个空白
    const cells = buildMonthGrid(2026, 11);
    expect(cells.slice(0, 3)).toEqual([null, null, "2026-12-01"]);
    expect(cells).toContain("2026-12-31");
    expect(cells.length % 7).toBe(0);
    expect(cells.length).toBe(35);
  });

  it("闰年 2 月有 29 天，平年 2 月只有 28 天", () => {
    expect(buildMonthGrid(2028, 1).filter(Boolean)).toHaveLength(29);
    expect(buildMonthGrid(2026, 1).filter(Boolean)).toHaveLength(28);
    expect(buildMonthGrid(2028, 1)).toContain("2028-02-29");
    expect(buildMonthGrid(2026, 1)).not.toContain("2026-02-29");
  });
});

describe("shiftMonth", () => {
  it("跨年偏移安全", () => {
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth(2026, 5, 0)).toEqual({ year: 2026, month: 5 });
  });
});

describe("parseMonthOf", () => {
  it("解析本地日期字符串", () => {
    expect(parseMonthOf("2026-12-11")).toEqual({ year: 2026, month: 11 });
  });
});

describe("currentStreakDates", () => {
  it("从最后学习日往前数 current 天（跨月安全）", () => {
    const dates = currentStreakDates("2026-03-01", 3);
    expect([...dates].sort()).toEqual(["2026-02-27", "2026-02-28", "2026-03-01"]);
  });

  it("没有连胜时为空集合", () => {
    expect(currentStreakDates(null, 5).size).toBe(0);
    expect(currentStreakDates("2026-03-01", 0).size).toBe(0);
  });
});

describe("countMonthCheckins", () => {
  it("只统计该月内的打卡天数", () => {
    const checkins = new Set(["2026-11-30", "2026-12-01", "2026-12-11", "2026-12-31"]);
    expect(countMonthCheckins(checkins, 2026, 11)).toBe(3);
  });
});
