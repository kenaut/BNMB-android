import { useCallback, useEffect, useState } from "react";
import { useAccount } from "../account/AccountProvider";
import {
  ApiError,
  followUser,
  getLeaderboard,
  getPublicUser,
  unfollowUser,
  type LeaderboardPeriod,
  type LeaderboardType,
  type LeaderboardUser,
  type PublicProfile,
} from "../api/client";
import { formatRegion, genderLabel } from "../profile/options";
import type { Gender } from "../storage/progress";
import { toLocalDate } from "../training/streak";
import { Avatar } from "./Avatar";

type BoardKey = "day" | "week" | "month" | "xp" | "streak";

interface BoardConfig {
  key: BoardKey;
  label: string;
  type: LeaderboardType;
  period: LeaderboardPeriod;
  hint: string;
}

const BOARDS: BoardConfig[] = [
  {
    key: "day",
    label: "日榜",
    type: "xp",
    period: "day",
    hint: "按今天（本地日历日）获得的 XP 排名，仅显示今天有练习的用户。",
  },
  {
    key: "week",
    label: "周榜",
    type: "xp",
    period: "week",
    hint: "按本周一至今获得的 XP 排名，仅显示本周有练习的用户。",
  },
  {
    key: "month",
    label: "月榜",
    type: "xp",
    period: "month",
    hint: "按本月 1 日至今获得的 XP 排名，仅显示本月有练习的用户。",
  },
  {
    key: "xp",
    label: "总榜",
    type: "xp",
    period: "all",
    hint: "按累计获得的 XP 排名。",
  },
  {
    key: "streak",
    label: "连胜",
    type: "streak",
    period: "all",
    hint: "按当前连续学习天数排名。",
  },
];

/** 首屏条数：其余通过「加载更多」分批渲染，避免一次渲染全部用户 */
const PAGE_SIZE = 50;

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "云端登录已失效，请重新登录后再查看排行榜。";
    if (error.status === 0) return "网络异常，请检查连接后重试。";
  }
  return "加载失败，请稍后重试。";
}

function userMeta(user: { gender?: string; country?: string; region?: string; jlpt?: string }): string {
  const parts: string[] = [];
  if (user.gender && user.gender !== "private") {
    parts.push(genderLabel(user.gender as Gender));
  }
  const region = formatRegion(user.country, user.region);
  if (region !== "未设置") parts.push(region);
  if (user.jlpt) parts.push(user.jlpt === "none" ? "无 JLPT 成绩" : `JLPT ${user.jlpt}`);
  return parts.join(" · ");
}

function formatJoinedAt(seconds: number | undefined): string {
  if (!seconds || seconds <= 0) return "—";
  const date = new Date(seconds * 1000);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

/** 排行榜：仅云端在线用户可用，展示全部云端用户的 XP / 期间 XP / 连胜排名 */
export default function LeaderboardPage() {
  const { type, user } = useAccount();
  const online = type === "cloud" && Boolean(user);

  const [board, setBoard] = useState<BoardKey>("xp");
  const [users, setUsers] = useState<LeaderboardUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const current = BOARDS.find((item) => item.key === board) ?? BOARDS[0];

  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setVisibleCount(PAGE_SIZE);
    // 传本地日期，让服务端按用户所在时区计算日 / 周 / 月区间
    getLeaderboard(current.type, current.period, toLocalDate(Date.now()))
      .then((result) => {
        if (!cancelled) setUsers(result.users);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [online, current.type, current.period]);

  if (!online) {
    const hint =
      type === "cloud-offline"
        ? "云端离线，恢复网络后即可查看排行榜。"
        : type === "cloud-expired"
          ? "云端登录已失效，请重新登录后查看排行榜。"
          : "排行榜仅限在线用户使用，请先登录云端账号。";
    return (
      <section style={cardStyle}>
        <h2 style={titleStyle}>排行榜</h2>
        <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>{hint}</p>
      </section>
    );
  }

  if (selectedId) {
    return <UserProfileView userId={selectedId} onBack={() => setSelectedId(null)} />;
  }

  return (
    <section style={cardStyle}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
        <h2 style={titleStyle}>排行榜</h2>
        <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
          {current.period === "all" ? "全部在线用户" : "本期有练习的用户"}
        </span>
      </div>
      <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
        {current.hint}点击任意用户可查看其个人主页。
      </p>

      <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
        {BOARDS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setBoard(item.key)}
            aria-pressed={board === item.key}
            style={board === item.key ? activeTabStyle : tabStyle}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div style={{ marginTop: 14 }}>
        {loading ? (
          <p style={emptyStyle}>加载中…</p>
        ) : error ? (
          <p role="alert" style={errorStyle}>
            {error}
          </p>
        ) : users.length === 0 ? (
          <p style={emptyStyle}>
            {current.period === "all" ? "暂无排行数据。" : "本期还没有人上榜，快去练习吧。"}
          </p>
        ) : (
          <>
            <div style={{ display: "grid", gap: 8 }}>
              {users.slice(0, visibleCount).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  style={{
                    ...rowStyle,
                    ...(item.id === user?.id ? selfRowStyle : null),
                  }}
                >
                  <span style={item.rank <= 3 ? rankTopStyle : rankStyle}>{item.rank}</span>
                  <Avatar avatar={item.avatar} size={40} />
                  <span style={{ minWidth: 0, flex: 1, textAlign: "left" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 15, fontWeight: 600, wordBreak: "break-word" }}>
                        {item.nickname}
                      </span>
                      {item.id === user?.id && <span style={selfBadgeStyle}>我</span>}
                      {item.isFriend && <span style={friendBadgeStyle}>互关</span>}
                    </span>
                    <span style={{ display: "block", fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                      @{item.username}
                      {userMeta(item) ? ` · ${userMeta(item)}` : ""}
                    </span>
                    <span style={{ display: "block", fontSize: 12, color: "var(--text-tertiary)", marginTop: 2 }}>
                      XP {item.xp} · にま币 {item.balance} · 正确率 {item.accuracy}%
                    </span>
                  </span>
                  <span style={{ textAlign: "right", flexShrink: 0 }}>
                    <span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>
                      {board === "streak"
                        ? `${item.streak.current} 天`
                        : board === "xp"
                          ? `${item.xp} XP`
                          : `${item.periodXp ?? 0} XP`}
                    </span>
                    <span style={{ display: "block", fontSize: 11, color: "var(--text-tertiary)" }}>
                      {board === "streak"
                        ? `最长 ${item.streak.longest} 天`
                        : board === "xp"
                          ? `连胜 ${item.streak.current} 天`
                          : `累计 ${item.xp} XP`}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            {users.length > visibleCount && (
              <div style={{ display: "flex", justifyContent: "center", marginTop: 10 }}>
                <button type="button" onClick={() => setVisibleCount((c) => c + PAGE_SIZE)} style={loadMoreStyle}>
                  加载更多（剩余 {users.length - visibleCount} 条）
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** 他人（或自己）的公开个人主页 */
function UserProfileView({ userId, onBack }: { userId: string; onBack: () => void }) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getPublicUser(userId);
      setProfile(result.user);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleFollow = async () => {
    if (!profile || pending) return;
    setPending(true);
    setActionError(null);
    try {
      if (profile.isFollowing) await unfollowUser(profile.id);
      else await followUser(profile.id);
      await load();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <section style={cardStyle}>
      <button type="button" onClick={onBack} style={backButtonStyle}>
        ← 返回排行榜
      </button>

      {loading ? (
        <p style={emptyStyle}>加载中…</p>
      ) : error ? (
        <p role="alert" style={errorStyle}>
          {error}
        </p>
      ) : profile ? (
        <>
          <div style={{ display: "flex", gap: 14, alignItems: "center", marginTop: 12 }}>
            <Avatar avatar={profile.avatar} size={64} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 20, fontWeight: 700, wordBreak: "break-word" }}>
                  {profile.nickname}
                </span>
                {profile.isSelf && <span style={selfBadgeStyle}>我</span>}
                {profile.isFriend && <span style={friendBadgeStyle}>互关好友</span>}
                {!profile.isFriend && profile.isFollower && <span style={followerBadgeStyle}>关注了你</span>}
              </div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 3 }}>
                @{profile.username}
              </div>
              {userMeta(profile) && (
                <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 3 }}>
                  {userMeta(profile)}
                </div>
              )}
            </div>
            {!profile.isSelf && (
              <button
                type="button"
                onClick={() => void toggleFollow()}
                disabled={pending}
                style={profile.isFollowing ? secondaryButtonStyle : primaryButtonStyle}
              >
                {pending ? "处理中…" : profile.isFollowing ? "已关注" : profile.isFollower ? "回关" : "关注"}
              </button>
            )}
          </div>

          {actionError && (
            <p role="alert" style={errorStyle}>
              {actionError}
            </p>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8, marginTop: 16 }}>
            <Stat label="XP" value={`${profile.xp}`} />
            <Stat label="にま币" value={`${profile.balance}`} />
            <Stat label="累计答题" value={`${profile.totalQuestions}`} />
            <Stat label="正确率" value={`${profile.accuracy}%`} />
            <Stat label="完成局数" value={`${profile.totalSessions}`} />
            <Stat label="当前连胜" value={`${profile.streak.current} 天`} />
            <Stat label="最长连胜" value={`${profile.streak.longest} 天`} />
          </div>

          <div style={{ display: "flex", gap: 16, marginTop: 14, fontSize: 13 }}>
            <span>关注 {profile.followingCount}</span>
            <span>粉丝 {profile.followerCount}</span>
            <span>好友 {profile.friendCount}</span>
            <span style={{ marginLeft: "auto", color: "var(--text-tertiary)" }}>
              加入于 {formatJoinedAt(profile.joinedAt)}
            </span>
          </div>

          {profile.contact && (
            <div style={contactBoxStyle}>
              联系方式：{profile.contact.platform}：{profile.contact.id}
            </div>
          )}
        </>
      ) : (
        <p style={emptyStyle}>未找到该用户。</p>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={statBoxStyle}>
      <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{value}</div>
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: "16px 20px",
};

const titleStyle: React.CSSProperties = { margin: 0, fontSize: 16 };

const rowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "10px 12px",
  border: "1px solid var(--border)",
  borderRadius: 8,
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
  cursor: "pointer",
  width: "100%",
};

const selfRowStyle: React.CSSProperties = {
  borderColor: "var(--accent)",
  backgroundColor: "var(--accent-bg)",
};

const loadMoreStyle: React.CSSProperties = {
  cursor: "pointer",
  fontSize: 14,
  padding: "8px 20px",
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface)",
  color: "var(--text)",
};

const rankStyle: React.CSSProperties = {
  width: 26,
  flexShrink: 0,
  textAlign: "center",
  fontSize: 14,
  fontWeight: 600,
  color: "var(--text-secondary)",
};

const rankTopStyle: React.CSSProperties = {
  ...rankStyle,
  fontSize: 16,
  fontWeight: 800,
  color: "var(--text)",
};

const emptyStyle: React.CSSProperties = {
  margin: 0,
  padding: "6px 0",
  fontSize: 13,
  color: "var(--text-secondary)",
};

const errorStyle: React.CSSProperties = {
  margin: 0,
  padding: "4px 0",
  fontSize: 13,
  color: "var(--danger)",
};

const selfBadgeStyle: React.CSSProperties = {
  fontSize: 11,
  padding: "2px 8px",
  borderRadius: 999,
  border: "1px solid var(--accent)",
  color: "var(--text)",
};

const friendBadgeStyle: React.CSSProperties = {
  fontSize: 11,
  padding: "2px 8px",
  borderRadius: 999,
  backgroundColor: "var(--accent-bg)",
  color: "var(--text)",
};

const followerBadgeStyle: React.CSSProperties = {
  fontSize: 11,
  padding: "2px 8px",
  borderRadius: 999,
  border: "1px solid var(--border)",
  color: "var(--text-secondary)",
};

const tabStyle: React.CSSProperties = {
  minHeight: 34,
  padding: "4px 14px",
  fontSize: 13,
  borderRadius: 999,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
  cursor: "pointer",
};

const activeTabStyle: React.CSSProperties = {
  ...tabStyle,
  backgroundColor: "var(--accent-bg)",
  borderColor: "var(--accent)",
  fontWeight: 600,
};

const backButtonStyle: React.CSSProperties = {
  padding: "4px 10px",
  fontSize: 13,
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-subtle)",
  color: "var(--text)",
  cursor: "pointer",
};

const statBoxStyle: React.CSSProperties = {
  padding: "10px 12px",
  borderRadius: 8,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-subtle)",
};

const contactBoxStyle: React.CSSProperties = {
  marginTop: 14,
  padding: "10px 12px",
  borderRadius: 8,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface-subtle)",
  fontSize: 13,
};

const primaryButtonStyle: React.CSSProperties = {
  minHeight: 38,
  padding: "6px 16px",
  fontSize: 14,
  fontWeight: 600,
  borderRadius: 6,
  border: "1px solid var(--accent)",
  backgroundColor: "var(--accent)",
  color: "#fff",
  cursor: "pointer",
  flexShrink: 0,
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
  flexShrink: 0,
};
