import { describe, expect, it } from "vitest";
import { applyBackup, type BackupPayload } from "./backup";
import { loadClassifyProgress } from "./classifyProgress";
import { loadClassifyWrongEntries } from "./classifyWrongbook";
import { createDefaultProgress } from "./progress";
import { STORAGE_KEY, loadProgress, type StorageLike } from "./persistence";
import { replaceWrongBook, loadWrongBook, type WrongEntry } from "./wrongbook";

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

const wrongEntry: WrongEntry = {
  id: "kaku|masu|forward",
  verbId: "kaku",
  form: "masu",
  direction: "forward",
  kind: "input",
  wrongCount: 2,
  lastWrongAt: 1,
};

function payload(overrides: Partial<BackupPayload> = {}): BackupPayload {
  const progress = createDefaultProgress();
  progress.xp = 120;
  return { ok: true, progress, ...overrides };
}

describe("applyBackup", () => {
  it("写入进度并覆盖错题本与形辩数据", () => {
    const storage = fakeStorage();
    replaceWrongBook([wrongEntry], {}, storage);

    const result = applyBackup(
      payload({
        wrongBook: { entries: [], deleted: {} },
        classify: { progress: {}, wrongBook: [] },
      }),
      storage,
    );

    expect(result).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(loadProgress(storage).xp).toBe(120);
    expect(loadWrongBook(storage).entries).toHaveLength(0);
    expect(loadClassifyProgress(storage).totalSessions).toBe(0);
    expect(loadClassifyWrongEntries(storage)).toEqual([]);
  });

  it("备份中没有错题本与形辩字段时保留本机现有内容", () => {
    const storage = fakeStorage();
    replaceWrongBook([wrongEntry], {}, storage);

    applyBackup(payload(), storage);

    expect(loadWrongBook(storage).entries).toHaveLength(1);
    expect(loadProgress(storage).xp).toBe(120);
  });

  it("无法写入本地存储时返回 false", () => {
    const storage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {},
    };
    expect(applyBackup(payload(), storage)).toBe(false);
  });
});
