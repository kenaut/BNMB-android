import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccountProvider, useAccount } from "./account/AccountProvider";
import { AuthProvider } from "./auth/AuthProvider";
import AccountChooser from "./components/AccountChooser";
import AccountSyncScreen from "./components/AccountSyncScreen";
import ClassifyTraining from "./components/ClassifyTraining";
import FriendsPage from "./components/FriendsPage";
import GrammarTraining from "./components/GrammarTraining";
import LearnHub from "./components/LearnHub";
import LeaderboardPage from "./components/LeaderboardPage";
import SettingsScreen, { ModeSelectModal } from "./components/SettingsScreen";
import ShopPage from "./components/ShopPage";
import SyncConflictModal from "./components/SyncConflictModal";
import UpdatePromptModal from "./components/UpdatePromptModal";
import Training, { type PracticeActivity } from "./training/Training";
import UpdateScreen from "./components/UpdateScreen";
import VerbTable from "./components/VerbTable";
import { EconomyProvider } from "./economy/EconomyProvider";
import { loadProgress, PROGRESS_CHANGED_EVENT, saveProgress } from "./storage/persistence";
import { syncReminderToNative } from "./notifications/native";
import type { PracticeMode } from "./storage/progress";
import { SyncProvider, useSync } from "./sync/SyncProvider";
import { useAppFont } from "./theme/useAppFont";
import { useGlass } from "./theme/useGlass";
import { useTheme } from "./theme/useTheme";
import { installCachedUpdate } from "./update/native";
import { useUpdateWatcher } from "./update/useUpdateWatcher";

type Tab =
  | "home"
  | "learn"
  | "classify"
  | "grammar"
  | "table"
  | "leaderboard"
  | "friends"
  | "shop"
  | "settings";

/** 标签页切换时淡出 / 淡入的时长（毫秒） */
const TAB_FADE_MS = 140;
/** 新页面从左侧滑入的时长（毫秒，需与 CSS 动画一致） */
const TAB_SLIDE_MS = 280;

// 各标签页保持挂载后，缓存组件实例：切换标签时未变化的页面不再重复渲染
const MemoTraining = memo(Training);
const MemoLearnHub = memo(LearnHub);
const MemoClassifyTraining = memo(ClassifyTraining);
const MemoGrammarTraining = memo(GrammarTraining);
const MemoVerbTable = memo(VerbTable);
const MemoLeaderboardPage = memo(LeaderboardPage);
const MemoFriendsPage = memo(FriendsPage);
const MemoShopPage = memo(ShopPage);
const MemoSettingsScreen = memo(SettingsScreen);

/** 应用根：登录状态 → 账户模式 → 云同步 → にま币经济（本地模式不触发同步） */
export default function App() {
  return (
    <AuthProvider>
      <AccountProvider>
        <SyncProvider>
          <EconomyProvider>
            <AppGate />
          </EconomyProvider>
        </SyncProvider>
      </AccountProvider>
    </AuthProvider>
  );
}

/** 首次进入门禁：加载中 / 账户选择页 / 登录后首次同步 / 主界面 */
function AppGate() {
  const { entry, type } = useAccount();
  const { initialSyncDone } = useSync();
  // 同步失败或离线时允许用户先进入主界面（本机数据仍可用）
  const [skipSync, setSkipSync] = useState(false);
  // 进入云端模式后加载页至少展示 600ms，避免同步瞬间完成时闪一下就跳走
  const [gateHeldLongEnough, setGateHeldLongEnough] = useState(true);

  useEffect(() => {
    if (type !== "cloud") return;
    setGateHeldLongEnough(false);
    const timer = window.setTimeout(() => setGateHeldLongEnough(true), 600);
    return () => window.clearTimeout(timer);
  }, [type]);

  if (entry === "loading") {
    return (
      <main className="app-shell">
        <p style={{ fontSize: 14, color: "var(--text-secondary)" }}>正在检查账户状态…</p>
      </main>
    );
  }
  if (entry === "chooser") return <AccountChooser />;
  // 云端账户登录后先完成首次同步（或处理冲突）再进入主界面
  if (type === "cloud" && !skipSync && (!initialSyncDone || !gateHeldLongEnough)) {
    return (
      <>
        <AccountSyncScreen onSkip={() => setSkipSync(true)} />
        <SyncConflictModal />
      </>
    );
  }
  return <AppShell />;
}

function AppShell() {
  const [tab, setTab] = useState<Tab>("home");
  // 已访问过的标签页保持挂载（keep-alive），避免切换时卸载重渲染造成卡顿
  const [visited, setVisited] = useState<ReadonlySet<Tab>>(() => new Set<Tab>(["home"]));
  // 设置页内部的二级页面：版本更新（安卓专属）
  const [settingsPage, setSettingsPage] = useState<"root" | "update">("root");
  // 「更多」菜单展开状态
  const [moreOpen, setMoreOpen] = useState(false);
  // undefined = 用户尚未选择练习模式 → 首次打开弹窗询问
  const [mode, setMode] = useState<PracticeMode | undefined>(
    () => loadProgress().practiceMode,
  );
  // 练习进行中：隐藏站点标题、账户信息与底部导航，题目区占满视口
  const [immersive, setImmersive] = useState(false);
  // 全屏练习时的活动类型，用于标题下方展示模式信息
  const [activity, setActivity] = useState<PracticeActivity>("scored");
  const theme = useTheme();
  const appFont = useAppFont();
  const glass = useGlass();
  /** 后台更新检查：发现新版本时提供弹窗与设置入口标记 */
  const updateWatcher = useUpdateWatcher();
  /** 标签切换时的淡出 / 淡入过渡（旧页面淡出，新页面从左侧滑入） */
  const [fading, setFading] = useState(false);
  /** 新页面入场动画开关：切换完成后重新触发从左侧滑入 */
  const [entering, setEntering] = useState(false);
  const tabRef = useRef<Tab>("home");
  tabRef.current = tab;
  const immersiveRef = useRef(immersive);
  immersiveRef.current = immersive;
  const fadingRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  /** 切换标签时设置页要停留的二级页面（从更新弹窗直达更新页） */
  const targetSettingsPageRef = useRef<"root" | "update">("root");

  useEffect(
    () => () => {
      if (fadeTimerRef.current !== null) window.clearTimeout(fadeTimerRef.current);
    },
    [],
  );

  // 通知与提醒：启动时同步一次配置；学习进度变化 / 回到前台时同步最新连胜状态
  useEffect(() => {
    syncReminderToNative();
    const sync = () => syncReminderToNative();
    window.addEventListener(PROGRESS_CHANGED_EVENT, sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, sync);
      window.removeEventListener("focus", sync);
    };
  }, []);

  const handleImmersiveChange = useCallback(
    (value: boolean, nextActivity: PracticeActivity = "scored") => {
      setImmersive(value);
      if (value) setActivity(nextActivity);
    },
    [],
  );

  // 切换主标签时回到设置首页，避免下次进入设置仍停留在版本更新页
  const openTab = useCallback((next: Tab, settingsPageTarget: "root" | "update" = "root") => {
    if (immersiveRef.current) return;
    // 已在当前标签：仅收起「更多」菜单并切到目标二级页，不重复播放切换动画
    if (tabRef.current === next) {
      setMoreOpen(false);
      setSettingsPage(settingsPageTarget);
      return;
    }
    if (fadingRef.current) return;
    fadingRef.current = true;
    targetSettingsPageRef.current = settingsPageTarget;
    setFading(true);
    setEntering(false);
    setMoreOpen(false);
    // 先淡出旧页面，再切换标签并用「从左侧滑入」动画呈现新页面
    fadeTimerRef.current = window.setTimeout(() => {
      fadeTimerRef.current = null;
      setVisited((prev) => (prev.has(next) ? prev : new Set(prev).add(next)));
      setTab(next);
      setSettingsPage(targetSettingsPageRef.current);
      fadingRef.current = false;
      setFading(false);
      setEntering(true);
      fadeTimerRef.current = window.setTimeout(() => {
        fadeTimerRef.current = null;
        setEntering(false);
      }, TAB_SLIDE_MS);
    }, TAB_FADE_MS);
  }, []);

  /** 信息卡上的「重新登录」跳到设置页 */
  const openSettings = useCallback(() => openTab("settings"), [openTab]);

  const backToSettings = useCallback(() => setSettingsPage("root"), []);
  const openUpdate = useCallback(() => setSettingsPage("update"), []);

  /** 更新弹窗 / 通知入口：直达「版本更新」页 */
  const openUpdatePage = useCallback(() => {
    if (immersiveRef.current) return;
    if (tabRef.current === "settings") {
      setSettingsPage("update");
      return;
    }
    openTab("settings", "update");
  }, [openTab]);

  /** 弹窗「立即更新」：已缓存则直接拉起安装器，否则打开更新页下载 */
  const installFromPrompt = useCallback(() => {
    if (updateWatcher.prompt?.cached && installCachedUpdate()) return;
    openUpdatePage();
  }, [updateWatcher.prompt, openUpdatePage]);

  const chooseMode = (m: PracticeMode) => {
    saveProgress({ ...loadProgress(), practiceMode: m });
    setMode(m);
  };

  const moreActive =
    tab === "leaderboard" || tab === "friends" || tab === "shop" || tab === "settings";

  return (
    <main className={immersive ? "app-shell app-shell-immersive" : "app-shell"}>
      {/* 练习全屏时保留标题，仅隐藏副标题与底部导航 */}
      <h1 style={immersive ? { fontSize: 22, margin: 0 } : { marginBottom: 4 }}>
        变にまび
      </h1>
      {immersive && (
        <p style={{ margin: "6px 0 14px", fontSize: 13, color: "var(--text-secondary)" }}>
          {activity === "wrong"
            ? "错题练习 · 不计分"
            : activity === "free"
              ? "自由练习 · 不计分"
              : activity === "classify"
                ? "形辩训练 · 计分训练（XP 50%）"
                : activity === "grammar"
                  ? "活用训练 · 计分训练"
                  : `${mode === "free" ? "自由模式" : "闯关模式"} · 计分训练`}
        </p>
      )}
      {!immersive && <p className="subtitle">天天变，烦不烦？</p>}

      {/* 页面容器：切换标签时旧页面淡出，新页面从左侧滑入，内容仍保持挂载 */}
      <div
        className={entering ? "page-slide-in" : undefined}
        style={{
          opacity: fading ? 0 : 1,
          transition: `opacity ${TAB_FADE_MS}ms var(--ease-out)`,
        }}
      >
        {visited.has("home") && (
          <TabPanel active={tab === "home"}>
            <MemoTraining
              active={tab === "home"}
              onImmersiveChange={handleImmersiveChange}
              onOpenSettings={openSettings}
            />
          </TabPanel>
        )}
        {visited.has("learn") && (
          <TabPanel active={tab === "learn"}>
            <MemoLearnHub active={tab === "learn"} />
          </TabPanel>
        )}
        {visited.has("classify") && (
          <TabPanel active={tab === "classify"}>
            <MemoClassifyTraining
              active={tab === "classify"}
              onImmersiveChange={handleImmersiveChange}
            />
          </TabPanel>
        )}
        {visited.has("grammar") && (
          <TabPanel active={tab === "grammar"}>
            <MemoGrammarTraining
              active={tab === "grammar"}
              onImmersiveChange={handleImmersiveChange}
            />
          </TabPanel>
        )}
        {visited.has("table") && (
          <TabPanel active={tab === "table"}>
            <MemoVerbTable />
          </TabPanel>
        )}
        {visited.has("leaderboard") && (
          <TabPanel active={tab === "leaderboard"}>
            <MemoLeaderboardPage />
          </TabPanel>
        )}
        {visited.has("friends") && (
          <TabPanel active={tab === "friends"}>
            <MemoFriendsPage />
          </TabPanel>
        )}
        {visited.has("shop") && (
          <TabPanel active={tab === "shop"}>
            <MemoShopPage />
          </TabPanel>
        )}
        {visited.has("settings") && (
          <TabPanel active={tab === "settings"}>
            {settingsPage === "update" ? (
              <UpdateScreen onBack={backToSettings} />
            ) : (
              <MemoSettingsScreen
                themeMode={theme.mode}
                onThemeChange={theme.changeTheme}
                appFont={appFont.font}
                onFontChange={appFont.changeFont}
                glassEnabled={glass.glass}
                onGlassChange={glass.changeGlass}
                onOpenUpdate={openUpdate}
                updateAvailable={updateWatcher.available?.latestVersion ?? null}
              />
            )}
          </TabPanel>
        )}
      </div>

      {!immersive && moreOpen && (
        <>
          <div className="bottom-nav-backdrop" onClick={() => setMoreOpen(false)} />
          <div className="bottom-nav-more-menu" role="menu" aria-label="更多页面">
            {MORE_ITEMS.map((item) => (
              <button
                key={item.tab}
                role="menuitem"
                className="bottom-nav-more-item"
                onClick={() => openTab(item.tab)}
              >
                <span className="bottom-nav-more-title">{item.label}</span>
                <span className="bottom-nav-more-desc">{item.desc}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {!immersive && (
        <nav className="bottom-nav" aria-label="主导航">
          {BOTTOM_NAV.map((item) => (
            <button
              key={item.tab}
              className={
                tab === item.tab ? "bottom-nav-button bottom-nav-active" : "bottom-nav-button"
              }
              onClick={() => openTab(item.tab)}
              aria-current={tab === item.tab ? "page" : undefined}
            >
              <NavIcon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
          <button
            className={
              moreActive ? "bottom-nav-button bottom-nav-active" : "bottom-nav-button"
            }
            onClick={() => setMoreOpen((v) => !v)}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
          >
            <NavIcon name="more" />
            <span>更多</span>
          </button>
        </nav>
      )}

      {mode === undefined && <ModeSelectModal onChoose={chooseMode} />}
      <SyncConflictModal />
      {updateWatcher.prompt && (
        <UpdatePromptModal
          update={updateWatcher.prompt}
          onInstall={() => {
            updateWatcher.dismissPrompt(false);
            installFromPrompt();
          }}
          onLater={() => updateWatcher.dismissPrompt(false)}
          onOpenDetails={() => {
            updateWatcher.dismissPrompt(false);
            openUpdatePage();
          }}
          onIgnore={() => updateWatcher.dismissPrompt(true)}
        />
      )}
    </main>
  );
}

/** 标签页面板：首次访问后保持挂载，仅用 display 控制显隐，避免反复卸载重渲染 */
function TabPanel({ active, children }: { active: boolean; children: ReactNode }) {
  return <div style={{ display: active ? "block" : "none" }}>{children}</div>;
}

/** 底部导航主入口（高频页面直接放底部，其余归入「更多」） */
const BOTTOM_NAV: readonly { tab: Tab; label: string; icon: NavIconName }[] = [
  { tab: "home", label: "首页", icon: "home" },
  { tab: "learn", label: "学习", icon: "learn" },
  { tab: "classify", label: "形辩", icon: "classify" },
  { tab: "grammar", label: "活用", icon: "grammar" },
  { tab: "table", label: "查询", icon: "search" },
] as const;

/** 「更多」下拉里的页面 */
const MORE_ITEMS: readonly { tab: Tab; label: string; desc: string }[] = [
  { tab: "leaderboard", label: "排行榜", desc: "XP 与连胜排名" },
  { tab: "friends", label: "好友", desc: "关注、粉丝与互相关注" },
  { tab: "shop", label: "商城", desc: "にま币兑换与补签卡" },
  { tab: "settings", label: "设置", desc: "偏好、提醒与版本更新" },
] as const;

type NavIconName = "home" | "learn" | "classify" | "grammar" | "search" | "settings" | "more";

/** 简约线性图标（跟随 currentColor，适配深浅色主题） */
function NavIcon({ name }: { name: NavIconName }) {
  const props = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "home":
      return (
        <svg {...props}>
          <path d="M3 10.8 12 3l9 7.8" />
          <path d="M5.5 9.8V21h13V9.8" />
        </svg>
      );
    case "learn":
      return (
        <svg {...props}>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z" />
          <path d="M4 20.5v-15" />
        </svg>
      );
    case "classify":
      return (
        <svg {...props}>
          <rect x="3.5" y="4" width="7" height="7" rx="1.6" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
          <path d="M14 6.5h6.5M14 11h4.5M14 16h6.5M14 20.5h4.5" />
        </svg>
      );
    case "grammar":
      return (
        <svg {...props}>
          <path d="M6 3.5h8.5L19 7.5V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" />
          <path d="M14 3.5V8h4.5" />
          <path d="M8.5 12h7M8.5 15.5h5" />
        </svg>
      );
    case "search":
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        </svg>
      );
    case "settings":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" />
        </svg>
      );
    case "more":
      return (
        <svg {...props}>
          <circle cx="5" cy="12" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="19" cy="12" r="1.3" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}
