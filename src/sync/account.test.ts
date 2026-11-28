import { describe, expect, it } from "vitest";
import { decideAccountAction } from "./account";

describe("账号切换决策", () => {
  it("匿名数据（未绑定账号）可直接并入当前账号", () => {
    expect(decideAccountAction(null, "user-b")).toBe("adopt-local");
  });

  it("本机数据属于当前账号时正常同步", () => {
    expect(decideAccountAction("user-a", "user-a")).toBe("sync");
  });

  it("本机数据属于其他账号时默认暂停，需用户确认", () => {
    expect(decideAccountAction("user-a", "user-b")).toBe("needs-confirm");
  });

  it("空字符串归属按匿名处理", () => {
    expect(decideAccountAction("", "user-b")).toBe("adopt-local");
  });
});
