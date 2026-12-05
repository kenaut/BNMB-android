import { useCallback, useEffect, useState } from "react";
import { applyFont, loadFont, saveFont, type AppFont } from "./font";

/** 字体状态：写入本地存储并立即应用到 <html data-font> */
export function useAppFont() {
  const [font, setFont] = useState<AppFont>(() => loadFont());

  useEffect(() => {
    applyFont(font);
  }, [font]);

  const changeFont = useCallback((next: AppFont) => {
    saveFont(next);
    setFont(next);
  }, []);

  return { font, changeFont };
}
