import { useState } from "react";
import { VERB_TYPE_LABELS } from "../domain/conjugate";
import { verbs } from "../data/verbs";
import {
  loadClassifyWrongEntries,
  removeClassifyWrongEntry,
  type ClassifyWrongEntry,
} from "../storage/classifyWrongbook";

const VERB_BY_ID = new Map(verbs.map((v) => [v.id, v]));

interface ClassifyWrongBookProps {
  /** 练习选中的分类错题 */
  onPractice: (entries: ClassifyWrongEntry[]) => void;
}

/** 形辩独立错题本：与变形训练错题本分开 */
export default function ClassifyWrongBook({ onPractice }: ClassifyWrongBookProps) {
  const [entries, setEntries] = useState<ClassifyWrongEntry[]>(() => loadClassifyWrongEntries());
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const toggleEntry = (verbId: string) =>
    setSelected((prev) =>
      prev.includes(verbId) ? prev.filter((x) => x !== verbId) : [...prev, verbId],
    );

  const allSelected = entries.length > 0 && selected.length === entries.length;
  const selectedEntries = entries.filter((e) => selected.includes(e.verbId));

  const remove = (verbId: string) => {
    removeClassifyWrongEntry(verbId);
    setEntries((prev) => prev.filter((e) => e.verbId !== verbId));
    setSelected((prev) => prev.filter((x) => x !== verbId));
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
        {expanded ? "▼" : "▶"} 分类错题本（{entries.length}）
      </button>

      {expanded && (
        <div className="fade-slide-in" style={{ marginTop: 8 }}>
          {entries.length === 0 ? (
            <p style={{ margin: "8px 0 0", fontSize: 14, color: "var(--text-secondary)" }}>
              暂无分类错题。形辩训练中判错的动词会自动收录到这里。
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
                  onClick={() => setSelected(allSelected ? [] : entries.map((e) => e.verbId))}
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
                  已选 {selected.length} / {entries.length} 个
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
                  const verb = VERB_BY_ID.get(entry.verbId);
                  const checked = selected.includes(entry.verbId);
                  return (
                    <li
                      key={entry.verbId}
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
                        onChange={() => toggleEntry(entry.verbId)}
                        aria-label={`选择 ${verb?.kanji ?? entry.verbId}`}
                        style={{ cursor: "pointer" }}
                      />
                      <span style={{ flex: 1, fontSize: 16 }}>
                        {verb ? verb.kanji : entry.verbId}
                        {verb && (
                          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                            {" · "}
                            {verb.meaning} · 正确类型 {VERB_TYPE_LABELS[verb.type]}
                          </span>
                        )}
                        <span style={{ marginLeft: 8, fontSize: 12, color: "var(--text-tertiary)" }}>
                          错 {entry.wrongCount} 次
                        </span>
                      </span>
                      <button
                        onClick={() => remove(entry.verbId)}
                        aria-label={`删除 ${verb?.kanji ?? entry.verbId} 的分类错题`}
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
