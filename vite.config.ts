import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // APK 内通过 WebViewAssetLoader 以相对路径加载，资源使用 ./ 前缀
  base: "./",
  plugins: [react()],
  build: {
    // 直接输出到 Android 工程的 assets，打包 APK 时随应用一起内置
    outDir: "android/app/src/main/assets/www",
    emptyOutDir: true,
  },
  server: {
    // 本地开发把 /api 转发到 wrangler dev，保持同源以便 Cookie 正常工作
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
  test: {
    environment: "node",
    // 前端单测只扫描 src；worker 的测试由 Node 原生 test runner 单独运行
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
});
