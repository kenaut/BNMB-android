import { useEffect, useState } from "react";
import { useAccount } from "../account/AccountProvider";
import {
  COUNTRY_OPTIONS,
  JLPT_OPTIONS,
  GENDER_OPTIONS,
  contactLabel,
  findCountry,
  formatRegion,
  genderLabel,
  jlptLabel,
} from "../profile/options";
import { useEconomy } from "../economy/EconomyProvider";
import { containsSensitiveWord } from "../profile/sensitive";
import {
  SETTINGS_APPLIED_EVENT,
  PROGRESS_CHANGED_EVENT,
  loadProgress,
  saveProgress,
} from "../storage/persistence";
import type {
  Gender,
  JlptLevel,
  Profile,
  UserProgress,
} from "../storage/progress";
import { Avatar } from "./Avatar";

interface Draft {
  nickname: string;
  gender: Gender | "";
  country: string;
  region: string;
  jlpt: JlptLevel | "";
  platform: string;
  contactId: string;
}

function toDraft(profile: Profile): Draft {
  return {
    nickname: profile.nickname,
    gender: profile.gender ?? "",
    country: profile.country ?? "",
    region: profile.region ?? "",
    jlpt: profile.jlpt ?? "",
    platform: profile.contact?.platform ?? "",
    contactId: profile.contact?.id ?? "",
  };
}

function accountTypeLabel(type: ReturnType<typeof useAccount>["type"]): string {
  if (type === "local") return "本地用户";
  if (type === "cloud") return "云端账号";
  if (type === "cloud-offline") return "云端离线";
  if (type === "cloud-expired") return "登录已失效";
  return "未选择账户";
}

/** 个人主页：展示用户名与个人资料，为好友 / 排行榜打基础 */
export default function ProfilePage() {
  const { type, user, identity } = useAccount();
  const { balance, makeupCards, canTransact } = useEconomy();
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(loadProgress().profile));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setProgress(loadProgress());
    window.addEventListener(PROGRESS_CHANGED_EVENT, refresh);
    window.addEventListener(SETTINGS_APPLIED_EVENT, refresh);
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, refresh);
      window.removeEventListener(SETTINGS_APPLIED_EVENT, refresh);
    };
  }, []);

  const username = user?.username ?? identity?.username ?? null;
  const isLocal = type === "local";
  const accuracy = progress.totalQuestions
    ? Math.round((progress.correctAnswers / progress.totalQuestions) * 100)
    : 0;
  const country = findCountry(draft.country);

  const startEdit = () => {
    setDraft(toDraft(progress.profile));
    setError(null);
    setEditing(true);
  };

  const save = () => {
    const nickname = draft.nickname.trim().slice(0, 24) || "学习者";
    if (containsSensitiveWord(nickname)) {
      setError("昵称包含不适宜的内容，请修改后再保存。");
      return;
    }
    const platform = draft.platform.trim();
    const contactId = draft.contactId.trim();
    if ((platform === "") !== (contactId === "")) {
      setError("联系方式请同时填写平台名称和 ID，或两者都留空。");
      return;
    }

    const nextProfile: Profile = { nickname };
    if (progress.profile.avatar) nextProfile.avatar = progress.profile.avatar;
    if (draft.gender) nextProfile.gender = draft.gender;
    if (draft.country) {
      nextProfile.country = draft.country;
      const region = draft.region.trim().slice(0, 40);
      if (region) nextProfile.region = region;
    }
    if (draft.jlpt) nextProfile.jlpt = draft.jlpt;
    if (platform && contactId) {
      nextProfile.contact = { platform: platform.slice(0, 30), id: contactId.slice(0, 64) };
    }

    const next = { ...progress, profile: nextProfile };
    if (saveProgress(next)) {
      setProgress(next);
      setEditing(false);
      setError(null);
    } else {
      setError("保存失败，当前浏览器无法写入本地存储。");
    }
  };

  const infoRow = (label: string, value: string) => (
    <div style={rowStyle}>
      <span style={{ color: "var(--text-secondary)" }}>{label}</span>
      <span style={{ textAlign: "right", wordBreak: "break-word" }}>{value}</span>
    </div>
  );

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <Avatar avatar={progress.profile.avatar} size={64} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{progress.profile.nickname}</div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 2 }}>
              {isLocal ? "本地用户" : username ? `@${username}` : "用户名未获取"}
            </div>
          </div>
          <span style={badgeStyle}>{accountTypeLabel(type)}</span>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))",
            gap: 10,
            marginTop: 16,
          }}
        >
          <Stat label="XP" value={`${progress.xp}`} hint="每局按成绩获得" />
          <Stat
            label="にま币"
            value={canTransact ? `${balance}` : "—"}
            hint="云端权威余额"
          />
          <Stat
            label="补签卡"
            value={canTransact ? `${makeupCards} 张` : "—"}
            hint="商城兑换"
          />
          <Stat label="累计答题" value={`${progress.totalQuestions}`} />
          <Stat label="正确率" value={`${accuracy}%`} />
          <Stat label="完成局数" value={`${progress.totalSessions}`} />
          <Stat
            label="连续天数"
            value={`${progress.streak.current} 天`}
            hint={`最长 ${progress.streak.longest} 天`}
          />
        </div>
      </section>

      <section style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>个人资料</h2>
          {!editing && (
            <button type="button" onClick={startEdit} style={secondaryButtonStyle}>
              编辑资料
            </button>
          )}
        </div>

        {editing ? (
          <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
            <label style={labelStyle}>
              昵称
              <input
                value={draft.nickname}
                maxLength={24}
                onChange={(e) => {
                  setDraft({ ...draft, nickname: e.target.value });
                  setError(null);
                }}
                style={inputStyle}
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label style={labelStyle}>
                性别
                <select
                  value={draft.gender}
                  onChange={(e) => setDraft({ ...draft, gender: e.target.value as Gender | "" })}
                  style={inputStyle}
                >
                  <option value="">未设置</option>
                  {GENDER_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={labelStyle}>
                JLPT
                <select
                  value={draft.jlpt}
                  onChange={(e) => setDraft({ ...draft, jlpt: e.target.value as JlptLevel | "" })}
                  style={inputStyle}
                >
                  <option value="">未设置</option>
                  {JLPT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label style={labelStyle}>
                国家 / 地区
                <select
                  value={draft.country}
                  onChange={(e) => setDraft({ ...draft, country: e.target.value, region: "" })}
                  style={inputStyle}
                >
                  <option value="">未设置</option>
                  {COUNTRY_OPTIONS.map((o) => (
                    <option key={o.code} value={o.code}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={labelStyle}>
                一级行政区
                {country && country.regions.length > 0 ? (
                  <select
                    value={draft.region}
                    onChange={(e) => setDraft({ ...draft, region: e.target.value })}
                    style={inputStyle}
                  >
                    <option value="">未设置</option>
                    {country.regions.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={draft.region}
                    maxLength={40}
                    disabled={!draft.country}
                    placeholder={draft.country ? "填写省 / 州 / 都道府县等" : "请先选择国家 / 地区"}
                    onChange={(e) => setDraft({ ...draft, region: e.target.value })}
                    style={{ ...inputStyle, opacity: draft.country ? 1 : 0.6 }}
                  />
                )}
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label style={labelStyle}>
                联系方式平台
                <input
                  value={draft.platform}
                  maxLength={30}
                  placeholder="如 Discord / QQ / X"
                  onChange={(e) => {
                    setDraft({ ...draft, platform: e.target.value });
                    setError(null);
                  }}
                  style={inputStyle}
                />
              </label>
              <label style={labelStyle}>
                平台内 ID
                <input
                  value={draft.contactId}
                  maxLength={64}
                  placeholder="如 your_id"
                  onChange={(e) => {
                    setDraft({ ...draft, contactId: e.target.value });
                    setError(null);
                  }}
                  style={inputStyle}
                />
              </label>
            </div>

            {error && (
              <p role="alert" style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>
                {error}
              </p>
            )}

            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={save} style={primaryButtonStyle}>
                保存
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setError(null);
                }}
                style={secondaryButtonStyle}
              >
                取消
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 8, marginTop: 14 }}>
            {infoRow("性别", genderLabel(progress.profile.gender))}
            {infoRow("地区", formatRegion(progress.profile.country, progress.profile.region))}
            {infoRow("日语等级", jlptLabel(progress.profile.jlpt))}
            {infoRow("联系方式", contactLabel(progress.profile.contact))}
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--text-tertiary)" }}>
              {isLocal
                ? "当前为本地账户，资料仅保存在本机。"
                : "资料会随云端账号同步到其他设备。"}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div
      style={{
        backgroundColor: "var(--surface-subtle)",
        borderRadius: 8,
        padding: "10px 12px",
      }}
    >
      <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700 }}>{value}</div>
      {hint && <div style={{ fontSize: 12, color: "var(--text-tertiary)" }}>{hint}</div>}
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: "16px 20px",
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: 16,
  fontSize: 14,
  padding: "6px 0",
  borderBottom: "1px solid var(--border)",
};

const badgeStyle: React.CSSProperties = {
  fontSize: 12,
  padding: "4px 10px",
  borderRadius: 999,
  backgroundColor: "var(--accent-bg)",
  color: "var(--text)",
};

const labelStyle: React.CSSProperties = { display: "grid", gap: 6, fontSize: 14 };

const inputStyle: React.CSSProperties = {
  minHeight: 38,
  padding: "6px 10px",
  fontSize: 14,
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
};

const primaryButtonStyle: React.CSSProperties = {
  minHeight: 38,
  padding: "6px 20px",
  fontSize: 14,
  fontWeight: 600,
  borderRadius: 6,
  border: "1px solid var(--accent)",
  backgroundColor: "var(--accent)",
  color: "#fff",
  cursor: "pointer",
};

const secondaryButtonStyle: React.CSSProperties = {
  minHeight: 38,
  padding: "6px 16px",
  fontSize: 14,
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
  cursor: "pointer",
};
