import { describe, expect, it } from "vitest";
import {
  loadUpdateConfig,
  saveUpdateConfig,
  UPDATE_CONFIG_KEY,
  UPDATE_MIRROR_LABELS,
} from "./config";
import type { StorageLike } from "../storage/persistence";

function memoryStorage(initial?: Record<string, string>): StorageLike {
  const data = new Map(Object.entries(initial ?? {}));
  return {
    getItem: (key) => (data.has(key) ? (data.get(key) as string) : null),
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe("更新配置", () => {
  it("默认使用自动镜像、开启更新推送且不忽略任何版本", () => {
    const config = loadUpdateConfig(memoryStorage());
    expect(config).toEqual({ mirror: "auto", ignoreVersion: null, notify: true });
  });

  it("可以保存并读回镜像、通知开关与忽略版本", () => {
    const storage = memoryStorage();
    saveUpdateConfig(
      { mirror: "gitee", ignoreVersion: "0.9.0", notify: false },
      storage,
    );
    expect(loadUpdateConfig(storage)).toEqual({
      mirror: "gitee",
      ignoreVersion: "0.9.0",
      notify: false,
    });
  });

  it("存储内容损坏时回落到默认配置", () => {
    const storage = memoryStorage({ [UPDATE_CONFIG_KEY]: "{not-json" });
    expect(loadUpdateConfig(storage).mirror).toBe("auto");
  });

  it("未知镜像与空忽略版本会被规范化", () => {
    const storage = memoryStorage({
      [UPDATE_CONFIG_KEY]: JSON.stringify({ mirror: "unknown", ignoreVersion: "  ", notify: 1 }),
    });
    expect(loadUpdateConfig(storage)).toEqual({
      mirror: "auto",
      ignoreVersion: null,
      notify: true,
    });
  });

  it("三个镜像选项都有中文标签", () => {
    expect(Object.keys(UPDATE_MIRROR_LABELS).sort()).toEqual(["auto", "gitee", "github"]);
  });
});
