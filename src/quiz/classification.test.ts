import { describe, expect, it } from "vitest";
import type { Verb } from "../domain/types";
import {
  TYPE_OPTIONS,
  checkClassify,
  createClassifyQuestion,
  createClassifyQuestions,
} from "./classification";

const makeVerb = (id: string, type: Verb["type"]): Verb => ({
  id,
  kanji: "書く",
  kana: "かく",
  meaning: "写",
  type,
});

/** 固定序列随机源，便于断言 */
function seq(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

describe("createClassifyQuestion", () => {
  it("正确答案为动词本身类型，选项含四个类型且包含答案", () => {
    const verb = makeVerb("v1", "ichidan");
    const q = createClassifyQuestion(verb);
    expect(q.answer).toBe("ichidan");
    expect(q.options).toHaveLength(4);
    expect([...q.options].sort()).toEqual([...TYPE_OPTIONS].sort());
    expect(q.options).toContain(q.answer);
  });
});

describe("createClassifyQuestions", () => {
  const pool: Verb[] = [
    makeVerb("a", "godan"),
    makeVerb("b", "ichidan"),
    makeVerb("c", "suru"),
    makeVerb("d", "kuru"),
  ];

  it("生成 count 道且动词不重复", () => {
    const qs = createClassifyQuestions(2, pool, seq([0.1, 0.3, 0.6, 0.9]));
    expect(qs).toHaveLength(2);
    expect(new Set(qs.map((q) => q.verb.id)).size).toBe(2);
  });

  it("题数超过词库时按词库数量返回", () => {
    const qs = createClassifyQuestions(99, pool);
    expect(qs).toHaveLength(pool.length);
  });

  it("空词库返回空数组", () => {
    expect(createClassifyQuestions(10, [])).toEqual([]);
  });
});

describe("checkClassify", () => {
  it("类型一致判对，否则判错", () => {
    expect(checkClassify("godan", "godan")).toBe(true);
    expect(checkClassify("godan", "ichidan")).toBe(false);
  });
});
