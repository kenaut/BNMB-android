/// <reference types="vite/client" />

/** 构建时注入的安卓 versionName（读取 android/app/build.gradle.kts） */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** 敏感词库（逗号或换行分隔），由部署环境配置，不写入源码 */
  readonly VITE_SENSITIVE_WORDS?: string;
}
