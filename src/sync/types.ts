/** 云同步数据结构（与 worker/src/sync/types.ts 保持一致） */

export interface Counter {
  attempts: number;
  correct: number;
}

export interface SettingsData {
  profile: { nickname: string; avatar?: string };
  preferences: {
    showFurigana: boolean;
    showFormLabel: boolean;
    showVerbType: boolean;
    showSpecialTag: boolean;
  };
  practiceMode?: "adventure" | "free";
  theme: "system" | "light" | "dark";
  soundVolume: number;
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
  streak: StreakData;
  updatedAt: number;
}

export interface RecentResult {
  /** 稳定 ID：date|elapsedMs|total|correct，用于跨设备去重 */
  id: string;
  date: string;
  totalQuestions: number;
  correctAnswers: number;
  accuracy: number;
  elapsedMs: number;
}

export interface SyncSnapshot {
  version: 1;
  settings: { data: SettingsData; updatedAt: number };
  stats: StatsData;
  forms: Record<string, Counter>;
  verbs: Record<string, Counter>;
  checkins: string[];
  recentResults: RecentResult[];
}

export const MAX_RECENT_RESULTS = 50;
