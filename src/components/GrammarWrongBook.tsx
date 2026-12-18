import { useMemo, useState } from "react";
import { GRAMMAR_KIND_LABELS, type GrammarQuestionKind } from "../grammar/types";
import {
  clearGrammarWrongBook,
  loadGrammarWrongEntries,
  removeGrammarWrongEntry,
  type GrammarWrongEntry,
} from "../storage/grammarWrongbook";

interface GrammarWrongBookProps {
  /** 用错题开始一局练习（不计分） */
  onStart: (entries: GrammarWrongEntry[]) => void;
  /** 错题本内容变化后通知父组件刷新 */
  onChanged: () => void;
  /** 练习结束后递增，触发重新读取 */
  refreshKey?: number;
}

/** 语法活用独立错题本：可全选练习、单条删除、清空 */
export default function GrammarWrongBook({ onStart, onChanged, refreshKey = 0 }: GrammarWrongBookProps) {
  const entries = useMemo(() => loadGrammarWrongEntries(), [refreshKey]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const picked = entries.filter((entry) => selected.has(entry.question.id));
  const allPicked = entries.length > 0 && picked.length === entries.length;

  if (entries.length === 0) {
    return (
      <section
        style={{
          backgroundColor: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: 16,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 18 }}>语法活用错题本</h2>
        <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--text-tertiary)" }}>
          暂无错题。答错的语法题会自动收录到这里，可单独重练。
        </p>
      </section>
    );
  }

  return (
    <section
      style={{
        backgroundColor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: 16,
        display: "grid",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>语法活用错题本（{entries.length}）</h2>
        <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
          与变形训练、形辩的错题本分开
        </span>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={() =>
            setSelected(allPicked ? new Set() : new Set(entries.map((e) => e.question.id)))
          }
          style={secondaryStyle}
        >
          {allPicked ? "取消全选" : "全选"}
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={picked.length === 0}
          onClick={() => onStart(picked)}
          style={{ minWidth: 140 }}
        >
          练习所选（{picked.length}）
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("确定清空语法活用错题本吗？此操作不可撤销。")) {
              clearGrammarWrongBook();
              setSelected(new Set());
              onChanged();
            }
          }}
          style={secondaryStyle}
        >
          清空错题
        </button>
      </div>

      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
        {entries.map((entry) => {
          const id = entry.question.id;
          return (
            <li
              key={id}
              className="list-in"
              style={{
                border: "1px solid var(--border)",
                borderRadius: 6,
                padding: "10px 12px",
                backgroundColor: "var(--surface-subtle)",
                display: "grid",
                gap: 6,
              }}
            >
              <label style={{ display: "flex", gap: 8, alignItems: "flex-start", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={selected.has(id)}
                  onChange={() => toggle(id)}
                  style={{ marginTop: 4, width: 16, height: 16, accentColor: "var(--accent)" }}
                />
                <span style={{ fontSize: 14, lineHeight: 1.7 }}>
                  <span style={{ color: "var(--text-tertiary)", fontSize: 12 }}>
                    [{GRAMMAR_KIND_LABELS[entry.question.kind as GrammarQuestionKind] ?? entry.question.kind}]{" "}
                    {entry.setTitle} · 错 {entry.wrongCount} 次
                  </span>
                  <br />
                  {entry.question.sentence || entry.question.prompt}
                </span>
              </label>
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                正确答案：{entry.question.answer}
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    removeGrammarWrongEntry(id);
                    onChanged();
                  }}
                  style={{ ...secondaryStyle, minHeight: 32, padding: "4px 12px", fontSize: 13 }}
                >
                  移出错题本
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const secondaryStyle: React.CSSProperties = {
  minHeight: 40,
  padding: "8px 16px",
  fontSize: 14,
  border: "1px solid var(--border)",
  borderRadius: 6,
  cursor: "pointer",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
};
