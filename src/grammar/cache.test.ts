import { describe, expect, it } from "vitest";
import { emptyGrammarCache, sanitizeGrammarCache } from "./cache";

describe("sanitizeGrammarCache", () => {
  it("丢弃结构不完整的书、章节与题目，保留有效内容", () => {
    const cache = sanitizeGrammarCache({
      books: [
        {
          id: "bnmb-n5",
          title: "变にまびJLPT-N5级动词语法",
          level: "N5",
          description: "",
          sortOrder: 1,
          free: true,
          version: 1,
          updatedAt: 1,
          chapterCount: 1,
          questionCount: 1,
          chapters: [
            { id: "n5-1", level: "N5", title: "ます形", summary: "", questionCount: 1 },
            { nope: true },
          ],
        },
        { nope: true },
      ],
      booksFetchedAt: 123,
      details: {
        "n5-1": {
          version: 1,
          fetchedAt: 1,
          questions: [
            {
              id: "n5-1-q01",
              setId: "n5-1",
              kind: "context_choice",
              prompt: "选正确的",
              sentence: "毎朝七時に（　）。",
              verb: "",
              targetForm: "",
              choices: ["起きます", "起きる"],
              answer: "起きます",
              alternatives: [],
              translation: "每天早上七点（　）。",
              explanation: "解析",
              audioText: "",
              sortOrder: 1,
            },
            { id: "broken" },
          ],
        },
        empty: { version: 1, fetchedAt: 1, questions: [] },
      },
    });

    expect(cache.books).toHaveLength(1);
    expect(cache.books[0].id).toBe("bnmb-n5");
    expect(cache.books[0].chapters).toHaveLength(1);
    expect(cache.booksFetchedAt).toBe(123);
    expect(Object.keys(cache.details)).toEqual(["n5-1"]);
    expect(cache.details["n5-1"].questions).toHaveLength(1);
    expect(cache.details["n5-1"].questions[0].choices).toEqual(["起きます", "起きる"]);
    expect(cache.details["n5-1"].questions[0].translation).toBe("每天早上七点（　）。");
  });

  it("非对象输入返回空缓存", () => {
    expect(sanitizeGrammarCache(null)).toEqual(emptyGrammarCache());
    expect(sanitizeGrammarCache("bad")).toEqual(emptyGrammarCache());
  });
});
