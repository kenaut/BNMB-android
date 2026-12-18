import { describe, expect, it } from "vitest";
import { ALL_FORMS } from "./conjugate";
import { FORM_DOCS, TYPE_JUDGE_STEPS, TYPE_ORDER, demoVerbFor, formRule } from "./guides";

describe("FORM_DOCS", () => {
  it("覆盖全部 12 种形态，且每种形态都有四类动词的规则", () => {
    expect(FORM_DOCS.map((d) => d.form).sort()).toEqual([...ALL_FORMS].sort());
    for (const doc of FORM_DOCS) {
      for (const type of TYPE_ORDER) {
        expect(doc.rules[type].rule.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("formRule", () => {
  it("按形态与动词类型返回对应规则", () => {
    expect(formRule("te", "godan").rule).toContain("音便");
    expect(formRule("masu", "ichidan").rule).toContain("ます");
    expect(formRule("potential", "suru").rule).toContain("できる");
  });
});

describe("TYPE_JUDGE_STEPS", () => {
  it("包含判别四类动词的关键步骤", () => {
    const text = TYPE_JUDGE_STEPS.join("");
    expect(TYPE_JUDGE_STEPS.length).toBeGreaterThan(3);
    for (const keyword of ["する", "来る", "五段", "一段"]) {
      expect(text).toContain(keyword);
    }
  });
});

describe("demoVerbFor", () => {
  it("返回同类型且不同于当前题目的演示动词", () => {
    const demo = demoVerbFor("godan", "kaku");
    expect(demo).not.toBeNull();
    expect(demo?.type).toBe("godan");
    expect(demo?.id).not.toBe("kaku");
  });

  it("该类型没有其他动词时返回 null（カ变只有 来る）", () => {
    expect(demoVerbFor("kuru", "kuru")).toBeNull();
  });
});
