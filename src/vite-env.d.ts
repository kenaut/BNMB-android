/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 敏感词库（逗号或换行分隔），由部署环境配置，不写入源码 */
  readonly VITE_SENSITIVE_WORDS?: string;
}
