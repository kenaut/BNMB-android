/** 应用字体：system = 系统默认无衬线；serif = 内置思源宋体 */
export type AppFont = "system" | "serif";

export const FONT_LABELS: Record<AppFont, string> = {
  system: "系统默认",
  serif: "思源宋体",
};

const FONT_STORAGE_KEY = "bnmb-font";

/** 读取字体偏好；未设置或存储不可用时使用系统默认 */
export function loadFont(): AppFont {
  if (typeof localStorage === "undefined") return "system";
  return localStorage.getItem(FONT_STORAGE_KEY) === "serif" ? "serif" : "system";
}

/** 保存字体偏好；隐私模式等写入失败时静默忽略 */
export function saveFont(font: AppFont): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(FONT_STORAGE_KEY, font);
  } catch {
    // 存储不可用不影响当前会话内的字体切换
  }
}

/** 把字体偏好写入 <html data-font>，由 CSS 切换应用字体族 */
export function applyFont(font: AppFont): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.font = font;
  }
}
