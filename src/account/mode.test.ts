import { describe, expect, it } from "vitest";
import type { StorageLike } from "../storage/persistence";
import {
  ACCOUNT_MODE_KEY,
  accountDisplayName,
  clearAccountMode,
  loadAccountMode,
  resolveAccountType,
  resolveEntry,
  saveAccountMode,
  shouldCloudSync,
} from "./mode";

function fakeStorage(initial?: Record<string, string>): StorageLike {
  const map = new Map(Object.entries(initial ?? {}));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

describe("账户模式持久化", () => {
  it("未选择时返回 null", () => {
    expect(loadAccountMode(fakeStorage())).toBeNull();
  });

  it("保存后可以读回", () => {
    const s = fakeStorage();
    saveAccountMode("local", s);
    expect(loadAccountMode(s)).toBe("local");
    saveAccountMode("cloud", s);
    expect(loadAccountMode(s)).toBe("cloud");
  });

  it("非法值视为未选择", () => {
    expect(loadAccountMode(fakeStorage({ [ACCOUNT_MODE_KEY]: "weird" }))).toBeNull();
  });

  it("清除后回到未选择", () => {
    const s = fakeStorage({ [ACCOUNT_MODE_KEY]: "local" });
    clearAccountMode(s);
    expect(loadAccountMode(s)).toBeNull();
  });
});

describe("首次进入门禁 resolveEntry", () => {
  it("登录状态未就绪时显示 loading", () => {
    expect(resolveEntry({ authReady: false, hasUser: false, mode: null })).toBe("loading");
  });

  it("未选择模式且未登录时显示账户选择页", () => {
    expect(resolveEntry({ authReady: true, hasUser: false, mode: null })).toBe("chooser");
  });

  it("已选择本地模式时直接进入主页", () => {
    expect(resolveEntry({ authReady: true, hasUser: false, mode: "local" })).toBe("main");
  });

  it("存在有效云端会话时直接进入主页", () => {
    expect(resolveEntry({ authReady: true, hasUser: true, mode: null })).toBe("main");
    expect(resolveEntry({ authReady: true, hasUser: true, mode: "cloud" })).toBe("main");
  });

  it("已选择云端模式但会话失效时回到选择页", () => {
    expect(resolveEntry({ authReady: true, hasUser: false, mode: "cloud" })).toBe("chooser");
  });
});

describe("统一账户类型 resolveAccountType", () => {
  it("本地模式优先，即使存在登录会话", () => {
    expect(resolveAccountType({ hasUser: true, mode: "local" })).toBe("local");
  });

  it("有会话且非本地模式即云端", () => {
    expect(resolveAccountType({ hasUser: true, mode: null })).toBe("cloud");
  });

  it("无会话且未选择模式为未决定", () => {
    expect(resolveAccountType({ hasUser: false, mode: null })).toBe("undecided");
  });

  it("只有云端类型才触发自动同步", () => {
    expect(shouldCloudSync("cloud")).toBe(true);
    expect(shouldCloudSync("local")).toBe(false);
    expect(shouldCloudSync("undecided")).toBe(false);
  });
});

describe("云端离线与会话失效", () => {
  it("已登录云端用户完全离线时仍进入主页", () => {
    expect(
      resolveEntry({
        authReady: true,
        hasUser: false,
        mode: "cloud",
        session: "offline",
        hasCachedIdentity: true,
      }),
    ).toBe("main");
  });

  it("离线时账户类型为 cloud-offline，不与本地账户混同", () => {
    expect(
      resolveAccountType({
        hasUser: false,
        mode: "cloud",
        session: "offline",
        hasCachedIdentity: true,
      }),
    ).toBe("cloud-offline");
  });

  it("HTTP 401 且存在身份缓存时为 cloud-expired，仍进入主页", () => {
    expect(
      resolveAccountType({
        hasUser: false,
        mode: "cloud",
        session: "expired",
        hasCachedIdentity: true,
      }),
    ).toBe("cloud-expired");
    expect(
      resolveEntry({
        authReady: true,
        hasUser: false,
        mode: "cloud",
        session: "expired",
        hasCachedIdentity: true,
      }),
    ).toBe("main");
  });

  it("没有身份缓存的网络错误不会跳过账户选择页", () => {
    expect(
      resolveEntry({
        authReady: true,
        hasUser: false,
        mode: null,
        session: "offline",
        hasCachedIdentity: false,
      }),
    ).toBe("chooser");
    expect(
      resolveAccountType({
        hasUser: false,
        mode: null,
        session: "offline",
        hasCachedIdentity: false,
      }),
    ).toBe("undecided");
  });

  it("没有身份缓存的 401 视为从未登录", () => {
    expect(
      resolveEntry({
        authReady: true,
        hasUser: false,
        mode: null,
        session: "unauthenticated",
        hasCachedIdentity: false,
      }),
    ).toBe("chooser");
  });

  it("云端离线与会话失效都不触发自动同步", () => {
    expect(shouldCloudSync("cloud-offline")).toBe(false);
    expect(shouldCloudSync("cloud-expired")).toBe(false);
  });

  it("云端离线 / 失效仍显示云端账户名称", () => {
    expect(accountDisplayName("cloud-offline")).toBe("BNMB Cloudflare User");
    expect(accountDisplayName("cloud-expired")).toBe("BNMB Cloudflare User");
  });

  it("主动选择本地模式优先于离线 / 失效", () => {
    expect(
      resolveAccountType({
        hasUser: false,
        mode: "local",
        session: "offline",
        hasCachedIdentity: true,
      }),
    ).toBe("local");
    expect(
      resolveEntry({
        authReady: true,
        hasUser: false,
        mode: "local",
        session: "expired",
        hasCachedIdentity: true,
      }),
    ).toBe("main");
  });
});

describe("账户显示名称", () => {
  it("本地 / 云端 / 未选择分别有明确名称", () => {
    expect(accountDisplayName("local")).toBe("本地用户");
    expect(accountDisplayName("cloud")).toBe("BNMB Cloudflare User");
    expect(accountDisplayName("undecided")).toBe("未选择账户");
  });
});
