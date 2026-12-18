import { useCallback, useEffect, useState } from "react";
import { applyGlass, loadGlass, saveGlass } from "./glass";

/** 液态玻璃外观状态：写入本地存储并立即应用到 <html data-glass> */
export function useGlass() {
  const [glass, setGlass] = useState<boolean>(() => loadGlass());

  useEffect(() => {
    applyGlass(glass);
  }, [glass]);

  const changeGlass = useCallback((next: boolean) => {
    saveGlass(next);
    setGlass(next);
  }, []);

  return { glass, changeGlass };
}
