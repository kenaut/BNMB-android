/**
 * 连胜日历的纯计算：以周日为一周起点，日期统一使用本地日历日期 "YYYY-MM-DD"。
 * 只负责排版与高亮所需的日期集合，不含任何渲染逻辑，便于单测。
 */
import { previousDay } from "./streak";

/** 日历表头：日月火水木金土（周日起始） */
export const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"] as const;

/** 单个月份：year 为公历年，month 为 0 起的月份（与 Date 一致） */
export interface CalendarMonth {
  year: number;
  month: number;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * 生成月历格子：前置空白对齐星期，随后是当月日期（YYYY-MM-DD），
 * 末尾补空白使总格数为 7 的整数倍。
 */
export function buildMonthGrid(year: number, month: number): Array<string | null> {
  const lead = new Date(year, month, 1).getDay();
  const total = new Date(year, month + 1, 0).getDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < lead; i += 1) cells.push(null);
  for (let day = 1; day <= total; day += 1) {
    cells.push(`${year}-${pad2(month + 1)}-${pad2(day)}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/** 月份偏移（跨年安全） */
export function shiftMonth(year: number, month: number, delta: number): CalendarMonth {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/** "YYYY-MM-DD" → 年月（month 为 0 起） */
export function parseMonthOf(date: string): CalendarMonth {
  const [year, month] = date.split("-").map(Number);
  return { year, month: month - 1 };
}

/**
 * 当前连胜覆盖的日期集合：从最后学习日往前数 current 天。
 * 用于在日历上以「火焰」色高亮连续区间。
 */
export function currentStreakDates(lastStudyDate: string | null, current: number): Set<string> {
  const dates = new Set<string>();
  if (!lastStudyDate || current <= 0) return dates;
  let date = lastStudyDate;
  for (let i = 0; i < current; i += 1) {
    dates.add(date);
    date = previousDay(date);
  }
  return dates;
}

/** 某月内的学习天数（用于「本月学习 X 天」） */
export function countMonthCheckins(checkins: Set<string>, year: number, month: number): number {
  return buildMonthGrid(year, month).filter((date) => date !== null && checkins.has(date)).length;
}
