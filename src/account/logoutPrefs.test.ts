import { describe, expect, it } from "vitest";
import { loadKeepDataOnLogout, saveKeepDataOnLogout } from "./logoutPrefs";
import type { StorageLike } from "../storage/persistence";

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

describe("logoutPrefs", () => {
  it("默认不保留本机数据", () => {
    expect(loadKeepDataOnLogout(fakeStorage())).toBe(false);
    expect(loadKeepDataOnLogout(null)).toBe(false);
  });

  it("勾选后记住选择，取消后恢复默认", () => {
    const storage = fakeStorage();
    saveKeepDataOnLogout(true, storage);
    expect(loadKeepDataOnLogout(storage)).toBe(true);
    saveKeepDataOnLogout(false, storage);
    expect(loadKeepDataOnLogout(storage)).toBe(false);
  });
});
