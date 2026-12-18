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
});

describe("checkGrammarAnswer", () => {
  it("标准答案与假名备选答案都算正确", () => {
    expect(checkGrammarAnswer("書きます", question())).toBe(true);
    expect(checkGrammarAnswer("かきます", question())).toBe(true);
    expect(checkGrammarAnswer(" かきます", question())).toBe(true);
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
