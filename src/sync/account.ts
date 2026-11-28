/**
 * 账号切换决策（纯函数）：
 * - 本机从未绑定账号（匿名数据）→ 可直接并入当前账号；
 * - 本机数据归属当前账号 → 正常同步；
 * - 本机数据属于其他账号 → 必须由用户明确确认，默认禁止自动上传。
 */
export type AccountAction = "adopt-local" | "sync" | "needs-confirm";

export function decideAccountAction(
  ownerUserId: string | null,
  currentUserId: string,
): AccountAction {
  if (!ownerUserId) return "adopt-local";
  return ownerUserId === currentUserId ? "sync" : "needs-confirm";
}
