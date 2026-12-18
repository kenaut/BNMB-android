import { useMemo, useState } from "react";
import type { CSSProperties } from "react";
import {
  GRAMMAR_USAGE_LEVELS,
  GRAMMAR_USAGE_LESSONS,
  type GrammarUsageLevel,
  type GrammarUsagePoint,
} from "../data/grammarUsage";
import { loadProgress } from "../storage/persistence";
import AnnotatedRuby, { stripRuby } from "./AnnotatedRuby";

const card: CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: "16px 20px",
};

const muted: CSSProperties = { color: "var(--text-secondary)" };

/** 单个语法点：接续、意义、例句与注意 */
function PointBlock({
  point,
  showReading,
}: {
  point: GrammarUsagePoint;
  showReading: boolean;
}) {
  return (
    <article
      style={{
        border: "1px solid var(--border-muted)",
        borderRadius: 6,
        padding: "12px 16px",
        display: "grid",
        gap: 8,
      }}
    >
      <h3 style={{ margin: 0, fontSize: 17 }}>{point.pattern}</h3>
      <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
        接续：{point.connection}
      </p>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.8 }}>{point.meaning}</p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
        {point.examples.map((example, index) => (
          <li
            key={`${point.pattern}-${index}`}
            style={{ borderLeft: "3px solid var(--accent-bg)", paddingLeft: 10 }}
          >
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.9 }}>
              <AnnotatedRuby
                annotated={example.jp}
                fallback={stripRuby(example.jp)}
                showReading={showReading}
              />
            </p>
            <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
              {example.zh}
            </p>
          </li>
        ))}
      </ul>
      {point.note && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--warning-text)", lineHeight: 1.7 }}>
          注意：{point.note}
        </p>
      )}
    </article>
  );
}

/** 学习页 · 语法与运用：按 N5～N1 分级阅读动词语法教程 */
export default function GrammarUsageScreen() {
  // 做题偏好：是否显示振假名（与训练页共用同一开关）
  const [prefs] = useState(() => loadProgress().preferences);
  const [level, setLevel] = useState<GrammarUsageLevel>("N5");
  const lessons = useMemo(
    () => GRAMMAR_USAGE_LESSONS.filter((lesson) => lesson.level === level),
    [level],
  );
  const [openId, setOpenId] = useState<string | null>(lessons[0]?.id ?? null);

  /** 切换级别时展开该级别的第一课 */
  const changeLevel = (next: GrammarUsageLevel) => {
    setLevel(next);
    setOpenId(GRAMMAR_USAGE_LESSONS.find((lesson) => lesson.level === next)?.id ?? null);
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section style={card}>
        <p style={{ margin: "0 0 12px", fontSize: 14, lineHeight: 1.8, ...muted }}>
          按级别系统学习动词语法：每个语法点包含接续、语感、日语例句与中文翻译。
          例句的振假名可在「设置 → 做题偏好」中关闭。
        </p>
        <div role="tablist" aria-label="语法级别" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {GRAMMAR_USAGE_LEVELS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={level === item}
              onClick={() => changeLevel(item)}
              className={level === item ? "tab-button tab-button-active" : "tab-button"}
              style={{ minWidth: 64 }}
            >
              {item}
            </button>
          ))}
        </div>
        <p style={{ margin: "12px 0 0", fontSize: 13, color: "var(--text-tertiary)" }}>
          {level} 级别共 {lessons.length} 课 · 点击课程展开讲解
        </p>
      </section>

      {lessons.map((lesson) => {
        const open = openId === lesson.id;
        return (
          <section key={lesson.id} className="list-in" style={card}>
            <button
              type="button"
              onClick={() => setOpenId(open ? null : lesson.id)}
              aria-expanded={open}
              style={{
                display: "flex",
                width: "100%",
                gap: 12,
                alignItems: "flex-start",
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                textAlign: "left",
                color: "var(--text)",
              }}
            >
              <span style={{ flex: 1, display: "grid", gap: 4 }}>
                <span style={{ fontSize: 18, fontWeight: 600 }}>{lesson.title}</span>
                <span style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                  {lesson.summary}
                </span>
              </span>
              <span
                style={{
                  fontSize: 12,
                  color: "var(--text-tertiary)",
                  whiteSpace: "nowrap",
                  marginTop: 4,
                }}
              >
                {lesson.points.length} 个语法点 · {open ? "收起" : "展开"}
              </span>
            </button>

            <div className={open ? "expandable expandable-open" : "expandable"} aria-hidden={!open}>
              <div className="expandable-inner">
                <div style={{ display: "grid", gap: 12, paddingTop: 14 }}>
                  {lesson.points.map((point) => (
                    <PointBlock
                      key={point.pattern}
                      point={point}
                      showReading={prefs.showFurigana}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>
        );
      })}

      <p style={{ margin: 0, fontSize: 13, color: "var(--text-tertiary)", lineHeight: 1.8 }}>
        学完一节后，可以到「活用」里选择对应级别的书，用五类题型检验是否真的会用。
      </p>
    </div>
  );
}
