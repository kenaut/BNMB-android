/**
 * 用户名 / 昵称敏感词过滤（前端即时提示用）。
 *
 * 词库不写入源码，由构建环境变量 VITE_SENSITIVE_WORDS 提供（逗号或换行分隔），
 * 未配置时前端不做本地拦截，仍由服务端权威过滤。
 */

/** 解析词库：逗号 / 分号 / 换行分隔，去重去空 */
export function parseSensitiveWords(raw?: string): string[] {
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(/[\n,，;；]+/)
        .map((word) => word.trim())
        .filter(Boolean),
    ),
  ];
}

export const SENSITIVE_WORDS: readonly string[] = parseSensitiveWords(
  import.meta.env.VITE_SENSITIVE_WORDS as string | undefined,
);

/**
 * 归一化：全角转半角、转小写、去掉空白与常见分隔符，
 * 避免用「傻 逼」「F-U-C-K」之类的变体绕过过滤。
 */
export function normalizeForFilter(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u3000._\-·・*]+/g, "");
}

/** 是否包含敏感词（子串匹配，已做归一化）；未配置词库时始终返回 false */
export function containsSensitiveWord(
  text: string,
  words: readonly string[] = SENSITIVE_WORDS,
): boolean {
  if (!text || words.length === 0) return false;
  const normalized = normalizeForFilter(text);
  return words.some((word) => {
    const target = normalizeForFilter(word);
    return target !== "" && normalized.includes(target);
  });
}
