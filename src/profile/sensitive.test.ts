import { describe, expect, it } from "vitest";
import { containsSensitiveWord, normalizeForFilter, parseSensitiveWords } from "./sensitive";

// 测试用占位词，真实词库由环境变量提供，不写入源码
const WORDS = ["badword", "测试词"];

describe("敏感词过滤", () => {
  it("普通用户名 / 昵称不拦截", () => {
    expect(containsSensitiveWord("sakura_2026", WORDS)).toBe(false);
    expect(containsSensitiveWord("日本語学習者", WORDS)).toBe(false);
    expect(containsSensitiveWord("", WORDS)).toBe(false);
  });

  it("命中词库时识别", () => {
    expect(containsSensitiveWord("badword", WORDS)).toBe(true);
    expect(containsSensitiveWord("x_badword_y", WORDS)).toBe(true);
    expect(containsSensitiveWord("测试词玩家", WORDS)).toBe(true);
  });

  it("大小写、全角与分隔符变体不能绕过", () => {
    expect(containsSensitiveWord("B A D - W O R D", WORDS)).toBe(true);
    expect(containsSensitiveWord("测 试 词", WORDS)).toBe(true);
    expect(containsSensitiveWord("b-a_d.w o r d", WORDS)).toBe(true);
    expect(containsSensitiveWord("ＢＡＤＷＯＲＤ", WORDS)).toBe(true);
  });

  it("归一化会去掉空白与常见分隔符并转小写", () => {
    expect(normalizeForFilter("S A K-U.R_A")).toBe("sakura");
    expect(normalizeForFilter("　日本語　")).toBe("日本語");
  });

  it("未配置词库时不拦截", () => {
    expect(containsSensitiveWord("badword", [])).toBe(false);
  });

  it("词库解析支持逗号 / 换行分隔并去重", () => {
    expect(parseSensitiveWords("a, b\nc，a")).toEqual(["a", "b", "c"]);
    expect(parseSensitiveWords(undefined)).toEqual([]);
  });
});
