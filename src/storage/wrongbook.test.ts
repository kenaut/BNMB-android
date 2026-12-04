import { describe, expect, it } from "vitest";
import { conjugate } from "../domain/conjugate";
import { verbs } from "../data/verbs";
import { createQuestionFromEntry, type Question } from "../quiz/quiz";
import type { StorageLike } from "./persistence";
import {
  WRONG_BOOK_KEY,
  addWrongEntry,
  clearWrongBook,
  loadWrongBook,
  loadWrongEntries,
  removeWrongEntry,
  sanitizeWrongBook,
  wrongEntryId,
} from "./wrongbook";

function fakeStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

const verb = verbs[0];

function makeQuestion(
  form: Question["form"] = "masu",
  direction: Question["direction"] = "forward",
): Question {
  return {
    kind: "input",
    direction,
    verb,
    form,
    given:
      direction === "reverse"
        ? conjugate(verb, form)
        : { kanji: verb.kanji, kana: verb.kana },
    answer:
      direction === "reverse"
        ? { kanji: verb.kanji, kana: verb.kana }
        : conjugate(verb, form),
  };
}

describe("错题本", () => {
  it("同一道题重复答错只保留一条，并累计错误次数", () => {
    const storage = fakeStorage();
    addWrongEntry(makeQuestion(), storage, 1000);
    addWrongEntry(makeQuestion(), storage, 2000);

    const entries = loadWrongEntries(storage);
    expect(entries).toHaveLength(1);
    expect(entries[0].wrongCount).toBe(2);
    expect(entries[0].lastWrongAt).toBe(2000);
  });

  it("不同形态或出题方向分别存储", () => {
    const storage = fakeStorage();
    addWrongEntry(makeQuestion("masu", "forward"), storage);
    addWrongEntry(makeQuestion("masu", "reverse"), storage);
    addWrongEntry(makeQuestion("nai", "forward"), storage);

    expect(loadWrongEntries(storage)).toHaveLength(3);
  });

  it("可以手动删除指定错题，并留下删除墓碑供云端同步", () => {
    const storage = fakeStorage();
    addWrongEntry(makeQuestion("masu"), storage);
    addWrongEntry(makeQuestion("nai"), storage);

    const removedId = wrongEntryId(verb.id, "masu", "forward");
    removeWrongEntry(removedId, storage, 5000);
    const state = loadWrongBook(storage);
    expect(state.entries).toHaveLength(1);
    expect(state.entries[0].form).toBe("nai");
    expect(state.deleted[removedId]).toBe(5000);
  });

  it("删除后再次答错会清除墓碑并重新收录", () => {
    const storage = fakeStorage();
    const id = wrongEntryId(verb.id, "masu", "forward");
    addWrongEntry(makeQuestion("masu"), storage, 1000);
    removeWrongEntry(id, storage, 2000);
    addWrongEntry(makeQuestion("masu"), storage, 3000);

    const state = loadWrongBook(storage);
    expect(state.entries).toHaveLength(1);
    expect(state.entries[0].lastWrongAt).toBe(3000);
    expect(state.deleted[id]).toBeUndefined();
  });

  it("旧版纯数组存档可直接读取", () => {
    const storage = fakeStorage();
    storage.setItem(
      WRONG_BOOK_KEY,
      JSON.stringify([
        {
          id: "ignored",
          verbId: verb.id,
          form: "te",
          direction: "forward",
          kind: "input",
          wrongCount: 2,
          lastWrongAt: 100,
        },
      ]),
    );
    const state = loadWrongBook(storage);
    expect(state.entries).toHaveLength(1);
    expect(state.deleted).toEqual({});
  });

  it("云端/导入的原始字段会去重并过滤非法值", () => {
    const state = sanitizeWrongBook(
      [
        {
          verbId: verb.id,
          form: "nai",
          direction: "forward",
          kind: "input",
          wrongCount: 1,
          lastWrongAt: 10,
        },
        {
          verbId: verb.id,
          form: "nai",
          direction: "forward",
          kind: "input",
          wrongCount: 2,
          lastWrongAt: 20,
        },
        { verbId: "", form: "nai", direction: "forward", kind: "input" },
      ],
      { [wrongEntryId(verb.id, "te", "forward")]: 99, bad: -1 },
    );
    expect(state.entries).toHaveLength(1);
    expect(state.entries[0].wrongCount).toBe(3);
    expect(state.deleted).toEqual({ [wrongEntryId(verb.id, "te", "forward")]: 99 });
  });

  it("清除错题本后条目与墓碑都消失", () => {
    const storage = fakeStorage();
    addWrongEntry(makeQuestion(), storage);
    removeWrongEntry(wrongEntryId(verb.id, "masu", "forward"), storage);
    clearWrongBook(storage);
    expect(loadWrongBook(storage)).toEqual({ entries: [], deleted: {} });
  });

  it("旧存档中的重复记录读取时合并", () => {
    const storage = fakeStorage();
    const base = {
      verbId: verb.id,
      form: "te",
      direction: "forward",
      kind: "input",
      lastWrongAt: 100,
    };
    storage.setItem(
      WRONG_BOOK_KEY,
      JSON.stringify([
        { ...base, wrongCount: 1 },
        { ...base, wrongCount: 2, lastWrongAt: 300 },
      ]),
    );

    const entries = loadWrongEntries(storage);
    expect(entries).toHaveLength(1);
    expect(entries[0].wrongCount).toBe(3);
    expect(entries[0].lastWrongAt).toBe(300);
  });

  it("损坏或不合法数据返回空列表", () => {
    const storage = fakeStorage();
    storage.setItem(WRONG_BOOK_KEY, "{not-json");
    expect(loadWrongEntries(storage)).toEqual([]);

    storage.setItem(WRONG_BOOK_KEY, JSON.stringify([{ verbId: "", form: "te" }]));
    expect(loadWrongEntries(storage)).toEqual([]);
  });

  it("按存储标识可重建题目，未知动词返回 null", () => {
    const rebuilt = createQuestionFromEntry({
      verbId: verb.id,
      form: "masu",
      direction: "forward",
      kind: "input",
    });
    expect(rebuilt).not.toBeNull();
    expect(rebuilt!.answer).toEqual(conjugate(verb, "masu"));

    expect(
      createQuestionFromEntry({
        verbId: "not-exist",
        form: "masu",
        direction: "forward",
        kind: "input",
      }),
    ).toBeNull();
  });
});
