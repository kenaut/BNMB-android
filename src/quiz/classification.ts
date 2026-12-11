/**
 * 形辩（动词类型判断）题目引擎。
 *
 * 与「变形训练」完全独立：题面给出一个动词，要求在四个类型中选出它的活用类型
 * （五段 / 一段 / サ变 / カ变）。题目只依赖动词本身，不使用活用形。
 */
import type { Verb, VerbType } from "../domain/types";
import { verbs } from "../data/verbs";

/** 四个类型选项的固定母集（展示顺序随机打乱） */
export const TYPE_OPTIONS: readonly VerbType[] = ["godan", "ichidan", "suru", "kuru"];

/** 一道类型判断题（四选一） */
export interface ClassifyQuestion {
  verb: Verb;
  /** 正确答案 = 动词本身的类型 */
  answer: VerbType;
  /** 四个选项（含正确答案），顺序已打乱 */
  options: VerbType[];
}

function shuffled<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 用指定动词构造一道类型判断题 */
export function createClassifyQuestion(
  verb: Verb,
  rng: () => number = Math.random,
): ClassifyQuestion {
  return {
    verb,
    answer: verb.type,
    options: shuffled(TYPE_OPTIONS, rng),
  };
}

/**
 * 生成 count 道动词互不重复的类型判断题。
 * 词库不足 count 个时按词库数量返回；池为空时返回空数组。
 */
export function createClassifyQuestions(
  count: number,
  pool: Verb[] = verbs,
  rng: () => number = Math.random,
): ClassifyQuestion[] {
  if (pool.length === 0) return [];
  const size = Math.min(count, pool.length);
  return shuffled(pool, rng)
    .slice(0, size)
    .map((verb) => createClassifyQuestion(verb, rng));
}

/** 判分：选中的类型与动词真实类型一致即为正确 */
export function checkClassify(selected: VerbType, answer: VerbType): boolean {
  return selected === answer;
}
