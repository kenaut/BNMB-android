import { describe, expect, it } from "vitest";
import {
  checkGrammarAnswer,
  isChoiceQuestion,
  normalizeGrammarAnswer,
  type GrammarQuestion,
} from "./types";

function question(overrides: Partial<GrammarQuestion> = {}): GrammarQuestion {
  return {
    id: "n5-1-q03",
    setId: "n5-1",
    kind: "conjugation_fill",
    prompt: "根据目标语法，将指定动词转换为正确形式。",
    sentence: "毎日日本語を（　）。",
    verb: "書く",
    targetForm: "ます形",
    choices: [],
    answer: "書きます",
    alternatives: ["かきます"],
    explanation: "五段动词…",
    audioText: "毎日日本語を書きます。",
    sortOrder: 3,
    ...overrides,
  };
}

describe("normalizeGrammarAnswer", () => {
  it("去除空白并把全角字符转成半角", () => {
    expect(normalizeGrammarAnswer(" 書きます ")).toBe("書きます");
    expect(normalizeGrammarAnswer("ＡＢＣ　１２")).toBe("ABC12");
  });

  it("统一假名宽度、浊点表示与句读符号", () => {
    expect(normalizeGrammarAnswer("ｶｷﾏｽ")).toBe("かきます");
    expect(normalizeGrammarAnswer("か\u3099きます")).toBe("がきます");
    expect(normalizeGrammarAnswer("毎日、日本語を勉強します。")).toBe("毎日日本語を勉強します");
    expect(normalizeGrammarAnswer("まいにちにほんごをべんきょうします.")).toBe(
      "まいにちにほんごをべんきょうします",
    );
  });
});

describe("checkGrammarAnswer", () => {
  it("标准答案与假名备选答案都算正确", () => {
    expect(checkGrammarAnswer("書きます", question())).toBe(true);
    expect(checkGrammarAnswer("かきます", question())).toBe(true);
    expect(checkGrammarAnswer(" かきます", question())).toBe(true);
  });

  it("片假名与平假名、句末标点有无都算正确", () => {
    expect(checkGrammarAnswer("ｶｷﾏｽ", question())).toBe(true);
    const loan = question({ answer: "コーヒー", alternatives: ["こーひー"] });
    expect(checkGrammarAnswer("コーヒー", loan)).toBe(true);
    expect(checkGrammarAnswer("こーひー", loan)).toBe(true);

    const sentence = question({
      kind: "sentence_rewrite",
      answer: "毎日日本語を勉強します。",
      alternatives: ["まいにちにほんごをべんきょうします。"],
    });
    expect(checkGrammarAnswer("毎日日本語を勉強します", sentence)).toBe(true);
    expect(checkGrammarAnswer("まいにちにほんごをべんきょうします", sentence)).toBe(true);
    expect(checkGrammarAnswer("まいにちにほんごをべんきょうします.", sentence)).toBe(true);
    expect(checkGrammarAnswer("毎日日本語勉強します", sentence)).toBe(false);
  });

  it("错误答案与空答案判错", () => {
    expect(checkGrammarAnswer("書く", question())).toBe(false);
    expect(checkGrammarAnswer("   ", question())).toBe(false);
  });
});

describe("isChoiceQuestion", () => {
  it("语境选择与错误识别为点选题，其余为输入题", () => {
    expect(isChoiceQuestion("context_choice")).toBe(true);
    expect(isChoiceQuestion("error_find")).toBe(true);
    expect(isChoiceQuestion("conjugation_fill")).toBe(false);
    expect(isChoiceQuestion("sentence_rewrite")).toBe(false);
    expect(isChoiceQuestion("sentence_combine")).toBe(false);
  });
});
