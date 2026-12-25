/** 云同步数据结构（与 worker/src/sync/types.ts 保持一致） */
import type { ClassifyRecentResult } from "../storage/classifyProgress";
import type { ClassifyWrongEntry } from "../storage/classifyWrongbook";
import type { GrammarCurrentBook } from "../storage/grammarCurrentBook";
import type { GrammarRecentResult } from "../storage/grammarProgress";
import type { GrammarWrongEntry } from "../storage/grammarWrongbook";
import type { Profile } from "../storage/progress";

export interface Counter {
  attempts: number;
  correct: number;
}

export interface SettingsData {
  profile: Profile;
  preferences: {
    showFurigana: boolean;
    showFormLabel: boolean;
    showVerbType: boolean;
    showSpecialTag: boolean;
    showGrammarTranslation: boolean;
  };
  practiceMode?: "adventure" | "free";
  theme: "system" | "light" | "dark";
  soundVolume: number;
  /** 语法活用的当前教材（随设置后写优先同步） */
  grammarCurrentBook?: GrammarCurrentBook;
}

export interface StreakData {
  current: number;
  longest: number;
  lastStudyDate: string | null;
}

export interface StatsData {
  totalQuestions: number;
  correctAnswers: number;
  totalSessions: number;
  totalElapsedMs: number;
  /** 累计 XP */
  xp: number;
  streak: StreakData;
  updatedAt: number;
}

/** 最近成绩的单题明细（用于跨设备回看） */
export interface RecentResultQuestion {
  verbId: string;
  form: string;
  direction: "forward" | "reverse";
  correct: boolean;
  userAnswer?: string;
}

export interface RecentResult {
  /** 稳定 ID：date|elapsedMs|total|correct，用于跨设备去重 */
  id: string;
  date: string;
  totalQuestions: number;
  correctAnswers: number;
  accuracy: number;
  elapsedMs: number;
  /** 逐题明细；旧版本记录没有此字段 */
  details?: RecentResultQuestion[];
}

/** 错题本条目（与本地 WrongEntry 字段一致，id 为去重键） */
export interface WrongBookEntry {
  id: string;
  verbId: string;
  /** 出题形态（反向题是题面给出的活用形） */
  form: string;
  direction: "forward" | "reverse";
  kind: "input" | "choice";
  wrongCount: number;
  lastWrongAt: number;
}

export interface ModeTotals {
  totalQuestions: number;
  correctAnswers: number;
  totalSessions: number;
  totalElapsedMs: number;
}

export type ClassifyRecentResultWithId = ClassifyRecentResult & { id: string };
export type GrammarRecentResultWithId = GrammarRecentResult & { id: string };

export interface ClassifySyncProgress extends ModeTotals {
  recentResults: ClassifyRecentResultWithId[];
}

export interface GrammarSyncProgress extends ModeTotals {
  recentResults: GrammarRecentResultWithId[];
}

export interface SyncSnapshot {
  version: 1;
  settings: { data: SettingsData; updatedAt: number };
  stats: StatsData;
  forms: Record<string, Counter>;
  verbs: Record<string, Counter>;
  checkins: string[];
  recentResults: RecentResult[];
  /** 错题本有效条目 */
  wrongBook: WrongBookEntry[];
  /** 删除墓碑：错题 key → 删除时间，用于跨设备同步删除 */
  wrongBookDeleted: Record<string, number>;
  /**
   * 本设备按本地日期累计的 XP（YYYY-MM-DD → XP），用于日 / 周 / 月榜。
   * 服务端按 (设备, 日期) 取较大值合并；旧版本客户端不传此字段。
   */
  xpDaily?: Record<string, number>;
  /** 形辩分类训练统计与记录 */
  classifyProgress?: ClassifySyncProgress;
  classifyWrongBook?: ClassifyWrongEntry[];
  classifyWrongBookDeleted?: Record<string, number>;
  /** 语法活用统计与记录 */
  grammarProgress?: GrammarSyncProgress;
  grammarWrongBook?: GrammarWrongEntry[];
  grammarWrongBookDeleted?: Record<string, number>;
}

export const MAX_RECENT_RESULTS = 50;
export const MAX_WRONG_BOOK = 500;
export const MAX_WRONG_BOOK_DELETED = 1000;
export const MAX_CLASSIFY_RECENT_RESULTS = 50;
export const MAX_GRAMMAR_RECENT_RESULTS = 12;
export const MAX_CLASSIFY_WRONG_BOOK = 500;
export const MAX_GRAMMAR_WRONG_BOOK = 200;
