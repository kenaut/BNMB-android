import { afterEach, describe, expect, it, vi } from "vitest";
import { applyFont, FONT_LABELS, loadFont, saveFont } from "./font";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("字体偏好", () => {
  it("无本地存储时默认使用系统字体", () => {
    expect(loadFont()).toBe("system");
  });

  it("保存思源宋体后可读回", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    });
    saveFont("serif");
    expect(loadFont()).toBe("serif");
  });

  it("applyFont 写入 html 的 data-font，无 document 时不抛异常", () => {
    const dataset: Record<string, string> = {};
    vi.stubGlobal("document", { documentElement: { dataset } });
    applyFont("serif");
    expect(dataset.font).toBe("serif");
    vi.unstubAllGlobals();
    expect(() => applyFont("system")).not.toThrow();
  });

  it("字体标签包含思源宋体", () => {
    expect(FONT_LABELS.serif).toBe("思源宋体");
  });
});
