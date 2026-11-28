import { describe, expect, it } from "vitest";
import { ApiError } from "../api/client";
import { classifyAuthFailure, sessionOnFailure } from "./sessionState";

describe("会话失败分类", () => {
  it("HTTP 401 才是会话失效", () => {
    expect(classifyAuthFailure(new ApiError(401, "unauthorized"))).toBe("expired");
  });

  it("Worker 500 / 429 等暂时不可用不算退出登录", () => {
    expect(classifyAuthFailure(new ApiError(500, "internal_error"))).toBe("offline");
    expect(classifyAuthFailure(new ApiError(502, "bad_gateway"))).toBe("offline");
    expect(classifyAuthFailure(new ApiError(429, "rate_limited"))).toBe("offline");
  });

  it("网络错误与请求超时归为离线", () => {
    expect(classifyAuthFailure(new ApiError(0, "network_error"))).toBe("offline");
    expect(classifyAuthFailure(new Error("The operation was aborted"))).toBe("offline");
    expect(classifyAuthFailure(undefined)).toBe("offline");
  });
});

describe("失败后应进入的会话状态", () => {
  it("有身份缓存的 401 进入 expired（保留身份并提示重新登录）", () => {
    expect(sessionOnFailure("expired", true)).toBe("expired");
  });

  it("无身份缓存的 401 视为从未登录", () => {
    expect(sessionOnFailure("expired", false)).toBe("unauthenticated");
  });

  it("网络错误无论是否有缓存都进入 offline", () => {
    expect(sessionOnFailure("offline", true)).toBe("offline");
    expect(sessionOnFailure("offline", false)).toBe("offline");
  });
});
