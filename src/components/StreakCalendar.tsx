import { useEffect, useMemo, useState } from "react";
import type { RepairChallenge } from "../api/client";
import { useEconomy } from "../economy/EconomyProvider";
import { loadCheckins } from "../storage/checkins";
import { toLocalDate } from "../training/streak";
import {
  buildMonthGrid,
  countMonthCheckins,
  currentStreakDates,
  parseMonthOf,
  shiftMonth,
  WEEKDAY_LABELS,
} from "../training/streakCalendar";

interface StreakCalendarProps {
  current: number;
  longest: number;
  lastStudyDate: string | null;
  onClose: () => void;
  onStartChallenge?: (challenge: RepairChallenge) => void;
}

const REPAIR_WINDOW_DAYS = 30;

function dateToUtcMs(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * 连胜日历：按月展示打卡记录，并支持对符合条件的历史漏签日期发起补签挑战。
 * - 火焰色：当前连胜区间
 * - 蓝色：已学习日期
 * - 虚线描边：可补签日期
 * - 实线描边：今天
 */
export default function StreakCalendar({
  current,
  longest,
  lastStudyDate,
  onClose,
  onStartChallenge,
}: StreakCalendarProps) {
  const { wallet, makeupCards, canTransact, startRepair } = useEconomy();
  const today = toLocalDate(Date.now());
  const [view, setView] = useState(() => parseMonthOf(today));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkins = useMemo(
    () => new Set(wallet?.checkins?.length ? wallet.checkins : loadCheckins()),
    [wallet],
  );
  const repaired = useMemo(
    () => new Set((wallet?.repairs ?? []).map((r) => r.targetDate)),
    [wallet],
  );
  const streakDates = useMemo(
    () => currentStreakDates(lastStudyDate, current),
    [lastStudyDate, current],
  );
  const cells = useMemo(() => buildMonthGrid(view.year, view.month), [view]);
  const monthCount = countMonthCheckins(checkins, view.year, view.month);
  const todayMonth = parseMonthOf(today);
  const atCurrentMonth = view.year === todayMonth.year && view.month === todayMonth.month;

  const canRepairDate = (date: string): boolean => {
    if (!canTransact || checkins.has(date) || repaired.has(date)) return false;
    const diff = Math.round((dateToUtcMs(today) - dateToUtcMs(date)) / 86_400_000);
    return diff >= 1 && diff <= REPAIR_WINDOW_DAYS;
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !starting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, starting]);

  const beginRepair = async () => {
    if (!selectedDate || starting) return;
    setStarting(true);
    setError(null);
    try {
      const challenge = await startRepair(selectedDate);
      onClose();
      onStartChallenge?.(challenge);
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(
        code === "no_makeup_card"
          ? "补签卡不足，请到商城兑换。"
          : code === "already_checked_in" || code === "already_repaired"
            ? "该日期已补签或已打卡。"
            : "发起补签失败，请稍后重试。",
      );
      setStarting(false);
    }
  };

  return (
    <div
      className="overlay-fade"
      onClick={() => !starting && onClose()}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "var(--overlay)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        zIndex: 100,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="连胜日历"
        className="modal-pop"
        onClick={(event) => event.stopPropagation()}
        style={{
          backgroundColor: "var(--surface)",
          borderRadius: 12,
          padding: 20,
          maxWidth: 420,
          width: "100%",
          maxHeight: "92vh",
          overflowY: "auto",
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>连胜日历</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            style={{
              border: "none",
              background: "none",
              color: "var(--text-secondary)",
              cursor: "pointer",
              fontSize: 20,
              lineHeight: 1,
              padding: 4,
            }}
          >
            ×
          </button>
        </div>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
          🔥 当前 {current} 天 · 最长 {longest} 天 · 累计打卡 {checkins.size} 天
        </p>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 16,
          }}
        >
          <button
            type="button"
            onClick={() => setView((v) => shiftMonth(v.year, v.month, -1))}
            aria-label="上个月"
            style={navBtnStyle}
          >
            ‹
          </button>
          <span style={{ fontSize: 15, fontWeight: 600 }}>
            {view.year} 年 {view.month + 1} 月
          </span>
          <button
            type="button"
            onClick={() => setView((v) => shiftMonth(v.year, v.month, 1))}
            aria-label="下个月"
            disabled={atCurrentMonth}
            style={{ ...navBtnStyle, opacity: atCurrentMonth ? 0.35 : 1 }}
          >
            ›
          </button>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, 1fr)",
            gap: 4,
            marginTop: 12,
          }}
        >
          {WEEKDAY_LABELS.map((label) => (
            <span
              key={label}
              style={{
                textAlign: "center",
                fontSize: 12,
                color: "var(--text-tertiary)",
                padding: "4px 0",
              }}
            >
              {label}
            </span>
          ))}
          {cells.map((date, index) => {
            if (!date) return <span key={`blank-${index}`} />;
            const inStreak = streakDates.has(date);
            const checked = checkins.has(date);
            const isToday = date === today;
            const repairable = canRepairDate(date);
            const selected = selectedDate === date;
            return (
              <button
                key={date}
                type="button"
                title={repairable ? `${date}（可补签）` : date}
                disabled={!repairable}
                onClick={() => setSelectedDate(selected ? null : date)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  aspectRatio: "1 / 1",
                  borderRadius: "50%",
                  fontSize: 13,
                  fontWeight: checked ? 700 : 400,
                  color: inStreak
                    ? "#fff"
                    : checked
                      ? "var(--accent)"
                      : repairable
                        ? "var(--warning-text)"
                        : "var(--text-tertiary)",
                  backgroundColor: inStreak
                    ? "var(--flame-outer)"
                    : checked
                      ? "var(--accent-bg)"
                      : selected
                        ? "var(--warning-bg)"
                        : "transparent",
                  border: selected
                    ? "2px solid var(--warning)"
                    : isToday
                      ? "1.5px solid var(--accent)"
                      : repairable
                        ? "1.5px dashed var(--warning)"
                        : "1.5px solid transparent",
                  cursor: repairable ? "pointer" : "default",
                  padding: 0,
                  font: "inherit",
                }}
              >
                {Number(date.slice(8))}
              </button>
            );
          })}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginTop: 14,
            fontSize: 12,
            color: "var(--text-secondary)",
            flexWrap: "wrap",
          }}
        >
          <span>本月学习 {monthCount} 天</span>
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Legend color="var(--flame-outer)" label="当前连胜" />
            <Legend color="var(--accent-bg)" label="已学习" />
            <Legend color="transparent" label="可补签" ring />
          </span>
        </div>

        {selectedDate && (
          <div
            style={{
              marginTop: 14,
              padding: "12px 14px",
              borderRadius: 8,
              border: "1px solid var(--warning)",
              backgroundColor: "var(--warning-bg)",
              display: "grid",
              gap: 8,
            }}
          >
            <div style={{ fontSize: 13, color: "var(--warning-text)" }}>
              补签 {selectedDate}：消耗 1 张补签卡（当前持有 {canTransact ? makeupCards : 0} 张），需先完成 20 题挑战。
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={!canTransact || makeupCards < 1 || starting}
              onClick={() => void beginRepair()}
              style={{ opacity: canTransact && makeupCards >= 1 && !starting ? 1 : 0.5 }}
            >
              {starting ? "正在发起…" : "开始补签挑战"}
            </button>
          </div>
        )}
        {error && (
          <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--danger)" }}>{error}</p>
        )}
      </div>
    </div>
  );
}

function Legend({ color, label, ring }: { color: string; label: string; ring?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      <span
        style={{
          width: 10,
          height: 10,
          borderRadius: "50%",
          backgroundColor: color,
          border: ring ? "1.5px dashed var(--warning)" : "none",
          display: "inline-block",
        }}
      />
      {label}
    </span>
  );
}

const navBtnStyle: React.CSSProperties = {
  border: "1px solid var(--border)",
  background: "var(--surface)",
  color: "var(--text)",
  borderRadius: 6,
  width: 32,
  height: 32,
  cursor: "pointer",
  fontSize: 18,
  lineHeight: 1,
};
