import { useState } from "react";
import { conjugate, FORM_LABELS } from "../domain/conjugate";
import { verbs } from "../data/verbs";
import {
  loadWrongEntries,
  removeWrongEntry,
  type WrongEntry,
} from "../storage/wrongbook";

interface WrongBookProps {
  /** 练习指定错题（选中的条目或全部条目） */
  onPractice: (entries: WrongEntry[]) => void;
}

const VERB_BY_ID = new Map(verbs.map((v) => [v.id, v]));

/** 错题条目的展示文本：题面 → 目标形态 */
function describeEntry(entry: WrongEntry): { given: string; target: string } {
  const verb = VERB_BY_ID.get(entry.verbId);
  if (!verb) return { given: entry.verbId, target: FORM_LABELS[entry.form] };
  if (entry.direction === "reverse") {
    return { given: conjugate(verb, entry.form).kanji, target: FORM_LABELS.dictionary };
  }
  return { given: verb.kanji, target: FORM_LABELS[entry.form] };
}

/** 主页错题本：展示错题列表，支持选择练习 / 一键练习 / 手动删除 */
export default function WrongBook({ onPractice }: WrongBookProps) {
  const [entries, setEntries] = useState<WrongEntry[]>(() => loadWrongEntries());
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const toggleEntry = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const allSelected = entries.length > 0 && selected.length === entries.length;
  const selectedEntries = entries.filter((e) => selected.includes(e.id));

  const remove = (id: string) => {
    removeWrongEntry(id);
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setSelected((prev) => prev.filter((x) => x !== id));
  };

  return (
    <section
      style={{
        backgroundColor: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: "16px 20px",
        textAlign: "left",
      }}
    >
      <button
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        style={{
          border: "none",
          background: "none",
          color: "var(--accent)",
          cursor: "pointer",
          fontSize: 15,
          fontWeight: 600,
          padding: 4,
        }}
      >
        {expanded ? "▼" : "▶"} 错题本（{entries.length}）
      </button>

      {expanded && (
        <div className="fade-slide-in" style={{ marginTop: 8 }}>
          {entries.length === 0 ? (
            <p style={{ margin: "8px 0 0", fontSize: 14, color: "var(--text-secondary)" }}>
              暂无错题。训练或自由练习中答错的题目会自动收录到这里。
            </p>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  flexWrap: "wrap",
                  margin: "8px 0",
                }}
              >
                <button
                  onClick={() => setSelected(allSelected ? [] : entries.map((e) => e.id))}
                  style={{
                    border: "none",
                    background: "none",
                    color: "var(--text-secondary)",
                    cursor: "pointer",
                    fontSize: 13,
                    padding: 2,
                  }}
                >
                  {allSelected ? "取消全选" : "全选"}
                </button>
                <span style={{ fontSize: 13, color: "var(--text-tertiary)" }}>
                  已选 {selected.length} / {entries.length} 题
                </span>
              </div>

              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "grid",
                  gap: 6,
                  maxHeight: 320,
                  overflowY: "auto",
                }}
              >
                {entries.map((entry) => {
                  const { given, target } = describeEntry(entry);
                  const checked = selected.includes(entry.id);
                  return (
                    <li
                      key={entry.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "6px 10px",
                        borderRadius: 6,
                        backgroundColor: "var(--surface-subtle)",
                        border: "1px solid var(--border-muted)",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEntry(entry.id)}
                        aria-label={`选择 ${given}`}
                        style={{ cursor: "pointer" }}
                      />
                      <span style={{ flex: 1, fontSize: 16 }}>
                        {given}
                        <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                          {" → "}
                          {target}
                        </span>
                        <span
                          style={{
                            marginLeft: 8,
                            fontSize: 12,
                            color: "var(--text-tertiary)",
                          }}
                        >
                          错 {entry.wrongCount} 次
                        </span>
                      </span>
                      <button
                        onClick={() => remove(entry.id)}
                        aria-label={`删除 ${given} 的错题`}
                        style={{
                          border: "none",
                          background: "none",
                          color: "var(--danger)",
                          cursor: "pointer",
                          fontSize: 13,
                          padding: "2px 4px",
                        }}
                      >
                        删除
                      </button>
                    </li>
                  );
                })}
              </ul>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                <button
                  onClick={() => onPractice(selectedEntries)}
                  disabled={selectedEntries.length === 0}
                  className="btn-primary"
                  style={{ fontSize: 14, padding: "8px 16px" }}
                >
                  练习选中（{selectedEntries.length}）
                </button>
                <button
                  onClick={() => onPractice(entries)}
                  style={{
                    cursor: "pointer",
                    fontSize: 14,
                    padding: "8px 16px",
                    borderRadius: 6,
                    border: "1px solid var(--border)",
                    backgroundColor: "var(--surface-subtle)",
                    color: "var(--text)",
                  }}
                >
                  一键练习全部（{entries.length}）
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
