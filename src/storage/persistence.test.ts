import { describe, expect, it } from "vitest";
import {
  exportFileName,
  loadProgress,
  loadSyncMeta,
  parseImport,
  saveProgress,
  clearProgress,
  serializeProgress,
  STORAGE_KEY,
  type StorageLike,
} from "./persistence";
import {
  createDefaultProgress,
  MAX_AVATAR_LENGTH,
  MAX_REGION_LENGTH,
  PROGRESS_VERSION,
  type PracticeMode,
  type UserProgress,
} from "./progress";

function fakeStorage(initial?: Record<string, string>): StorageLike {
  const map = new Map(Object.entries(initial ?? {}));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

function sampleProgress(): UserProgress {
  const p = createDefaultProgress();
  p.totalQuestions = 10;
  p.correctAnswers = 7;
  p.totalSessions = 1;
  p.streak = { current: 1, longest: 3, lastStudyDate: "2026-10-16" };
  p.forms = { te: { attempts: 4, correct: 3 } };
  p.recentResults = [
    { date: "2026-10-16 22:00", totalQuestions: 10, correctAnswers: 7, accuracy: 0.7, elapsedMs: 60000 },
  ];
  return p;
}

describe("loadProgress 异常降级", () => {
  it("没有存档 → 默认数据", () => {
    expect(loadProgress(fakeStorage())).toEqual(createDefaultProgress());
  });

  it("JSON 损坏 → 默认数据", () => {
    const s = fakeStorage({ [STORAGE_KEY]: "{broken json" });
    expect(loadProgress(s)).toEqual(createDefaultProgress());
  });

  it("字段缺失 → 缺失部分补默认值，已有字段保留", () => {
    const s = fakeStorage({
      [STORAGE_KEY]: JSON.stringify({ version: PROGRESS_VERSION, totalQuestions: 42 }),
    });
    const p = loadProgress(s);
    expect(p.totalQuestions).toBe(42);
    expect(p.profile).toEqual({ nickname: "学习者" });
    expect(p.streak).toEqual({ current: 0, longest: 0, lastStudyDate: null });
    expect(p.recentResults).toEqual([]);
  });

  it("旧存档无 profile 字段 → 自动补默认昵称；已有昵称保留", () => {
    const s = fakeStorage({
      [STORAGE_KEY]: JSON.stringify({ version: PROGRESS_VERSION, profile: { nickname: "タロウ" } }),
    });
    expect(loadProgress(s).profile.nickname).toBe("タロウ");
  });

  it("version 不兼容 → 默认数据", () => {
    const s = fakeStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 999, totalQuestions: 42 }),
    });
    expect(loadProgress(s)).toEqual(createDefaultProgress());
  });

  it("存储不可用（null）→ 默认数据", () => {
    expect(loadProgress(null)).toEqual(createDefaultProgress());
  });
});

describe("saveProgress / clearProgress", () => {
  it("保存后可完整读回", () => {
    const s = fakeStorage();
    expect(saveProgress(sampleProgress(), s)).toBe(true);
    expect(loadProgress(s)).toEqual(sampleProgress());
  });

  it("存储不可用时返回 false，不抛异常", () => {
    expect(saveProgress(sampleProgress(), null)).toBe(false);
    expect(() => clearProgress(null)).not.toThrow();
  });

  it("清除后恢复默认数据", () => {
    const s = fakeStorage();
    saveProgress(sampleProgress(), s);
    clearProgress(s);
    expect(loadProgress(s)).toEqual(createDefaultProgress());
  });
});

describe("设置同步时间戳", () => {
  it("仅统计变化时不刷新设置时间戳", () => {
    const s = fakeStorage();
    saveProgress(sampleProgress(), s);
    expect(loadSyncMeta(s).settingsUpdatedAt).toBe(0);

    const p = { ...sampleProgress(), totalQuestions: 20, totalSessions: 2 };
    saveProgress(p, s);
    expect(loadSyncMeta(s).settingsUpdatedAt).toBe(0);
  });

  it("设置变化时刷新时间戳；touchSync=false 时不刷新", () => {
    const s = fakeStorage();
    saveProgress(sampleProgress(), s);
    saveProgress({ ...sampleProgress(), theme: "dark" }, s);
    const stamped = loadSyncMeta(s).settingsUpdatedAt;
    expect(stamped).toBeGreaterThan(0);

    saveProgress({ ...sampleProgress(), theme: "light" }, s, { touchSync: false });
    expect(loadSyncMeta(s).settingsUpdatedAt).toBe(stamped);
  });
});

describe("practiceMode 持久化", () => {
  it("合法值保存读回一致", () => {
    const s = fakeStorage();
    saveProgress({ ...sampleProgress(), practiceMode: "free" }, s);
    expect(loadProgress(s).practiceMode).toBe("free");
    saveProgress({ ...sampleProgress(), practiceMode: "adventure" }, s);
    expect(loadProgress(s).practiceMode).toBe("adventure");
  });

  it("非法值丢弃为未选择（undefined）", () => {
    const s = fakeStorage();
    saveProgress({ ...sampleProgress(), practiceMode: "broken" as PracticeMode }, s);
    expect(loadProgress(s).practiceMode).toBeUndefined();
  });

  it("旧存档没有该字段时保持未选择状态（触发首开弹窗）", () => {
    const s = fakeStorage({ [STORAGE_KEY]: JSON.stringify(sampleProgress()) });
    expect(loadProgress(s).practiceMode).toBeUndefined();
  });
});

describe("preferences 持久化", () => {
  it("默认全部开启", () => {
    const s = fakeStorage();
    expect(loadProgress(s).preferences).toEqual({
      showFurigana: true,
      showFormLabel: true,
      showVerbType: true,
      showSpecialTag: true,
      showGrammarTranslation: true,
    });
  });

  it("关闭后保存读回一致", () => {
    const s = fakeStorage();
    saveProgress(
      {
        ...sampleProgress(),
        preferences: {
          showFurigana: false,
          showFormLabel: true,
          showVerbType: false,
          showSpecialTag: false,
          showGrammarTranslation: false,
        },
      },
      s,
    );
    expect(loadProgress(s).preferences).toEqual({
      showFurigana: false,
      showFormLabel: true,
      showVerbType: false,
      showSpecialTag: false,
      showGrammarTranslation: false,
    });
  });

  it("缺字段或非布尔值时逐项回退默认（旧存档兼容）", () => {
    const s = fakeStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: PROGRESS_VERSION,
        preferences: { showFurigana: false, showFormLabel: "yes", showVerbType: null },
      }),
    });
    expect(loadProgress(s).preferences).toEqual({
      showFurigana: false,
      showFormLabel: true,
      showVerbType: true,
      showSpecialTag: true,
      showGrammarTranslation: true,
    });
  });
});

describe("theme 持久化", () => {
  it("默认跟随系统", () => {
    expect(loadProgress(fakeStorage()).theme).toBe("system");
  });

  it("合法值保存读回一致", () => {
    const s = fakeStorage();
    saveProgress({ ...sampleProgress(), theme: "dark" }, s);
    expect(loadProgress(s).theme).toBe("dark");
    saveProgress({ ...sampleProgress(), theme: "light" }, s);
    expect(loadProgress(s).theme).toBe("light");
  });

  it("非法值或旧存档缺字段 → 回退跟随系统", () => {
    const s = fakeStorage({
      [STORAGE_KEY]: JSON.stringify({ version: PROGRESS_VERSION, theme: "neon" }),
    });
    expect(loadProgress(s).theme).toBe("system");
  });
});

describe("soundVolume 持久化", () => {
  it("默认音量为 0.6", () => {
    expect(loadProgress(fakeStorage()).soundVolume).toBe(0.6);
  });

  it("合法值保存读回一致（含静音 0）", () => {
    const s = fakeStorage();
    saveProgress({ ...sampleProgress(), soundVolume: 0.35 }, s);
    expect(loadProgress(s).soundVolume).toBe(0.35);
    saveProgress({ ...sampleProgress(), soundVolume: 0 }, s);
    expect(loadProgress(s).soundVolume).toBe(0);
    saveProgress({ ...sampleProgress(), soundVolume: 1 }, s);
    expect(loadProgress(s).soundVolume).toBe(1);
  });

  it("越界、非数字或旧存档缺字段 → 回退默认音量", () => {
    const cases = [1.5, -0.2, "0.5", null, Number.NaN];
    for (const value of cases) {
      const s = fakeStorage({
        [STORAGE_KEY]: JSON.stringify({ version: PROGRESS_VERSION, soundVolume: value }),
      });
      expect(loadProgress(s).soundVolume).toBe(0.6);
    }
  });
});

describe("profile.avatar 持久化", () => {
  it("默认没有头像（使用内置默认头像）", () => {
    expect(loadProgress(fakeStorage()).profile.avatar).toBeUndefined();
  });

  it("预设 ID 与上传图片 data URL 都能保存读回", () => {
    const s = fakeStorage();
    saveProgress({ ...sampleProgress(), profile: { nickname: "小明", avatar: "cat" } }, s);
    expect(loadProgress(s).profile.avatar).toBe("cat");
    const dataUrl = "data:image/jpeg;base64,AAAA";
    saveProgress({ ...sampleProgress(), profile: { nickname: "小明", avatar: dataUrl } }, s);
    expect(loadProgress(s).profile.avatar).toBe(dataUrl);
  });

  it("超长数据或非字符串时丢弃（避免撑爆 localStorage）", () => {
    const s = fakeStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: PROGRESS_VERSION,
        profile: { nickname: "小明", avatar: "x".repeat(MAX_AVATAR_LENGTH + 1) },
      }),
    });
    expect(loadProgress(s).profile.avatar).toBeUndefined();
    const s2 = fakeStorage({
      [STORAGE_KEY]: JSON.stringify({ version: PROGRESS_VERSION, profile: { avatar: 123 } }),
    });
    expect(loadProgress(s2).profile.avatar).toBeUndefined();
  });
});

describe("profile 扩展字段持久化", () => {
  it("性别 / 地区 / JLPT / 联系方式保存读回", () => {
    const s = fakeStorage();
    const profile = {
      nickname: "小明",
      gender: "female" as const,
      country: "CN",
      region: "海南",
      jlpt: "N2" as const,
      contact: { platform: "Discord", id: "xiaoming#1" },
    };
    saveProgress({ ...sampleProgress(), profile }, s);
    expect(loadProgress(s).profile).toEqual(profile);
  });

  it("非法枚举值被丢弃（gender / country / jlpt）", () => {
    const s = fakeStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: PROGRESS_VERSION,
        profile: { nickname: "小明", gender: "alien", country: "cn", jlpt: "N9" },
      }),
    });
    const p = loadProgress(s).profile;
    expect(p.gender).toBeUndefined();
    expect(p.country).toBeUndefined();
    expect(p.jlpt).toBeUndefined();
  });

  it("行政区超长截断，联系方式缺字段时整体丢弃", () => {
    const s = fakeStorage({
      [STORAGE_KEY]: JSON.stringify({
        version: PROGRESS_VERSION,
        profile: {
          nickname: "小明",
          country: "OTHER",
          region: "x".repeat(60),
          contact: { platform: "Discord", id: "   " },
        },
      }),
    });
    const p = loadProgress(s).profile;
    expect(p.region).toHaveLength(MAX_REGION_LENGTH);
    expect(p.contact).toBeUndefined();
  });
});

describe("parseImport", () => {
  it("合法备份导入成功并补全字段", () => {
    const r = parseImport(JSON.stringify({ version: PROGRESS_VERSION, totalSessions: 5 }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.progress.totalSessions).toBe(5);
      expect(r.progress.forms).toEqual({});
    }
  });

  it("非 JSON → 明确错误", () => {
    const r = parseImport("not json");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/JSON/);
  });

  it("version 不兼容 → 明确错误", () => {
    const r = parseImport(JSON.stringify({ version: 2 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/版本不兼容/);
  });
});

describe("错题本备份", () => {
  const wrongBook = {
    entries: [
      {
        id: "taberu|te|forward",
        verbId: "taberu",
        form: "te" as const,
        direction: "forward" as const,
        kind: "input" as const,
        wrongCount: 2,
        lastWrongAt: 1000,
      },
    ],
    deleted: { "taberu|nai|forward": 2000 },
  };

  it("导出包含错题条目与删除墓碑", () => {
    const raw = JSON.parse(serializeProgress(sampleProgress(), wrongBook));
    expect(raw.wrongBook).toHaveLength(1);
    expect(raw.wrongBook[0].verbId).toBe("taberu");
    expect(raw.wrongBookDeleted["taberu|nai|forward"]).toBe(2000);
    // 学习进度字段仍完整保留
    expect(raw.totalQuestions).toBe(10);
  });

  it("导入能取回错题本原始字段", () => {
    const text = serializeProgress(sampleProgress(), wrongBook);
    const result = parseImport(text);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.progress.totalQuestions).toBe(10);
      expect(result.wrongBook?.entries).toHaveLength(1);
      expect(result.wrongBook?.deleted).toEqual({ "taberu|nai|forward": 2000 });
    }
  });

  it("旧备份没有错题字段时不覆盖本机错题", () => {
    const result = parseImport(JSON.stringify({ version: PROGRESS_VERSION }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.wrongBook).toBeUndefined();
  });
});

describe("exportFileName", () => {
  it("格式为 bnmb-backup-YYYY-MM-DD.json", () => {
    expect(exportFileName(new Date(2026, 9, 16))).toBe("bnmb-backup-2026-10-16.json");
  });
});
