import { useState } from "react";
import type { CSSProperties } from "react";
import { GRAMMAR_USAGE_LESSONS } from "../data/grammarUsage";
import GrammarUsageScreen from "./GrammarUsageScreen";
import LearnScreen from "./LearnScreen";

type LearnView = "home" | "conjugate" | "grammar";

const secondaryStyle: CSSProperties = {
  minHeight: 36,
  padding: "6px 14px",
  fontSize: 13,
  border: "1px solid var(--border)",
  borderRadius: 6,
  cursor: "pointer",
  backgroundColor: "var(--surface)",
  color: "var(--text)",
};

const entryCardStyle: CSSProperties = {
  textAlign: "left",
  display: "grid",
  gap: 8,
  padding: 18,
  borderRadius: 8,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface)",
  color: "var(--text)",
  cursor: "pointer",
  minHeight: 170,
};

/**
 * 学习页入口：先选方向——「分辨与变形」放原有的动词分类与活用教程，
 * 「语法与运用」是按 N5～N1 分级编写的动词语法运用教程。
 */
export default function LearnHub({ active = true }: { active?: boolean }) {
  const [view, setView] = useState<LearnView>("home");

  return (
    <div key={view} className="page-slide-in" style={{ display: "grid", gap: 16 }}>
      {view === "home" ? (
        <>
          <header>
            <h2 style={{ margin: "0 0 6px", fontSize: 22 }}>学习</h2>
            <p
              style={{
                margin: 0,
                fontSize: 14,
                color: "var(--text-secondary)",
                lineHeight: 1.7,
              }}
            >
              先选方向：搞清动词怎么分辨与变形，或系统读懂语法怎么用。
            </p>
          </header>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 12,
            }}
          >
            <button
              type="button"
              className="list-in"
              onClick={() => setView("conjugate")}
              style={entryCardStyle}
            >
              <span
                style={{
                  justifySelf: "start",
                  backgroundColor: "var(--accent-bg)",
                  color: "var(--accent)",
                  borderRadius: 6,
                  padding: "2px 8px",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                基础 · 活用
              </span>
              <span style={{ fontSize: 19, fontWeight: 600, lineHeight: 1.4 }}>分辨与变形</span>
              <span style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                动词三分类、判别流程、全部活用形速查与详解，以及配套视频。
              </span>
              <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
                从判断类型到做对变形
              </span>
            </button>

            <button
              type="button"
              className="list-in"
              onClick={() => setView("grammar")}
              style={entryCardStyle}
            >
              <span
                style={{
                  justifySelf: "start",
                  backgroundColor: "var(--accent-bg)",
                  color: "var(--accent)",
                  borderRadius: 6,
                  padding: "2px 8px",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                进阶 · 语法
              </span>
              <span style={{ fontSize: 19, fontWeight: 600, lineHeight: 1.4 }}>语法与运用</span>
              <span style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                N5～N1 共 {GRAMMAR_USAGE_LESSONS.length} 课动词语法：接续、语感、例句与易错点。
              </span>
              <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
                按级别系统学习语法运用
              </span>
            </button>
          </div>
        </>
      ) : (
        <>
          <div>
            <button type="button" onClick={() => setView("home")} style={secondaryStyle}>
              ← 返回学习
            </button>
          </div>
          <header>
            <h2 style={{ margin: "0 0 6px", fontSize: 22 }}>
              {view === "conjugate" ? "分辨与变形" : "语法与运用"}
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: 14,
                color: "var(--text-secondary)",
                lineHeight: 1.7,
              }}
            >
              {view === "conjugate"
                ? "动词三分类、判别流程与全部活用形教程。"
                : "按 N5～N1 级别阅读动词语法：接续、语感与例句。"}
            </p>
          </header>
          {view === "conjugate" ? (
            <LearnScreen active={active} />
          ) : (
            <GrammarUsageScreen />
          )}
        </>
      )}
    </div>
  );
}
