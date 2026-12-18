import { useCallback, useEffect, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  UPDATE_MIRROR_DESCS,
  UPDATE_MIRROR_LABELS,
  loadUpdateConfig,
  saveUpdateConfig,
  type UpdateConfig,
  type UpdateMirror,
} from "../update/config";
import {
  checkUpdate as requestCheck,
  hasUpdateBridge,
  installCachedUpdate,
  readUpdateState,
  subscribeUpdateAvailable,
  syncUpdatePrefs,
  type UpdateState,
} from "../update/native";

interface SourceStatus {
  name: "github" | "gitee";
  ok: boolean;
  ms?: number;
  error?: string;
}

interface UpdateInfo {
  ok: boolean;
  currentVersion: string;
  latestVersion?: string;
  hasUpdate?: boolean;
  changelog?: string;
  apkUrl?: string;
  apkName?: string;
  apkSize?: number;
  source?: "github" | "gitee";
  sources?: SourceStatus[];
  error?: string;
}

declare global {
  interface Window {
    __bnmbUpdateResult?: (json: string) => void;
    __bnmbUpdateProgress?: (percent: number, status: string) => void;
    __bnmbDownloadResult?: (json: string) => void;
    __bnmbInstallResult?: (json: string) => void;
  }
}

const SOURCE_LABEL: Record<string, string> = {
  github: "GitHub",
  gitee: "Gitee 镜像",
};

type Notice = { type: "ok" | "error" | "info"; text: string } | null;

function formatSize(bytes?: number) {
  if (!bytes) return "";
  const mb = bytes / 1024 / 1024;
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

const INLINE_PATTERN = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;

/** 行内 Markdown：链接、加粗、行内代码 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  INLINE_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE_PATTERN.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const key = `${keyPrefix}-${match.index}`;
    if (match[1] !== undefined) {
      nodes.push(
        <a
          key={key}
          href={match[2]}
          target="_blank"
          rel="noreferrer"
          style={{ color: "var(--accent)", textDecoration: "underline" }}
        >
          {match[1]}
        </a>,
      );
    } else if (match[3] !== undefined) {
      nodes.push(<strong key={key}>{match[3]}</strong>);
    } else if (match[4] !== undefined) {
      nodes.push(
        <code key={key} style={inlineCodeStyle}>
          {match[4]}
        </code>,
      );
    }
    lastIndex = INLINE_PATTERN.lastIndex;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

/**
 * 把发行说明里的 Markdown 渲染成可读内容。
 * 只支持更新日志常用的语法：标题、列表、引用、分隔线、代码块、加粗/链接/行内代码，
 * 不引入额外依赖，避免为一段日志增加打包体积。
 */
function renderMarkdown(source: string): ReactNode[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  let listOrdered = false;
  let codeLines: string[] | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const key = `p-${blocks.length}`;
    const content: ReactNode[] = [];
    paragraph.forEach((line, index) => {
      if (index > 0) content.push(<br key={`${key}-br-${index}`} />);
      content.push(...renderInline(line, `${key}-${index}`));
    });
    blocks.push(
      <p key={key} style={mdParagraphStyle}>
        {content}
      </p>,
    );
    paragraph = [];
  };

  const flushList = () => {
    if (!listItems.length) return;
    const key = `list-${blocks.length}`;
    const items = listItems.map((item, index) => (
      <li key={`${key}-${index}`} style={mdListItemStyle}>
        {renderInline(item, `${key}-${index}`)}
      </li>
    ));
    blocks.push(
      listOrdered ? (
        <ol key={key} style={mdListStyle}>
          {items}
        </ol>
      ) : (
        <ul key={key} style={mdListStyle}>
          {items}
        </ul>
      ),
    );
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();

    if (codeLines) {
      if (line.trim().startsWith("```")) {
        blocks.push(
          <pre key={`code-${blocks.length}`} style={mdPreStyle}>
            <code>{codeLines.join("\n")}</code>
          </pre>,
        );
        codeLines = null;
      } else {
        codeLines.push(rawLine);
      }
      continue;
    }

    if (line.trim().startsWith("```")) {
      flushParagraph();
      flushList();
      codeLines = [];
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      const key = `heading-${blocks.length}`;
      blocks.push(
        <div
          key={key}
          style={{
            ...mdHeadingStyle,
            fontSize: level <= 2 ? 16 : level === 3 ? 15 : 14,
            marginTop: blocks.length ? 12 : 0,
          }}
        >
          {renderInline(heading[2], key)}
        </div>,
      );
      continue;
    }

    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      flushParagraph();
      flushList();
      blocks.push(<hr key={`hr-${blocks.length}`} style={mdHrStyle} />);
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      flushParagraph();
      flushList();
      const key = `quote-${blocks.length}`;
      blocks.push(
        <blockquote key={key} style={mdQuoteStyle}>
          {renderInline(quote[1], key)}
        </blockquote>,
      );
      continue;
    }

    const unordered = /^[-*+]\s+(.*)$/.exec(line);
    const ordered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (unordered || ordered) {
      flushParagraph();
      const isOrdered = Boolean(ordered);
      if (listItems.length && listOrdered !== isOrdered) flushList();
      listOrdered = isOrdered;
      listItems.push((unordered ?? ordered)![1]);
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  flushParagraph();
  flushList();
  if (codeLines) {
    blocks.push(
      <pre key={`code-${blocks.length}`} style={mdPreStyle}>
        <code>{codeLines.join("\n")}</code>
      </pre>,
    );
  }
  return blocks;
}

/** 版本更新：检查双镜像源、展示更新日志、下载并安装 */
export default function UpdateScreen({ onBack }: { onBack: () => void }) {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<{ percent: number; status: string } | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [config, setConfig] = useState<UpdateConfig>(() => loadUpdateConfig());
  /** 原生已缓存的安装包信息（后台自动获取后可直接安装） */
  const [cached, setCached] = useState<UpdateState | null>(() => readUpdateState());

  const check = useCallback(() => {
    if (!hasUpdateBridge()) {
      setNotice({ type: "error", text: "当前环境不支持检查更新，请在安卓版中使用该功能。" });
      return;
    }
    setChecking(true);
    setNotice(null);
    requestCheck(loadUpdateConfig().mirror);
  }, []);

  /** 切换镜像：保存偏好并立即用新镜像重新检查 */
  const pickMirror = (mirror: UpdateMirror) => {
    const next = { ...loadUpdateConfig(), mirror };
    saveUpdateConfig(next);
    syncUpdatePrefs(next);
    setConfig(next);
    setNotice(null);
    setChecking(true);
    requestCheck(mirror);
  };

  useEffect(() => {
    window.__bnmbUpdateResult = (json) => {
      setChecking(false);
      try {
        const data = JSON.parse(json) as UpdateInfo;
        setInfo(data);
        setCached(readUpdateState());
        if (!data.ok) {
          setNotice({ type: "error", text: data.error ?? "检查更新失败" });
        }
      } catch {
        setNotice({ type: "error", text: "更新信息解析失败" });
      }
    };
    window.__bnmbUpdateProgress = (percent, status) => {
      setProgress({ percent, status });
    };
    window.__bnmbDownloadResult = (json) => {
      setDownloading(false);
      setProgress(null);
      try {
        const data = JSON.parse(json) as { ok: boolean; message?: string };
        setNotice({
          type: data.ok ? "ok" : "error",
          text: data.message ?? (data.ok ? "已启动安装" : "更新失败"),
        });
      } catch {
        setNotice({ type: "error", text: "安装启动失败，请重试" });
      }
    };
    window.__bnmbInstallResult = (json) => {
      try {
        const data = JSON.parse(json) as { ok: boolean; message?: string };
        setNotice({
          type: data.ok ? "ok" : "error",
          text: data.message ?? (data.ok ? "已启动安装" : "安装失败"),
        });
      } catch {
        setNotice({ type: "error", text: "安装启动失败，请重试" });
      }
    };
    // 后台检查 / 自动缓存完成后刷新缓存状态
    const unsubscribe = subscribeUpdateAvailable((state) => setCached(state));
    setCached(readUpdateState());
    check();
    return () => {
      unsubscribe();
      window.__bnmbUpdateResult = undefined;
      window.__bnmbUpdateProgress = undefined;
      window.__bnmbDownloadResult = undefined;
      window.__bnmbInstallResult = undefined;
    };
  }, [check]);

  const hasUpdate = Boolean(info?.hasUpdate);
  // 已安装版本高于线上发行版时（本地构建），避免「最新版本」显示得比当前版本还低
  const latest = hasUpdate ? info?.latestVersion : (info?.currentVersion ?? info?.latestVersion);
  /** 缓存包与当前发现的新版本一致时可直接安装，无需重新下载 */
  const cachedReady = Boolean(
    cached?.cached && cached.latestVersion && cached.latestVersion === info?.latestVersion,
  );

  const handleDownload = () => {
    const native = window.BNMBUpdater;
    if (!info?.apkUrl || !native?.downloadUpdate) return;
    const target = info.apkName ?? `BNMB_android-v${info.latestVersion}.apk`;
    if (!window.confirm(`将下载 v${info.latestVersion}（${formatSize(info.apkSize)}）并安装，确定继续吗？`)) {
      return;
    }
    setDownloading(true);
    setNotice({ type: "info", text: `正在下载 ${target}…` });
    setProgress({ percent: 0, status: "正在连接…" });
    native.downloadUpdate(info.apkUrl, target, "");
  };

  const handleInstall = () => {
    if (cachedReady) {
      setNotice({ type: "info", text: "安装包已缓存，正在启动安装程序…" });
      if (installCachedUpdate()) return;
    }
    handleDownload();
  };

  return (
    <div>
      <button
        onClick={onBack}
        style={{
          display: "inline-flex",
          alignItems: "center",
          minHeight: 44,
          padding: "6px 14px",
          marginBottom: 12,
          fontSize: 15,
          borderRadius: 6,
          border: "1px solid var(--border)",
          backgroundColor: "var(--surface)",
          color: "var(--text)",
          cursor: "pointer",
        }}
      >
        ← 返回设置
      </button>

      <section style={cardStyle}>
        <h2 style={{ margin: "0 0 4px", fontSize: 20 }}>版本更新</h2>
        <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
          默认后台自动检查并缓存安装包；这里的镜像选择同时用于后台检查与手动下载。
        </p>

        <div style={{ marginBottom: 16 }}>
          <div style={labelStyle}>更新镜像</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
            {(Object.keys(UPDATE_MIRROR_LABELS) as UpdateMirror[]).map((mirror) => {
              const active = config.mirror === mirror;
              return (
                <button
                  key={mirror}
                  type="button"
                  onClick={() => pickMirror(mirror)}
                  aria-pressed={active}
                  title={UPDATE_MIRROR_DESCS[mirror]}
                  style={{
                    minHeight: 40,
                    padding: "6px 14px",
                    fontSize: 13,
                    borderRadius: 999,
                    cursor: "pointer",
                    border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
                    backgroundColor: active ? "var(--accent-bg)" : "var(--surface)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  {UPDATE_MIRROR_LABELS[mirror]}
                </button>
              );
            })}
          </div>
          <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--text-tertiary)" }}>
            {UPDATE_MIRROR_DESCS[config.mirror]}
          </p>
        </div>

        <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginBottom: 16 }}>
          <div>
            <div style={labelStyle}>当前版本</div>
            <div style={valueStyle}>
              {info ? `v${info.currentVersion}` : checking ? "检查中…" : "—"}
            </div>
          </div>
          <div>
            <div style={labelStyle}>最新版本</div>
            <div style={valueStyle}>{latest ? `v${latest}` : checking ? "检查中…" : "—"}</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
          {(info?.sources ?? []).map((source) => (
            <span
              key={source.name}
              title={source.ok ? `响应 ${source.ms ?? 0} ms` : source.error}
              style={{
                fontSize: 12,
                padding: "3px 10px",
                borderRadius: 10,
                border: `1px solid ${source.ok ? "var(--success)" : "var(--border)"}`,
                color: source.ok ? "var(--success)" : "var(--text-tertiary)",
                backgroundColor: source.ok ? "var(--success-bg)" : "var(--surface-subtle)",
              }}
            >
              {SOURCE_LABEL[source.name] ?? source.name} {source.ok ? "可用" : "不可用"}
            </span>
          ))}
        </div>

        <div
          style={{
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: 16,
            backgroundColor: "var(--surface-subtle)",
            marginBottom: 16,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
            {hasUpdate ? `发现新版本 v${latest}` : info?.ok ? "已是最新版本" : "更新日志"}
          </div>
          {cachedReady && (
            <div style={{ fontSize: 12, color: "var(--success)", marginBottom: 8 }}>
              安装包已缓存{cached?.size ? `（${formatSize(cached.size)}）` : ""}
              ，无需重新下载，点击下方按钮可直接安装。
            </div>
          )}
          {info?.changelog?.trim() ? (
            <div style={mdContainerStyle}>{renderMarkdown(info.changelog.trim())}</div>
          ) : (
            <div style={mdContainerStyle}>
              {checking ? "正在获取更新日志…" : "该版本未提供更新日志。"}
            </div>
          )}
        </div>

        {notice && (
          <p
            style={{
              margin: "0 0 12px",
              fontSize: 13,
              color:
                notice.type === "error"
                  ? "var(--danger)"
                  : notice.type === "ok"
                    ? "var(--success)"
                    : "var(--text-secondary)",
            }}
          >
            {notice.text}
          </p>
        )}

        {progress && (
          <div style={{ marginBottom: 12 }}>
            <div
              style={{
                height: 6,
                borderRadius: 3,
                backgroundColor: "var(--border-muted)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${Math.min(100, Math.max(0, progress.percent))}%`,
                  height: "100%",
                  backgroundColor: "var(--accent)",
                  transition: "width 0.2s",
                }}
              />
            </div>
            <div style={{ marginTop: 6, fontSize: 12, color: "var(--text-secondary)" }}>{progress.status}</div>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            className="btn-primary"
            onClick={handleInstall}
            disabled={!hasUpdate || checking || downloading || !info?.apkUrl}
            style={{ minHeight: 44 }}
          >
            {downloading
              ? "正在下载…"
              : hasUpdate
                ? cachedReady
                  ? `立即安装 v${latest}（已缓存）`
                  : `下载并安装 v${latest}`
                : "已是最新版本"}
          </button>
          <button onClick={check} disabled={checking || downloading} style={btnStyle}>
            {checking ? "检查中…" : "重新检查"}
          </button>
        </div>

        {info?.source && (
          <p style={{ margin: "12px 0 0", fontSize: 12, color: "var(--text-tertiary)" }}>
            本次信息来自 {SOURCE_LABEL[info.source] ?? info.source}
          </p>
        )}
      </section>
    </div>
  );
}

const cardStyle: CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: 24,
};

const labelStyle: CSSProperties = {
  fontSize: 12,
  color: "var(--text-tertiary)",
  marginBottom: 2,
};

const valueStyle: CSSProperties = {
  fontSize: 18,
  fontWeight: 600,
  color: "var(--text)",
};

const btnStyle: CSSProperties = {
  minHeight: 44,
  padding: "8px 20px",
  fontSize: 15,
  borderRadius: 6,
  border: "1px solid var(--border)",
  backgroundColor: "var(--surface)",
  color: "var(--text)",
  cursor: "pointer",
};

const mdContainerStyle: CSSProperties = {
  fontSize: 13,
  lineHeight: 1.7,
  color: "var(--text-secondary)",
  wordBreak: "break-word",
  maxHeight: 260,
  overflowY: "auto",
};

const mdParagraphStyle: CSSProperties = { margin: "0 0 8px" };

const mdListStyle: CSSProperties = {
  margin: "0 0 8px",
  paddingLeft: 20,
  display: "grid",
  gap: 4,
};

const mdListItemStyle: CSSProperties = { lineHeight: 1.6 };

const mdHeadingStyle: CSSProperties = {
  margin: "0 0 6px",
  fontWeight: 700,
  color: "var(--text)",
};

const mdQuoteStyle: CSSProperties = {
  margin: "0 0 8px",
  padding: "2px 0 2px 10px",
  borderLeft: "3px solid var(--border)",
  color: "var(--text-tertiary)",
};

const mdPreStyle: CSSProperties = {
  margin: "0 0 8px",
  padding: 12,
  borderRadius: 6,
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border-muted)",
  overflowX: "auto",
  fontSize: 12,
  lineHeight: 1.5,
};

const mdHrStyle: CSSProperties = {
  border: "none",
  borderTop: "1px solid var(--border-muted)",
  margin: "10px 0",
};

const inlineCodeStyle: CSSProperties = {
  padding: "1px 5px",
  borderRadius: 4,
  backgroundColor: "var(--border-muted)",
  fontSize: "0.92em",
};
