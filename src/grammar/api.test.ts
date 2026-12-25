import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGrammarSet } from "../api/client";
import { loadGrammarSets } from "./api";
import { emptyGrammarCache, saveGrammarCache } from "./cache";

vi.mock("../api/client", () => ({
  getGrammarSet: vi.fn(),
  getGrammarBooks: vi.fn(),
}));

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

const cachedQuestion = {
  id: "n5-1-q01",
  setId: "n5-1",
  kind: "context_choice" as const,
  prompt: "选正确的",
  sentence: "毎朝七時に（　）。",
  verb: "",
  targetForm: "",
  choices: ["起きます"],
  answer: "起きます",
  alternatives: [],
  explanation: "解析",
  audioText: "",
  sortOrder: 1,
};

const fetchedQuestion = { ...cachedQuestion, id: "n5-2-q01", setId: "n5-2" };

describe("loadGrammarSets", () => {
  beforeEach(() => {
    const storage = memoryStorage();
    (globalThis as { window?: unknown }).window = { localStorage: storage };
    vi.clearAllMocks();
    saveGrammarCache({
      ...emptyGrammarCache(),
      books: [
        {
          id: "bnmb-n5",
          title: "N5",
          level: "N5",
          description: "",
          sortOrder: 1,
          free: true,
          version: 1,
          updatedAt: 1,
          chapterCount: 2,
          questionCount: 2,
          chapters: [
            { id: "n5-1", level: "N5", title: "ます形", summary: "", sortOrder: 1, free: true, version: 1, updatedAt: 1, questionCount: 1 },
            { id: "n5-2", level: "N5", title: "て形", summary: "", sortOrder: 2, free: true, version: 1, updatedAt: 1, questionCount: 1 },
          ],
        },
      ],
      details: {
        "n5-1": { version: 1, fetchedAt: 1, questions: [cachedQuestion] },
      },
    });
  });

  it("只拉取未缓存的章节，保持顺序并写入缓存", async () => {
    vi.mocked(getGrammarSet).mockResolvedValue({
      set: {
        id: "n5-2",
        bookId: "bnmb-n5",
        level: "N5",
        title: "て形",
        summary: "",
        sortOrder: 2,
        free: true,
        version: 1,
        updatedAt: 1,
        questionCount: 1,
      },
      questions: [fetchedQuestion],
    });

    const results = await loadGrammarSets(["n5-2", "n5-1"]);
    expect(getGrammarSet).toHaveBeenCalledTimes(1);
    expect(getGrammarSet).toHaveBeenCalledWith("n5-2");
    expect(results.map((r) => r.detail.questions[0].id)).toEqual(["n5-2-q01", "n5-1-q01"]);
    expect(results[0].fromCache).toBe(false);
    expect(results[1].fromCache).toBe(true);
    const raw = JSON.parse(window.localStorage.getItem("bnmb-grammar-cache")!);
    expect(Object.keys(raw.details).sort()).toEqual(["n5-1", "n5-2"]);
  });
});
