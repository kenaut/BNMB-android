import { memo, useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AccountProvider, useAccount } from "./account/AccountProvider";
import { AuthProvider } from "./auth/AuthProvider";
import AccountChooser from "./components/AccountChooser";
import ClassifyTraining from "./components/ClassifyTraining";
import FriendsPage from "./components/FriendsPage";
import LearnScreen from "./components/LearnScreen";
import LeaderboardPage from "./components/LeaderboardPage";
import SettingsScreen, { ModeSelectModal } from "./components/SettingsScreen";
import SyncConflictModal from "./components/SyncConflictModal";
import Training, { type PracticeActivity } from "./training/Training";
import UpdateScreen from "./components/UpdateScreen";
import VerbTable from "./components/VerbTable";
import { loadProgress, PROGRESS_CHANGED_EVENT, saveProgress } from "./storage/persistence";
import { syncReminderToNative } from "./notifications/native";
import type { PracticeMode } from "./storage/progress";
import { SyncProvider } from "./sync/SyncProvider";
import { useAppFont } from "./theme/useAppFont";
import { useTheme } from "./theme/useTheme";

type Tab = "home" | "learn" | "classify" | "table" | "leaderboard" | "friends" | "settings";

// 各标签页保持挂载后，缓存组件实例：切换标签时未变化的页面不再重复渲染
const MemoTraining = memo(Training);
const MemoLearnScreen = memo(LearnScreen);
const MemoClassifyTraining = memo(ClassifyTraining);
const MemoVerbTable = memo(VerbTable);
const MemoLeaderboardPage = memo(LeaderboardPage);
const MemoFriendsPage = memo(FriendsPage);
const MemoSettingsScreen = memo(SettingsScreen);

/** 应用根：登录状态 → 账户模式 → 云同步（本地模式不触发同步） */
export default function App() {
  return (
    <AuthProvider>
      <AccountProvider>
        <SyncProvider>
          <AppGate />
        </SyncProvider>
      </AccountProvider>
    </AuthProvider>
  );
}

/** 首次进入门禁：加载中 / 账户选择页 / 主界面 */
function AppGate() {
  const { entry } = useAccount();
  if (entry === "loading") {
    return (
      <main className="app-shell">
        <p style={{ fontSize: 14, color: "var(--text-secondary)" }}>正在检查账户状态…</p>
      </main>
    );
  }
  if (entry === "chooser") return <AccountChooser />;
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
  const openTab = useCallback(
    (next: Tab) => {
      if (immersive) return;
      setVisited((prev) => (prev.has(next) ? prev : new Set(prev).add(next)));
      setTab(next);
      setSettingsPage("root");
      setMoreOpen(false);
    },
    [immersive],
  );

  /** 信息卡上的「重新登录」跳到设置页 */
  const openSettings = useCallback(() => openTab("settings"), [openTab]);

  const backToSettings = useCallback(() => setSettingsPage("root"), []);
  const openUpdate = useCallback(() => setSettingsPage("update"), []);

  const chooseMode = (m: PracticeMode) => {
    saveProgress({ ...loadProgress(), practiceMode: m });
    setMode(m);
  };

  const moreActive = tab === "leaderboard" || tab === "friends";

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
                : `${mode === "free" ? "自由模式" : "闯关模式"} · 计分训练`}
        </p>
      )}
      {!immersive && <p className="subtitle">天天变，烦不烦？</p>}

      <div>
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
            <MemoLearnScreen active={tab === "learn"} />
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
                onOpenUpdate={openUpdate}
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
  { tab: "table", label: "查询", icon: "search" },
  { tab: "settings", label: "设置", icon: "settings" },
] as const;

/** 「更多」下拉里的页面 */
const MORE_ITEMS: readonly { tab: Tab; label: string; desc: string }[] = [
  { tab: "leaderboard", label: "排行榜", desc: "XP 与连胜排名" },
  { tab: "friends", label: "好友", desc: "关注、粉丝与互相关注" },
] as const;

type NavIconName = "home" | "learn" | "classify" | "search" | "settings" | "more";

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
