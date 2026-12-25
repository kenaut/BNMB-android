/**
 * 语法活用（活用）题库的数据类型与判分规则。
 *
 * 题库内容来自 Worker 的 bnmb-edu 数据库，前端只做缓存、不打包题库。
 */

/** 五类题型 */
export type GrammarQuestionKind =
  | "context_choice"
  | "conjugation_fill"
  | "sentence_rewrite"
  | "error_find"
  | "sentence_combine";

export const GRAMMAR_KIND_LABELS: Record<GrammarQuestionKind, string> = {
  context_choice: "语境活用选择",
  conjugation_fill: "语法接续填空",
  sentence_rewrite: "句子转换",
  error_find: "错误识别",
  sentence_combine: "语法句子组合",
};

const KINDS: readonly GrammarQuestionKind[] = [
  "context_choice",
  "conjugation_fill",
  "sentence_rewrite",
  "error_find",
  "sentence_combine",
];

/** 语法集列表项（不含题目，用于入口页与缓存校验） */
export interface GrammarSetSummary {
  id: string;
  /** 所属书籍 id（如 bnmb-n5） */
  bookId?: string;
  level: string;
  title: string;
  summary: string;
  sortOrder: number;
  /** 是否免费：为后续付费语法集预留，当前全部免费 */
  free: boolean;
  /** 内容版本号，变化时前端重新拉取并覆盖缓存 */
  version: number;
  updatedAt: number;
  questionCount: number;
}

/** 一本语法书（语法集的集合），用户像选书一样选择 */
export interface GrammarBook {
  id: string;
  title: string;
  level: string;
  description: string;
  sortOrder: number;
  /** 是否免费：为后续付费书籍预留，当前全部免费 */
  free: boolean;
  version: number;
  updatedAt: number;
  chapterCount: number;
  questionCount: number;
  chapters: GrammarSetSummary[];
}

/** 单道语法题 */
export interface GrammarQuestion {
  id: string;
  setId: string;
  kind: GrammarQuestionKind;
  /** 题型说明（如「根据句子语境选择正确的动词形式」） */
  prompt: string;
  /** 带空欄的句子 / 待转换原句 */
  sentence: string;
  /** 需要变形的动词（填空、转换类题型） */
  verb: string;
  /** 目标语法 / 形态标签 */
  targetForm: string;
  /** 选项（选择题与错误识别题有值） */
  choices: string[];
  answer: string;
  /** 其他可接受的等价答案（假名写法等） */
  alternatives: string[];
  /** 句子中文意思（不泄露填空答案） */
  translation?: string;
  /** 解析 */
  explanation: string;
  /** TTS 朗读文本 */
  audioText: string;
  /**
   * 振假名文本：汉字后紧跟圆括号假名，如「私(わたし)は先生(せんせい)に作文(さくぶん)を（　）。」
   * 旧缓存可能没有这些字段，缺省时按纯文本显示。
   */
  sentenceRuby?: string;
  /** 选项对应的注音（与 choices 等长，纯假名项可为空字符串） */
  choicesRuby?: string[];
  answerRuby?: string;
  verbRuby?: string;
  sortOrder: number;
}

/** 语法集详情 */
export interface GrammarSetDetail {
  set: GrammarSetSummary;
  questions: GrammarQuestion[];
}

/** 是否为点选作答的题型 */
export function isChoiceQuestion(kind: GrammarQuestionKind): boolean {
  return kind === "context_choice" || kind === "error_find";
}

export function isGrammarKind(value: unknown): value is GrammarQuestionKind {
  return typeof value === "string" && (KINDS as readonly string[]).includes(value);
}

/**
 * 答案归一化：Unicode NFKC、去空白、片假名统一为平假名、忽略句末标点与逗号差异。
 * 让用户随意输入「書きます」「かきます」「ｶｷﾏｽ」「…します」或「…します。」都能判对，
 * 但不会忽略助词等有语法意义的差异。
 */
export function normalizeGrammarAnswer(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u3000\s]+/g, "")
    .replace(/[\u30a1-\u30fa]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[。．.、，,！!？?]/g, "");
}

/** 判断作答是否正确：命中标准答案或任一可接受答案 */
export function checkGrammarAnswer(input: string, question: GrammarQuestion): boolean {
  const value = normalizeGrammarAnswer(input);
  if (value === "") return false;
  return [question.answer, ...question.alternatives].some(
    (candidate) => normalizeGrammarAnswer(candidate) === value,
  );
}
