import { afterEach, describe, expect, it, vi } from "vitest";
import { applyGlass, loadGlass, saveGlass } from "./glass";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("液态玻璃外观", () => {
  it("无本地存储时默认关闭", () => {
    expect(loadGlass()).toBe(false);
  });

  it("保存开启后可读回，关闭后恢复为 false", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    });
    saveGlass(true);
    expect(loadGlass()).toBe(true);
    saveGlass(false);
    expect(loadGlass()).toBe(false);
  });

  it("applyGlass 开启时写入 data-glass=on，关闭时移除标记", () => {
    const dataset: Record<string, string> = {};
    vi.stubGlobal("document", { documentElement: { dataset } });
    applyGlass(true);
    expect(dataset.glass).toBe("on");
    applyGlass(false);
    expect(dataset.glass).toBeUndefined();
  });

  it("无 document 时调用不抛异常", () => {
    expect(() => applyGlass(true)).not.toThrow();
  });
});
