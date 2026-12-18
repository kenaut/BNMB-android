import type { CSSProperties } from "react";
import type { Verb, VerbType } from "../domain/types";
import { ALL_FORMS, conjugate, FORM_LABELS, VERB_TYPE_LABELS } from "../domain/conjugate";
import { CLASS_DOCS, FORM_DOCS, TYPE_JUDGE_STEPS, TYPE_ORDER } from "../domain/guides";
import { verbs } from "../data/verbs";
import RubyText from "./RubyText";

const card: CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: "16px 20px",
};

const muted: CSSProperties = { color: "var(--text-secondary)" };

/** 教程演示动词：直接取自词库，示例永远与活用引擎输出一致 */
function pickVerb(id: string): Verb {
  const v = verbs.find((x) => x.id === id);
  if (!v) throw new Error(`教程演示动词缺失: ${id}`);
  return v;
}

const DEMO: Record<VerbType, Verb> = {
  godan: pickVerb("kaku"), // 書く
  ichidan: pickVerb("taberu"), // 食べる
  suru: pickVerb("suru"),
  kuru: pickVerb("kuru"),
};

/** 学习页：动词三分类 + 全部活用形教程 */
export default function LearnScreen({ active = true }: { active?: boolean }) {
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section style={card}>
        <h2 style={{ marginTop: 0 }}>配套视频</h2>
        {/* 切离学习页时卸载播放器，避免视频在后台继续播放占用资源 */}
        {active && (
          <video
            src={new URL("../../video.mp4", import.meta.url).href}
            controls
            playsInline
            preload="metadata"
            style={{ width: "100%", display: "block", borderRadius: 6, backgroundColor: "#000" }}
          >
            您的设备不支持视频播放。
          </video>
        )}
      </section>

      <section style={card}>
        <h2 style={{ marginTop: 0 }}>动词三分类</h2>
        <p style={muted}>日语动词按活用规则分为三类。分类决定变形规则，做题前先学会判断类别。</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12 }}>
          {CLASS_DOCS.map((c) => (
            <div key={c.type} style={{ border: "1px solid var(--border-muted)", borderRadius: 6, padding: "12px 16px" }}>
              <h3 style={{ marginTop: 0, marginBottom: 8, fontSize: 16 }}>{c.title}</h3>
              <p style={{ ...muted, fontSize: 14, margin: "0 0 8px" }}>{c.desc}</p>
              <p style={{ fontSize: 15, margin: "0 0 4px" }}>
                例词：
                {c.examples.map((e, i) => (
                  <span key={e.kanji} style={{ marginRight: i === c.examples.length - 1 ? 0 : 10 }}>
                    <RubyText kanji={e.kanji} kana={e.kana} />
                  </span>
                ))}
              </p>
              {c.warn && <p style={{ fontSize: 13, color: "var(--warning-text)", margin: 0 }}>注意：{c.warn}</p>}
            </div>
          ))}
        </div>
        <h3 style={{ fontSize: 16 }}>判别流程</h3>
        <ol style={{ margin: 0, paddingLeft: 24, lineHeight: 1.9 }}>
          {TYPE_JUDGE_STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>

      <section style={card}>
        <h2 style={{ marginTop: 0 }}>活用速查表</h2>
        <p style={muted}>
          四类代表动词（五段＝書く、一段＝食べる、サ变＝する、カ变＝来る）在全部{" "}
          {ALL_FORMS.length} 种形态下的变化，示例由应用内的活用引擎实时计算。点击形态展开。
        </p>
        <div style={{ display: "grid", gap: 8 }}>
          {FORM_DOCS.map((doc) => (
            <details
              key={doc.form}
              className="form-doc"
              style={{ border: "1px solid var(--border-muted)", borderRadius: 6, backgroundColor: "var(--surface)" }}
            >
              <summary
                style={{
                  padding: "12px 14px",
                  fontSize: 15,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {FORM_LABELS[doc.form]}
              </summary>
              <div style={{ padding: "0 14px 12px" }}>
                <p style={{ ...muted, fontSize: 13, margin: "0 0 8px" }}>{doc.usage}</p>
                <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8 }}>
                  {TYPE_ORDER.map((t) => {
                    const r = doc.rules[t];
                    const c = conjugate(DEMO[t], doc.form);
                    return (
                      <li key={t} style={{ fontSize: 14 }}>
                        <strong>{VERB_TYPE_LABELS[t]}</strong>：{r.rule}（
                        <RubyText kanji={c.kanji} kana={c.kana} />
                        ）
                        {r.note && <span style={{ color: "var(--warning-text)" }}>　※ {r.note}</span>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </details>
          ))}
        </div>
      </section>

      <section style={card}>
        <h2 style={{ marginTop: 0 }}>特殊变化</h2>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.9 }}>
          <li>行く：て形／た形是「行って／行った」，而不是音便规则的「行いて／行いた」。</li>
          <li>ある：否定形是「ない」（没有 あらない）；可能形是「ありえる」。</li>
          <li>サ变动词的可能形是「できる」：勉強する → 勉強できる。</li>
          <li>二类动词的「られる」一形多用：可能（食べられる＝能吃）、受身（＝被吃）、尊敬，靠语境区分。</li>
          <li>来る 的读音随形态变化：来ます（きます）、来ない（こない）、来て（きて）。</li>
        </ul>
      </section>
    </div>
  );
}
