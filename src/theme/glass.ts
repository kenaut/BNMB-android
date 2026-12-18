/** 液态玻璃外观（iOS 26 风格）：存储与 html 标记切换，默认关闭 */
const GLASS_STORAGE_KEY = "bnmb-glass";

/** 读取液态玻璃开关；未设置或存储不可用时默认关闭（原外观） */
export function loadGlass(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(GLASS_STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

/** 保存液态玻璃开关；隐私模式等写入失败时静默忽略 */
export function saveGlass(enabled: boolean): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(GLASS_STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // 存储不可用不影响当前会话内的样式切换
  }
}

/** 把开关写入 <html data-glass="on">；关闭时移除标记，恢复原外观 */
export function applyGlass(enabled: boolean): void {
  if (typeof document === "undefined") return;
  if (enabled) {
    document.documentElement.dataset.glass = "on";
  } else {
    delete document.documentElement.dataset.glass;
  }
}
