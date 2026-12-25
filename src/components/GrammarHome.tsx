import { useCallback, useEffect, useMemo, useState } from "react";
import { hasCachedQuestions, loadGrammarBooks, loadGrammarSets } from "../grammar/api";
import type { GrammarBook } from "../grammar/types";
import {
  loadCurrentBook,
  saveCurrentBook,
  type GrammarCurrentBook,
} from "../storage/grammarCurrentBook";
import type { GrammarWrongEntry } from "../storage/grammarWrongbook";
import GrammarStats from "./GrammarStats";
import GrammarWrongBook from "./GrammarWrongBook";

interface GrammarHomeProps {
  /** 用所选章节开始一局计分训练 */
  onStart: (sets: { id: string; title: string }[]) => void;
  /** 用错题开始一局不计分练习 */
  onStartWrong: (entries: GrammarWrongEntry[]) => void;
  /** 练习结束后递增，刷新统计与错题本 */
  refreshKey: number;
  /** 首次拉取题目中，禁用开始按钮并给出反馈 */
  starting?: boolean;
}

const secondaryStyle: React.CSSProperties = {
  minHeight: 36,
  padding: "6px 14px",
  fontSize: 13,
  border: "1px solid var(--border)",
  borderRadius: 6,
  cursor: "pointer",
  backgroundColor: "var(--surface)",
  color: "var(--text)",
};

/** 书卡主体（可点击进入选章页） */
const cardMainStyle: React.CSSProperties = {
  display: "grid",
  gap: 8,
  textAlign: "left",
  width: "100%",
  padding: 0,
  border: "none",
  background: "none",
  color: "var(--text)",
  cursor: "pointer",
};

/** 较小的操作按钮（设为当前书等） */
const miniBtnStyle: React.CSSProperties = {
  minHeight: 30,
  padding: "4px 10px",
  fontSize: 12,
  border: "1px solid var(--border)",
  borderRadius: 6,
  cursor: "pointer",
  backgroundColor: "var(--surface)",
  color: "var(--text)",
};

/** 活用模块内的三个独立页面：概览、书架、书内章节选择 */
type GrammarView = "home" | "shelf" | "chapters";

/**
 * 活用入口：概览页（当前教材 + 统计 + 错题本）→ 独立书架页 → 书内「选择语法集」页。
 * 书籍与章节内容来自 bnmb-edu 数据库，不打包进前端，可缓存到本机离线练习。
 */
export default function GrammarHome({
  onStart,
  onStartWrong,
  refreshKey,
  starting = false,
}: GrammarHomeProps) {
  const [view, setView] = useState<GrammarView>("home");
  const [books, setBooks] = useState<GrammarBook[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  /** 用户设置的当前教材（主页展示），离线时用本地快照 */
  const [current, setCurrent] = useState<GrammarCurrentBook | null>(() => loadCurrentBook());
  /** 待打开的当前教材：书架数据尚未加载时，加载完成后自动进入选章页 */
  const [pendingBookId, setPendingBookId] = useState<string | null>(null);
  /** 当前打开的书；用于章节选择页 */
  const [openBookId, setOpenBookId] = useState<string | null>(null);
  /** 已选章节 id（仅当前书内） */
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  /** 缓存版本：下载后刷新「已缓存」标记 */
  const [cacheTick, setCacheTick] = useState(0);
  const [cacheError, setCacheError] = useState<string | null>(null);
  const [caching, setCaching] = useState(false);
  /** 是否已进入过书架：首次进入时才请求数据，概览页不拉取题库列表 */
  const [shelfEntered, setShelfEntered] = useState(false);

  const load = useCallback(async (force = false, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await loadGrammarBooks(force);
      setBooks(result.books);
      setFromCache(result.fromCache);
    } catch {
      if (!silent) setError("语法书架加载失败，请检查网络后重试。");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // 首次进入「活用」时后台预拉书架，避免点「开始学习」时再等整目录接口
  useEffect(() => {
    void load(false, true);
  }, [load]);

  useEffect(() => {
    if (shelfEntered) void load();
  }, [shelfEntered, load]);

  // 从主页点开当前教材时若书目尚未加载：加载完成后自动进入该书章节页
  useEffect(() => {
    if (!pendingBookId) return;
    if (!books.some((book) => book.id === pendingBookId)) return;
    setPendingBookId(null);
    setOpenBookId(pendingBookId);
    setSelected(new Set());
    setCacheError(null);
    setView("chapters");
  }, [pendingBookId, books]);

  const cachedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const book of books) {
      for (const chapter of book.chapters) {
        if (hasCachedQuestions(chapter.id)) ids.add(chapter.id);
      }
    }
    return ids;
    // cacheTick 变化时重新计算缓存状态
  }, [books, cacheTick]);

  const openBook = books.find((book) => book.id === openBookId) ?? null;
  /** 主页当前教材：书目已加载时用最新数据，否则用本地快照 */
  const currentLive = current
    ? (books.find((book) => book.id === current.id) ?? null)
    : null;
  const currentInfo: GrammarCurrentBook | null = currentLive ?? current;

  // 后台预热当前教材首章，首次点「开始学习」时大概率可直接命中缓存
  useEffect(() => {
    if (!currentInfo) return;
    const first = books.find((book) => book.id === currentInfo.id)?.chapters[0];
    if (!first || hasCachedQuestions(first.id)) return;
    void loadGrammarSets([first.id]).catch(() => {});
  }, [books, currentInfo]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  /** 打开某本书的「选择语法集」页 */
  const openChapters = (bookId: string) => {
    setPendingBookId(null);
    setOpenBookId(bookId);
    setSelected(new Set());
    setCacheError(null);
    setView("chapters");
  };

  /** 进入独立书架页（首次进入时加载书目） */
  const enterShelf = () => {
    setShelfEntered(true);
    setPendingBookId(null);
    setOpenBookId(null);
    setSelected(new Set());
    setCacheError(null);
    setView("shelf");
  };

  /** 返回概览页 */
  const backHome = () => {
    setPendingBookId(null);
    setOpenBookId(null);
    setSelected(new Set());
    setCacheError(null);
    setView("home");
  };

  /** 把书设为当前教材：保存快照，主页立即可见 */
  const chooseCurrent = (book: GrammarBook) => {
    const info: GrammarCurrentBook = {
      id: book.id,
      title: book.title,
      level: book.level,
      description: book.description,
      chapterCount: book.chapterCount,
      questionCount: book.questionCount,
    };
    saveCurrentBook(info);
    setCurrent(info);
  };

  /** 主页打开当前教材：书目未加载时先进入书架并等待加载 */
  const openCurrent = () => {
    if (!currentInfo) return;
    const book = books.find((item) => item.id === currentInfo.id);
    if (book) {
      openChapters(book.id);
      return;
    }
    setPendingBookId(currentInfo.id);
    setShelfEntered(true);
    setView("shelf");
  };

  /** 并发缓存整本书的所有章节，并只写一次本地缓存 */
  const cacheBook = async (book: GrammarBook) => {
    setCacheError(null);
    setCaching(true);
    try {
      await loadGrammarSets(
        book.chapters.map((chapter) => chapter.id),
        true,
      );
      setCacheTick((v) => v + 1);
    } catch {
      setCacheError(`《${book.title}》缓存失败，请检查网络后重试。`);
    } finally {
      setCaching(false);
    }
  };

  const picked = openBook
    ? openBook.chapters.filter((chapter) => selected.has(chapter.id))
    : [];

  const title =
    view === "home" ? "活用" : view === "shelf" ? "语法书架" : "选择语法集";
  const subtitle =
    view === "home"
      ? "五类题型的动词语法活用训练：计入火花连胜，XP 与变形训练相同。"
      : view === "shelf"
        ? "像选书一样选择教材：可以设为当前教材，下载后还能离线练习。"
        : openBook
          ? `《${openBook.title}》· ${openBook.description || "选择要练习的语法集"}`
          : "选择要练习的语法集";

  return (
    <div key={view} className="page-slide-in" style={{ display: "grid", gap: 16 }}>
      <header>
        <h2 style={{ margin: "0 0 6px", fontSize: 22 }}>{title}</h2>
        <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.7 }}>
          {subtitle}
        </p>
      </header>

      {cacheError && (
        <p role="alert" style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>
          {cacheError}
        </p>
      )}

      {view === "home" && (
        <>
          <section
            style={{
              backgroundColor: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              padding: 16,
              display: "grid",
              gap: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <h3 style={{ margin: 0, fontSize: 18 }}>当前教材</h3>
              {currentInfo && (
                <button type="button" onClick={enterShelf} style={secondaryStyle}>
                  更换教材
                </button>
              )}
            </div>

            {currentInfo ? (
              <>
                <button
                  type="button"
                  onClick={openCurrent}
                  className="list-in"
                  style={cardMainStyle}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span
                      style={{
                        backgroundColor: "var(--accent-bg)",
                        color: "var(--accent)",
                        borderRadius: 6,
                        padding: "2px 8px",
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {currentInfo.level}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
                      {currentInfo.chapterCount} 章 · {currentInfo.questionCount} 题
                    </span>
                  </span>
                  <span style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.5 }}>
                    {currentInfo.title}
                  </span>
                  {currentInfo.description && (
                    <span
                      style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}
                    >
                      {currentInfo.description}
                    </span>
                  )}
                </button>
                <div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={openCurrent}
                    style={{ minWidth: 160 }}
                  >
                    开始学习
                  </button>
                  <span style={{ marginLeft: 10, fontSize: 12, color: "var(--text-tertiary)" }}>
                    {loading ? "正在加载章节…" : "进入这本书的语法集选择"}
                  </span>
                </div>
              </>
            ) : (
              <>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-tertiary)" }}>
                  还没有设置当前教材。去书架挑一本书，点「设为当前书」后就会显示在这里。
                </p>
                <div>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={enterShelf}
                    style={{ minWidth: 160 }}
                  >
                    去书架选择
                  </button>
                </div>
              </>
            )}
          </section>

          <GrammarStats refreshKey={refreshKey} />
          <GrammarWrongBook
            onStart={onStartWrong}
            onChanged={() => setCacheTick((v) => v + 1)}
            refreshKey={refreshKey + cacheTick}
          />
        </>
      )}

      {view === "shelf" && (
        <>
          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
            }}
          >
            <button type="button" onClick={backHome} style={secondaryStyle}>
              ← 返回活用
            </button>
            <button
              type="button"
              onClick={() => void load(true)}
              style={secondaryStyle}
              disabled={loading}
            >
              刷新书架
            </button>
          </div>

          {loading && (
            <p style={{ margin: 0, fontSize: 13, color: "var(--text-tertiary)" }}>正在加载书架…</p>
          )}
          {error && (
            <p role="alert" style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>
              {error}
            </p>
          )}
          {fromCache && !loading && !error && (
            <p style={{ margin: 0, fontSize: 12, color: "var(--text-tertiary)" }}>
              当前显示的是本机缓存的书架。
            </p>
          )}

          {!loading && !error && books.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: "var(--text-tertiary)" }}>
              书架暂时没有教材，请稍后点击「刷新书架」重试。
            </p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
                gap: 12,
              }}
            >
              {books.map((book) => {
                const cachedChapters = book.chapters.filter((c) => cachedIds.has(c.id)).length;
                const isCurrent = current?.id === book.id;
                return (
                  <div
                    key={book.id}
                    className="list-in"
                    style={{
                      display: "grid",
                      gap: 10,
                      padding: 16,
                      borderRadius: 8,
                      border: `1px solid ${isCurrent ? "var(--accent)" : "var(--border)"}`,
                      backgroundColor: isCurrent ? "var(--accent-bg)" : "var(--surface)",
                      minHeight: 150,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => openChapters(book.id)}
                      style={cardMainStyle}
                    >
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span
                          style={{
                            backgroundColor: "var(--accent-bg)",
                            color: "var(--accent)",
                            borderRadius: 6,
                            padding: "2px 8px",
                            fontSize: 12,
                            fontWeight: 600,
                          }}
                        >
                          {book.level}
                        </span>
                        <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
                          {book.chapterCount} 章 · {book.questionCount} 题 · 免费
                        </span>
                        {isCurrent && (
                          <span
                            style={{
                              marginLeft: "auto",
                              fontSize: 11,
                              fontWeight: 600,
                              color: "var(--accent)",
                            }}
                          >
                            当前教材
                          </span>
                        )}
                      </span>
                      <span style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.5 }}>
                        {book.title}
                      </span>
                      <span
                        style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6 }}
                      >
                        {book.description}
                      </span>
                    </button>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          color:
                            cachedChapters === book.chapters.length && book.chapters.length > 0
                              ? "var(--success)"
                              : "var(--text-tertiary)",
                        }}
                      >
                        {book.chapters.length === 0
                          ? "内容准备中"
                          : cachedChapters === 0
                            ? "未缓存"
                            : `已缓存 ${cachedChapters}/${book.chapters.length} 章`}
                      </span>
                      <button
                        type="button"
                        onClick={() => chooseCurrent(book)}
                        disabled={isCurrent}
                        style={{
                          ...miniBtnStyle,
                          cursor: isCurrent ? "default" : "pointer",
                          color: isCurrent ? "var(--text-tertiary)" : "var(--text)",
                        }}
                      >
                        {isCurrent ? "已设为当前" : "设为当前书"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {view === "chapters" && openBook && (
        <section
          style={{
            backgroundColor: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: 16,
            display: "grid",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              gap: 10,
              alignItems: "baseline",
              justifyContent: "space-between",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => {
                setOpenBookId(null);
                setSelected(new Set());
                setCacheError(null);
                setView("shelf");
              }}
              style={secondaryStyle}
            >
              ← 返回书架
            </button>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => void cacheBook(openBook)}
                style={secondaryStyle}
                disabled={caching}
              >
                {caching ? "缓存中…" : "缓存整本书"}
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelected(
                    picked.length === openBook.chapters.length
                      ? new Set()
                      : new Set(openBook.chapters.map((c) => c.id)),
                  )
                }
                style={secondaryStyle}
                disabled={openBook.chapters.length === 0}
              >
                {picked.length === openBook.chapters.length && openBook.chapters.length > 0
                  ? "取消全选"
                  : "全选章节"}
              </button>
            </div>
          </div>

          {openBook.chapters.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: "var(--text-tertiary)" }}>
              这本书的章节正在准备中，敬请期待。
            </p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
              {openBook.chapters.map((chapter) => {
                const active = selected.has(chapter.id);
                return (
                  <li key={chapter.id} className="list-in">
                    <label
                      style={{
                        display: "flex",
                        gap: 10,
                        alignItems: "center",
                        cursor: "pointer",
                        border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
                        borderRadius: 6,
                        padding: "12px 14px",
                        backgroundColor: active ? "var(--accent-bg)" : "var(--surface-subtle)",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggle(chapter.id)}
                        style={{ width: 17, height: 17, accentColor: "var(--accent)" }}
                      />
                      <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>{chapter.title}</span>
                      <span style={{ fontSize: 12, color: "var(--text-tertiary)" }}>
                        {chapter.questionCount} 题
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}

          <div>
            <button
              type="button"
              className="btn-primary"
              disabled={picked.length === 0 || starting}
              onClick={() => onStart(picked.map((c) => ({ id: c.id, title: c.title })))}
              style={{ minWidth: 160 }}
            >
              {starting ? "加载题目中…" : "开始训练"}
            </button>
            <span style={{ marginLeft: 10, fontSize: 12, color: "var(--text-tertiary)" }}>
              已选 {picked.length} 章
            </span>
          </div>
        </section>
      )}
    </div>
  );
}
