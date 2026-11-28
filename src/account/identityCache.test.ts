import { describe, expect, it } from "vitest";
import type { StorageLike } from "../storage/persistence";
import {
  IDENTITY_CACHE_KEY,
  clearIdentityCache,
  loadIdentityCache,
  saveIdentityCache,
} from "./identityCache";

function fakeStorage(initial?: Record<string, string>): StorageLike & { dump: () => string } {
  const map = new Map(Object.entries(initial ?? {}));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    dump: () => [...map.values()].join("|"),
  };
}

describe("云端身份缓存", () => {
  it("保存后可以读回必要字段", () => {
    const storage = fakeStorage();
    saveIdentityCache(
      {
        userId: "u_1",
        username: "alice",
        nickname: "爱丽丝",
        avatar: "cat",
        lastVerifiedAt: 1_700_000_000_000,
      },
      storage,
    );
    expect(loadIdentityCache(storage)).toEqual({
      userId: "u_1",
      username: "alice",
      nickname: "爱丽丝",
      avatar: "cat",
      lastVerifiedAt: 1_700_000_000_000,
    });
  });

  it("不保存密码、Session Token、Cookie 或 TTS API Key", () => {
    const storage = fakeStorage();
    saveIdentityCache({ userId: "u_1", username: "alice", lastVerifiedAt: 1 }, storage);
    expect(storage.dump()).not.toMatch(/password|token|cookie|apiKey|tts/i);
  });

  it("读取时忽略存储中伪造的额外字段，无法借此绕过认证", () => {
    const storage = fakeStorage({
      [IDENTITY_CACHE_KEY]: JSON.stringify({
        userId: "u_1",
        username: "alice",
        lastVerifiedAt: 1,
        password: "hunter2",
        token: "secret",
        apiKey: "tts-key",
      }),
    });
    expect(loadIdentityCache(storage)).toEqual({
      userId: "u_1",
      username: "alice",
      lastVerifiedAt: 1,
    });
  });

  it("损坏或缺少必要字段的缓存视为不存在", () => {
    expect(loadIdentityCache(fakeStorage({ [IDENTITY_CACHE_KEY]: "not-json" }))).toBeNull();
    expect(
      loadIdentityCache(fakeStorage({ [IDENTITY_CACHE_KEY]: JSON.stringify({ username: "a" }) })),
    ).toBeNull();
    expect(
      loadIdentityCache(
        fakeStorage({ [IDENTITY_CACHE_KEY]: JSON.stringify({ userId: "u", username: "a" }) }),
      ),
    ).toBeNull();
  });

  it("清除后不再返回身份", () => {
    const storage = fakeStorage();
    saveIdentityCache({ userId: "u_1", username: "alice", lastVerifiedAt: 1 }, storage);
    clearIdentityCache(storage);
    expect(loadIdentityCache(storage)).toBeNull();
  });
});
