import { describe, expect, it } from "vitest";
import { conjugate, CONJUGATABLE_FORMS } from "../domain/conjugate";
import { formToFurigana } from "../domain/furigana";
import { verbs } from "../data/verbs";
import {
  checkAnswer,
  checkChoice,
  createChoiceOptions,
  createQuestion,
  createQuestions,
  sameStemWrongTails,
  wrongTypeForms,
} from "./quiz";

describe("createQuestion", () => {
  it("rng=0 时选中词库第一个动词与第一个形态（ます形）", () => {
    const q = createQuestion(verbs, undefined, () => 0);
    expect(q.verb).toBe(verbs[0]);
    expect(q.form).toBe("masu");
    expect(q.answer).toEqual(conjugate(verbs[0], "masu"));
  });

  it("随机出题的答案始终与活用引擎一致", () => {
    for (let i = 0; i < 50; i++) {
      const q = createQuestion();
      expect(q.answer).toEqual(conjugate(q.verb, q.form));
    }
  });

  it("支持限定词库范围出题", () => {
    const pool = verbs.filter((v) => v.type === "kuru");
    for (let i = 0; i < 10; i++) {
      expect(createQuestion(pool).verb.type).toBe("kuru");
    }
  });
});

describe("选择题", () => {
  const kaku = verbs.find((v) => v.id === "kaku")!;

  it("选项恰好 4 个、互不重复、且包含正确答案", () => {
    for (let i = 0; i < 30; i++) {
      const q = createQuestion(verbs, undefined, Math.random, "choice");
      expect(q.kind).toBe("choice");
      expect(q.options).toHaveLength(4);
      const keys = q.options!.map((o) => `${o.kanji}|${o.kana}`);
      expect(new Set(keys).size).toBe(4);
      const correct = q.options!.filter(
        (o) => o.kanji === q.answer.kanji && o.kana === q.answer.kana,
      );
      expect(correct).toHaveLength(1);
    }
  });

  it("干扰项为同词干的错误词尾（词干相同、词尾不同）", () => {
    const miru = verbs.find((v) => v.kana === "みる")!;
    for (let i = 0; i < 20; i++) {
      const options = createChoiceOptions(miru, "te", verbs, Math.random);
      const correct = conjugate(miru, "te"); // 見て
      expect(options).toContainEqual(correct);
      const others = options.filter(
        (o) => !(o.kanji === correct.kanji && o.kana === correct.kana),
      );
      expect(others).toHaveLength(3);
      for (const o of others) {
        expect(o.kana.startsWith("み")).toBe(true); // 词干相同
        expect(o.kana).not.toBe(correct.kana); // 词尾不同
      }
    }
  });

  it("词库只有 1 个动词时，干扰项仍是同词干错误词尾", () => {
    const options = createChoiceOptions(kaku, "te", [kaku], () => 0.5);
    expect(options).toHaveLength(4);
    const correct = conjugate(kaku, "te"); // 書いて
    expect(options).toContainEqual(correct);
    for (const o of options) {
      if (o.kanji === correct.kanji && o.kana === correct.kana) continue;
      expect(o.kana.startsWith("か")).toBe(true);
      expect(o.kana).not.toBe(correct.kana);
    }
  });

  it("来る 正向选择题走回退路径：干扰项来自其他动词的同形态", () => {
    const kuru = verbs.find((v) => v.type === "kuru")!;
    const options = createChoiceOptions(kuru, "te", verbs, () => 0.5);
    expect(options).toHaveLength(4);
    expect(options).toContainEqual({ kanji: "来て", kana: "きて" });
    for (const o of options) {
      if (o.kanji === "来て" && o.kana === "きて") continue;
      expect(o.kanji.startsWith("来")).toBe(false);
    }
  });

  it("同词干陷阱生成：ある 的ない形与 する 本体返回空数组（走回退）", () => {
    const aru = verbs.find((v) => v.kana === "ある")!;
    const suru = verbs.find((v) => v.kana === "する")!;
    expect(sameStemWrongTails(aru, "nai")).toEqual([]);
    expect(sameStemWrongTails(suru, "te")).toEqual([]);
    // ある 的可能形（ありえる）含词干，可生成陷阱
    expect(sameStemWrongTails(aru, "potential").length).toBeGreaterThan(0);
  });

  it("一段动词正向选择题包含「当五段活用」陷阱（見る→見って）", () => {
    const miru = verbs.find((v) => v.kana === "みる")!;
    const options = createChoiceOptions(miru, "te", verbs, () => 0.5);
    expect(options).toContainEqual({ kanji: "見って", kana: "みって" });
  });

  it("五段动词正向选择题包含「当一段活用」陷阱（書く→書て）", () => {
    const kaku = verbs.find((v) => v.id === "kaku")!;
    const options = createChoiceOptions(kaku, "te", verbs, () => 0.5);
    expect(options).toContainEqual({ kanji: "書て", kana: "かて" });
  });

  it("可能形的一段落陷阱即「ら抜き」错误（食べれる）", () => {
    const taberu = verbs.find((v) => v.kana === "たべる")!;
    expect(wrongTypeForms(taberu, "potential")).toEqual([
      { kanji: "食べれる", kana: "たべれる" },
    ]);
  });

  it("全库「错误类型活用」陷阱的振假名均可对齐", () => {
    for (const v of verbs) {
      for (const form of CONJUGATABLE_FORMS) {
        for (const t of wrongTypeForms(v, form)) {
          const segs = formToFurigana(t);
          expect(segs.map((s) => s.text).join("")).toBe(t.kanji);
          expect(segs.map((s) => s.reading ?? s.text).join("")).toBe(t.kana);
        }
      }
    }
  });

  it("全库陷阱选项的汉字/假名均可对齐振假名（选项经 RubyText 渲染，不容报错）", () => {
    for (const v of verbs) {
      for (const form of CONJUGATABLE_FORMS) {
        for (const t of sameStemWrongTails(v, form)) {
          const segs = formToFurigana(t);
          expect(segs.map((s) => s.text).join("")).toBe(t.kanji);
          expect(segs.map((s) => s.reading ?? s.text).join("")).toBe(t.kana);
        }
      }
    }
  });

  it("checkChoice：汉字+读音一致才算对", () => {
    const answer = conjugate(kaku, "te"); // 書いて / かいて
    expect(checkChoice({ kanji: "書いて", kana: "かいて" }, answer)).toBe(true);
    // 同字形不同读音（如把 来て 读错）不算对
    expect(checkChoice({ kanji: "書いて", kana: "かいた" }, answer)).toBe(false);
  });

  it("createQuestions：choiceRatio=1 时正向全为选择题、逆向全为填空；=0 全为填空", () => {
    const allChoice = createQuestions(10, verbs, undefined, Math.random, 1);
    for (const q of allChoice) {
      if (q.direction === "reverse") {
        expect(q.kind).toBe("input");
        expect(q.options).toBeUndefined();
      } else {
        expect(q.kind).toBe("choice");
        expect(q.options).toHaveLength(4);
      }
    }

    const allInput = createQuestions(10, verbs, undefined, Math.random, 0);
    expect(allInput.every((q) => q.kind === "input" && q.options === undefined)).toBe(true);

    const keys = allChoice.map((q) => `${q.verb.id}:${q.form}`);
    expect(new Set(keys).size).toBe(10);
  });
});

describe("逆向题（活用形 → 辞书形）", () => {
  it("题面是活用形，答案是辞书形", () => {
    const kaku = verbs.find((v) => v.id === "kaku")!;
    const q = createQuestion([kaku], ["te"], () => 0, "input", "reverse");
    expect(q.direction).toBe("reverse");
    expect(q.given).toEqual({ kanji: "書いて", kana: "かいて" });
    expect(q.answer).toEqual({ kanji: "書く", kana: "かく" });
    expect(checkAnswer("書く", q.answer)).toBe(true);
    expect(checkAnswer("かく", q.answer)).toBe(true); // 假名作答也算对
  });

  it("来る 的逆向题：题面带正确读音（来て/きて → 来る/くる）", () => {
    const kuru = verbs.find((v) => v.id === "kuru")!;
    const q = createQuestion([kuru], ["te"], () => 0, "input", "reverse");
    expect(q.given).toEqual({ kanji: "来て", kana: "きて" });
    expect(q.answer).toEqual({ kanji: "来る", kana: "くる" });
  });

  it("逆向题只出填空题（题面已显示汉字，4 选 1 会直接送分）", () => {
    for (let i = 0; i < 30; i++) {
      const q = createQuestion(verbs, undefined, Math.random, "choice", "reverse");
      expect(q.kind).toBe("input");
      expect(q.options).toBeUndefined();
    }
  });

  it("dictionary 不能作为出题形态", () => {
    expect(() => createQuestion(verbs, ["dictionary"], () => 0)).toThrow(/dictionary/);
  });
});

describe("出题形态范围", () => {
  it("逆向题只在给定形态范围内出题（不会出现未解锁形态）", () => {
    const scope = CONJUGATABLE_FORMS.slice(0, 4); // 模拟闯关模式首批 4 形
    for (let i = 0; i < 20; i++) {
      const questions = createQuestions(10, verbs, scope);
      for (const q of questions) {
        expect(scope).toContain(q.form);
      }
    }
  });
});

describe("createQuestions（回合内不重复）", () => {
  it("10 题的 动词×形态×方向 组合两两不同，且答案与引擎一致", () => {
    const questions = createQuestions(10);
    expect(questions).toHaveLength(10);
    const keys = questions.map((q) => `${q.verb.id}:${q.form}:${q.direction}`);
    expect(new Set(keys).size).toBe(10);
    for (const q of questions) {
      const expected =
        q.direction === "reverse"
          ? { kanji: q.verb.kanji, kana: q.verb.kana }
          : conjugate(q.verb, q.form);
      expect(q.answer).toEqual(expected);
    }
  });

  it("可以取满全部组合（动词数 × 11 活用形 × 2 方向）", () => {
    const total = verbs.length * 11 * 2;
    const questions = createQuestions(total);
    expect(new Set(questions.map((q) => `${q.verb.id}:${q.form}:${q.direction}`)).size).toBe(total);
  });

  it("超出组合数时抛错", () => {
    expect(() => createQuestions(verbs.length * 11 * 2 + 1)).toThrow(/超过可用组合数/);
  });

  it("限定词库后组合数按词库计算（1 词 × 11 × 2 = 22）", () => {
    const pool = verbs.filter((v) => v.type === "kuru");
    expect(createQuestions(22, pool).every((q) => q.verb.type === "kuru")).toBe(true);
    expect(() => createQuestions(23, pool)).toThrow();
  });

  it("正向与逆向题都会出现在回合中", () => {
    const questions = createQuestions(40);
    const directions = new Set(questions.map((q) => q.direction));
    expect(directions).toEqual(new Set(["forward", "reverse"]));
  });

  it("directionMode=reverse-only 时只出逆向题，forward-only 时只出正向题", () => {
    const pool = verbs.filter((v) => v.type === "kuru");
    const reverse = createQuestions(10, pool, undefined, Math.random, 0.5, "reverse-only");
    expect(new Set(reverse.map((q) => q.direction))).toEqual(new Set(["reverse"]));
    const forward = createQuestions(10, pool, undefined, Math.random, 0.5, "forward-only");
    expect(new Set(forward.map((q) => q.direction))).toEqual(new Set(["forward"]));
    expect(() => createQuestions(12, pool, ["te"], Math.random, 0.5, "reverse-only")).toThrow();
  });
});

describe("checkAnswer", () => {
  const answer = { kanji: "書いて", kana: "かいて" };

  it("接受汉字作答", () => {
    expect(checkAnswer("書いて", answer)).toBe(true);
  });

  it("接受假名作答", () => {
    expect(checkAnswer("かいて", answer)).toBe(true);
  });

  it("忽略首尾与中间的空白（含全角空格）", () => {
    expect(checkAnswer("　書いて ", answer)).toBe(true);
  });

  it("拒绝错误答案与空输入", () => {
    expect(checkAnswer("書きて", answer)).toBe(false);
    expect(checkAnswer("", answer)).toBe(false);
    expect(checkAnswer("   ", answer)).toBe(false);
  });

  it("来る：汉字与读音两种表记都接受", () => {
    const kite = { kanji: "来て", kana: "きて" };
    expect(checkAnswer("来て", kite)).toBe(true);
    expect(checkAnswer("きて", kite)).toBe(true);
  });
});
