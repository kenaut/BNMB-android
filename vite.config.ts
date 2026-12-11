import { defineConfig } from "vitest/config";
// @ts-expect-error 构建配置运行在 Node 环境；项目未安装 @types/node，运行时由 Vite 提供
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";

/** 版本号与安卓工程保持单一来源：构建时读取 gradle 的 versionName */
const gradleConfig = readFileSync(
  new URL("./android/app/build.gradle.kts", import.meta.url),
  "utf8",
);
const versionName = /versionName\s*=\s*"([^"]+)"/.exec(gradleConfig)?.[1] ?? "";

export default defineConfig({
  // APK 内通过 WebViewAssetLoader 以相对路径加载，资源使用 ./ 前缀
  base: "./",
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(versionName),
  },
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
