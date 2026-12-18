/**
 * 教学文案数据（学习页与练习中的「提示 / 看答案」共用，避免两处文案分叉）。
 *
 * - FORM_DOCS：各活用形的作用与四类动词的变化规则
 * - CLASS_DOCS：动词三分类介绍
 * - TYPE_JUDGE_STEPS：动词类型判别流程（形辩提示用）
 * - demoVerbFor：取一个不同于当前题目的同类型演示动词，用于生成示例
 */
import { verbs } from "../data/verbs";
import type { FormId, Verb, VerbType } from "./types";

/** 四类动词的固定展示顺序（五段 → 一段 → サ变 → カ变） */
export const TYPE_ORDER: VerbType[] = ["godan", "ichidan", "suru", "kuru"];

export interface FormRuleDoc {
  rule: string;
  note?: string;
}

export interface FormDoc {
  form: FormId;
  usage: string;
  rules: Record<VerbType, FormRuleDoc>;
}

/** 各活用形的教程文案（示例通过 conjugate 实时计算，保证正确） */
export const FORM_DOCS: FormDoc[] = [
  {
    form: "dictionary",
    usage: "动词的原形，词典与教材中的标准形式；简体口语、从句中也直接使用。",
    rules: {
      godan: { rule: "动词本身，无需变化" },
      ichidan: { rule: "动词本身，无需变化" },
      suru: { rule: "动词本身，无需变化" },
      kuru: { rule: "动词本身，无需变化" },
    },
  },
  {
    form: "masu",
    usage: "礼貌体（敬体）。对长辈、不熟的人、正式场合使用，是初学者最先掌握的形态。",
    rules: {
      godan: { rule: "词尾变成 い段假名 + ます" },
      ichidan: { rule: "去掉词尾 る + ます" },
      suru: { rule: "する → します" },
      kuru: { rule: "来る → 来ます", note: "读音是 きます" },
    },
  },
  {
    form: "nai",
    usage: "否定形，相当于「不～」。",
    rules: {
      godan: { rule: "词尾变成 あ段假名 + ない", note: "わ行动词（買う）词尾是「わ」：買わない" },
      ichidan: { rule: "去掉词尾 る + ない" },
      suru: { rule: "する → しない" },
      kuru: { rule: "来る → 来ない", note: "读音是 こない" },
    },
  },
  {
    form: "te",
    usage: "接续形。请求（～てください）、正在进行（～ている）、动作先后（～てから）都靠它连接。",
    rules: {
      godan: {
        rule: "词尾发生音便 + て",
        note: "く/ぐ→いて/いで、う/つ/る→って、む/ぶ/ぬ→んで、す→して",
      },
      ichidan: { rule: "る → て" },
      suru: { rule: "する → して" },
      kuru: { rule: "来る → 来て", note: "读音是 きて" },
    },
  },
  {
    form: "ta",
    usage: "过去/完成形，表示已发生的动作。变化规则与て形完全相同（て→た、で→だ）。",
    rules: {
      godan: { rule: "音便 + た", note: "音便规则同て形" },
      ichidan: { rule: "る → た" },
      suru: { rule: "する → した" },
      kuru: { rule: "来る → 来た", note: "读音是 きた" },
    },
  },
  {
    form: "potential",
    usage: "可能形，表示能力「会～、能～」。",
    rules: {
      godan: { rule: "词尾变成 え段假名 + る" },
      ichidan: { rule: "る → られる", note: "与受身形同形，靠语境区分" },
      suru: { rule: "する → できる", note: "サ变可能形只能用「できる」" },
      kuru: { rule: "来る → 来られる", note: "读音是 こられる" },
    },
  },
  {
    form: "volitional",
    usage: "意向形，表意志「～吧！」，或与 と思う／とする 搭配表示「打算～」。",
    rules: {
      godan: { rule: "词尾变成 お段假名 + う" },
      ichidan: { rule: "る → よう" },
      suru: { rule: "する → しよう" },
      kuru: { rule: "来る → 来よう", note: "读音是 こよう" },
    },
  },
  {
    form: "imperative",
    usage: "命令形，语气强硬的命令，多见于口号、体育指导、紧急警告。",
    rules: {
      godan: { rule: "词尾变成 え段假名" },
      ichidan: { rule: "る → ろ" },
      suru: { rule: "する → しろ" },
      kuru: { rule: "来る → 来い", note: "读音是 こい" },
    },
  },
  {
    form: "conditional",
    usage: "条件形（ば形），「如果～的话（就）～」。",
    rules: {
      godan: { rule: "词尾变成 え段假名 + ば" },
      ichidan: { rule: "る → れば" },
      suru: { rule: "する → すれば" },
      kuru: { rule: "来る → 来れば", note: "读音是 くれば" },
    },
  },
  {
    form: "passive",
    usage: "受身形，表被动「被～、受到～」。",
    rules: {
      godan: { rule: "词尾变成 あ段假名 + れる", note: "わ行动词：買われる" },
      ichidan: { rule: "る → られる" },
      suru: { rule: "する → される" },
      kuru: { rule: "来る → 来られる", note: "读音是 こられる" },
    },
  },
  {
    form: "causative",
    usage: "使役形，表示「让／使（别人）做～」。",
    rules: {
      godan: { rule: "词尾变成 あ段假名 + せる" },
      ichidan: { rule: "る → させる" },
      suru: { rule: "する → させる" },
      kuru: { rule: "来る → 来させる", note: "读音是 こさせる" },
    },
  },
  {
    form: "causative_passive",
    usage: "使役受身形，「被迫做～」「不得不～」，在使役形上再叠加被动。",
    rules: {
      godan: { rule: "词尾变成 あ段假名 + せられる" },
      ichidan: { rule: "る → させられる" },
      suru: { rule: "する → させられる" },
      kuru: { rule: "来る → 来させられる", note: "读音是 こさせられる" },
    },
  },
];

/** 三分类介绍（例词全部取自词库） */
export const CLASS_DOCS: {
  type: VerbType;
  title: string;
  desc: string;
  examples: { kanji: string; kana: string }[];
  warn?: string;
}[] = [
  {
    type: "godan",
    title: "一类动词（五段动词）",
    desc: "辞书形词尾在 う 段。活用时词尾在 あ・い・う・え・お 五段之间变化，因此得名「五段」。て形／た形有音便，变化最复杂。",
    examples: [
      { kanji: "書く", kana: "かく" },
      { kanji: "飲む", kana: "のむ" },
      { kanji: "話す", kana: "はなす" },
      { kanji: "買う", kana: "かう" },
    ],
    warn: "帰る・走る・切る・知る・要る 等长得像二类，实际是一类（五段），需要逐个记忆。",
  },
  {
    type: "ichidan",
    title: "二类动词（一段动词）",
    desc: "词尾「る」前是 い段或 え段假名。活用时只去掉 る、词干始终不变，因此得名「一段」。变形最简单。",
    examples: [
      { kanji: "食べる", kana: "たべる" },
      { kanji: "見る", kana: "みる" },
      { kanji: "起きる", kana: "おきる" },
    ],
  },
  {
    type: "suru",
    title: "三类动词（サ变动词）",
    desc: "「する」及「名词 + する」型复合动词。可能形特殊：只能用「できる」。",
    examples: [
      { kanji: "する", kana: "する" },
      { kanji: "勉強する", kana: "べんきょうする" },
    ],
  },
  {
    type: "kuru",
    title: "三类动词（カ变动词）",
    desc: "「来る」是日语中唯一的カ变动词。汉字读音随形态变化（来ます＝きます、来ない＝こない），必须单独记忆。",
    examples: [{ kanji: "来る", kana: "くる" }],
  },
];

/** 动词类型判别流程（学习页与形辩提示共用） */
export const TYPE_JUDGE_STEPS: readonly string[] = [
  "以「する」结尾 → サ变（三类）。",
  "是「来る」→ カ变（三类）。",
  "词尾不是「る」→ 一定是 五段（一类）。",
  "词尾是「る」，且 る 前是 あ／う／お 段假名 → 一定是 五段（一类）。",
  "词尾是「る」，且 る 前是 い／え 段假名 → 大概率是 一段（二类），但 帰る・走る・切る 等是五段例外，需逐个记忆。",
];

/** 取某个形态在某类动词下的变化规则 */
export function formRule(form: FormId, type: VerbType): FormRuleDoc {
  const doc = FORM_DOCS.find((d) => d.form === form);
  return doc?.rules[type] ?? { rule: "" };
}

/**
 * 同类型的演示动词（排除当前题目的动词，避免提示直接暴露答案）。
 * 该类型没有其他动词时返回 null。
 */
export function demoVerbFor(type: VerbType, excludeId: string): Verb | null {
  return verbs.find((v) => v.type === type && v.id !== excludeId) ?? null;
}
