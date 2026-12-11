import { useState } from "react";
import type { VerbLevel } from "../domain/types";
import { filterVerbsByLevels, VERB_LEVELS, verbs } from "../data/verbs";
import type { ClassifyWrongEntry } from "../storage/classifyWrongbook";
import ClassifyStats from "./ClassifyStats";
import ClassifyWrongBook from "./ClassifyWrongBook";

interface ClassifyHomeProps {
  /** 开始计分训练：仅按等级筛选（空数组视为全部等级） */
  onStart: (levels: VerbLevel[]) => void;
  /** 练习选中的分类错题（不计分） */
  onStartWrong: (entries: ClassifyWrongEntry[]) => void;
}

/**
 * 形辩入口页：训练入口 + 等级自选 + 独立错题本 + 独立统计。
 * 与变形训练入口互不影响。
 */
export default function ClassifyHome({ onStart, onStartWrong }: ClassifyHomeProps) {
  const [levels, setLevels] = useState<VerbLevel[]>([...VERB_LEVELS]);

  const toggleLevel = (lv: VerbLevel) =>
    setLevels((prev) => (prev.includes(lv) ? prev.filter((x) => x !== lv) : [...prev, lv]));
  const allPicked = levels.length === VERB_LEVELS.length;
  const poolCount = filterVerbsByLevels(levels).length;
  const canStart = levels.length > 0 && poolCount > 0;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: "32px 24px",
          textAlign: "center",
        }}
      >
        <h2 style={{ marginTop: 0, marginBottom: 8 }}>形辩 · 判断动词类型</h2>
        <p style={{ color: "var(--text-secondary)", marginTop: 0 }}>
          给出一个动词，判断它是 五段 / 一段 / サ变 / カ变。题库与变形训练独立。
        </p>
        <p style={{ fontSize: 14, color: "var(--text-tertiary)", marginBottom: 20 }}>
          每回合 10 题 · 计入火花连胜 · XP 为变形训练的 50%
        </p>

        <div
          style={{
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: 16,
            textAlign: "left",
            maxWidth: 520,
            margin: "0 auto",
          }}
        >
          <p style={{ margin: "0 0 4px", fontSize: 14, color: "var(--text-secondary)" }}>
            单词等级（可多选，自选练习仅按等级筛选）
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {VERB_LEVELS.map((lv) => {
              const active = levels.includes(lv);
              return (
                <button
                  key={lv}
                  onClick={() => toggleLevel(lv)}
                  aria-pressed={active}
                  style={{
                    cursor: "pointer",
                    fontSize: 14,
                    padding: "6px 14px",
                    borderRadius: 16,
                    backgroundColor: active ? "var(--accent-bg)" : "var(--surface)",
                    color: active ? "var(--accent)" : "var(--text)",
                    border: active ? "2px solid var(--accent)" : "1px solid var(--border)",
                  }}
                >
                  {lv}
                </button>
              );
            })}
            <button
              onClick={() => setLevels(allPicked ? [] : [...VERB_LEVELS])}
              style={{
                cursor: "pointer",
                fontSize: 13,
                padding: "6px 10px",
                borderRadius: 16,
                border: "none",
                background: "none",
                color: "var(--text-secondary)",
              }}
            >
              {allPicked ? "清空" : "全选"}
            </button>
          </div>
          <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--text-tertiary)" }}>
            当前等级范围共 {poolCount} 个动词
          </p>
        </div>

        <div style={{ marginTop: 20 }}>
          <button
            onClick={() => onStart(levels)}
            disabled={!canStart}
            className="btn-primary"
            style={{ fontSize: 20, padding: "12px 48px", opacity: canStart ? 1 : 0.5 }}
          >
            开始训练
          </button>
        </div>
        <p style={{ margin: "12px 0 0", fontSize: 13, color: "var(--text-tertiary)" }}>
          共 {verbs.length} 个动词 · 分类训练成绩与变形训练分开统计
        </p>
      </section>

      <ClassifyWrongBook onPractice={onStartWrong} />
      <ClassifyStats />
    </div>
  );
}
