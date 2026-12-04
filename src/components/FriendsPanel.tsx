import { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  followUser,
  getFollows,
  searchUsers,
  unfollowUser,
  type FollowListResult,
  type FollowListType,
  type PublicUser,
} from "../api/client";
import { formatRegion, genderLabel } from "../profile/options";
import type { Gender } from "../storage/progress";
import { Avatar } from "./Avatar";

const TABS: Array<{ type: FollowListType; label: string }> = [
  { type: "friends", label: "好友" },
  { type: "following", label: "关注" },
  { type: "followers", label: "粉丝" },
];

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "云端登录已失效，请重新登录后再使用好友功能。";
    if (error.status === 0) return "网络异常，请检查连接后重试。";
    if (error.code === "rate_limited") return "操作过于频繁，请稍后再试。";
  }
  return "操作失败，请稍后重试。";
}

function userMeta(user: PublicUser): string {
  const parts: string[] = [];
  if (user.gender && user.gender !== "private") {
    parts.push(genderLabel(user.gender as Gender));
  }
  const region = formatRegion(user.country, user.region);
  if (region !== "未设置") parts.push(region);
  if (user.jlpt) {
    parts.push(user.jlpt === "none" ? "无 JLPT 成绩" : `JLPT ${user.jlpt}`);
  }
  return parts.join(" · ");
}

/**
 * 好友与关注面板：搜索用户、关注 / 取消关注，
 * 查看关注、粉丝与互关好友（互关即为好友）。
 * 数据来自云端账号，仅在云端在线时可用。
 */
export default function FriendsPanel({
  enabled,
  disabledHint,
}: {
  enabled: boolean;
  disabledHint: string;
}) {
  const [tab, setTab] = useState<FollowListType>("friends");
  const [data, setData] = useState<FollowListResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<PublicUser[] | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const load = useCallback(
    async (type: FollowListType, silent = false) => {
      if (!enabled) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        setData(await getFollows(type));
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [enabled],
  );

  useEffect(() => {
    if (!enabled) {
      setData(null);
      setSearchResults(null);
      return;
    }
    void load(tab);
  }, [enabled, tab, load]);

  const runSearch = async () => {
    const text = query.trim();
    if (!enabled) return;
    if (!text) {
      setSearchResults(null);
      setSearchError(null);
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const result = await searchUsers(text);
      setSearchResults(result.users);
    } catch (err) {
      setSearchError(errorMessage(err));
    } finally {
      setSearching(false);
    }
  };

  const toggleFollow = async (user: PublicUser) => {
    if (!enabled || pendingId) return;
    setPendingId(user.id);
    setError(null);
    setSearchError(null);
    try {
      const state = user.isFollowing
        ? await unfollowUser(user.id)
        : await followUser(user.id);
      setSearchResults(
        (prev) =>
          prev?.map((item) =>
            item.id === user.id
              ? {
                  ...item,
                  isFollowing: state.isFollowing,
                  isFollower: state.isFollower,
                  isFriend: state.isFriend,
                }
              : item,
          ) ?? null,
      );
      await load(tab, true);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      setSearchError(message);
    } finally {
      setPendingId(null);
    }
  };

  if (!enabled) {
    return (
      <section style={cardStyle}>
        <h2 style={titleStyle}>好友与关注</h2>
        <p style={{ margin: "10px 0 0", fontSize: 13, color: "var(--text-secondary)" }}>
          {disabledHint}
        </p>
      </section>
    );
  }

  const counts = {
    friends: data?.friendCount ?? 0,
    following: data?.followingCount ?? 0,
    followers: data?.followerCount ?? 0,
  };
  const list = data?.users ?? [];
  const showSearch = searchResults !== null || searchError !== null;

  return (
    <section style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <h2 style={titleStyle}>好友与关注</h2>
        <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
          互相关注即成为好友
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch();
        }}
        style={{ display: "flex", gap: 8, marginTop: 14 }}
      >
        <input
          value={query}
          maxLength={32}
          placeholder="搜索用户名或昵称"
          aria-label="搜索用户"
          onChange={(e) => {
            setQuery(e.target.value);
            if (!e.target.value.trim()) {
              setSearchResults(null);
              setSearchError(null);
            }
          }}
          style={{ ...inputStyle, flex: 1 }}
        />
        <button type="submit" disabled={searching} style={primaryButtonStyle}>
          {searching ? "搜索中…" : "搜索"}
        </button>
      </form>

      {showSearch && (
        <div style={{ marginTop: 14 }}>
          <div style={sectionLabelStyle}>搜索结果</div>
          {searchError ? (
            <p role="alert" style={errorStyle}>
              {searchError}
            </p>
          ) : searchResults && searchResults.length > 0 ? (
            <div style={{ display: "grid", gap: 8 }}>
              {searchResults.map((user) => (
                <UserRow
                  key={user.id}
                  user={user}
                  pending={pendingId === user.id}
                  onToggle={() => void toggleFollow(user)}
                />
              ))}
            </div>
          ) : (
            <p style={emptyStyle}>没有找到匹配的用户。</p>
          )}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        {TABS.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => setTab(item.type)}
            aria-pressed={tab === item.type}
            style={tab === item.type ? activeTabStyle : tabStyle}
          >
            {item.label} {counts[item.type]}
          </button>
        ))}
      </div>

      <div style={{ marginTop: 12 }}>
        {error && (
          <p role="alert" style={errorStyle}>
            {error}
          </p>
        )}
        {loading ? (
          <p style={emptyStyle}>加载中…</p>
        ) : list.length === 0 ? (
          <p style={emptyStyle}>
            {tab === "friends"
              ? "还没有好友，去搜索并互相关注吧。"
              : tab === "following"
                ? "还没有关注任何人。"
                : "还没有粉丝，分享你的用户名或昵称吧。"}
          </p>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {list.map((user) => (
              <UserRow
                key={user.id}
                user={user}
                pending={pendingId === user.id}
                onToggle={() => void toggleFollow(user)}
                showContact={tab === "friends"}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function UserRow({
  user,
  pending,
  onToggle,
  showContact = false,
}: {
  user: PublicUser;
  pending: boolean;
  onToggle: () => void;
  showContact?: boolean;
}) {
  const meta = userMeta(user);
  const actionLabel = user.isFollowing ? "已关注" : user.isFollower ? "回关" : "关注";
  return (
    <div style={rowStyle}>
      <Avatar avatar={user.avatar} size={40} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: 15, fontWeight: 600, wordBreak: "break-word" }}>
            {user.nickname}
          </span>
          {user.isFriend && <span style={friendBadgeStyle}>互关</span>}
          {!user.isFriend && user.isFollower && <span style={followerBadgeStyle}>关注了你</span>}
        </div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
          @{user.username}
          {meta ? ` · ${meta}` : ""}
        </div>
        <div style={{ fontSize: 12, color: "var(--text-tertiary)", marginTop: 2 }}>
          XP {user.xp} · 累计答题 {user.totalQuestions} · 正确率 {user.accuracy}%
        </div>
        {showContact && user.contact && (
          <div style={{ fontSize: 12, color: "var(--text-tertiary)", marginTop: 2 }}>
            联系方式：{user.contact.platform}：{user.contact.id}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onToggle}
        disabled={pending}
        style={user.isFollowing ? secondaryButtonStyle : primaryButtonStyle}
      >
        {pending ? "处理中…" : actionLabel}
      </button>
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

const sectionLabelStyle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  color: "var(--text-secondary)",
  marginBottom: 8,
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "10px 12px",
  border: "1px solid var(--border)",
  borderRadius: 8,
  backgroundColor: "var(--surface-subtle)",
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
  padding: "6px 16px",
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
