import { useState } from "react";
import { AccountProvider, useAccount } from "./account/AccountProvider";
import { AuthProvider } from "./auth/AuthProvider";
import AccountBadge from "./components/AccountBadge";
import AccountChooser from "./components/AccountChooser";
import LearnScreen from "./components/LearnScreen";
import SettingsScreen, { ModeSelectModal } from "./components/SettingsScreen";
import UpdateScreen from "./components/UpdateScreen";
import SyncConflictModal from "./components/SyncConflictModal";
import Training from "./training/Training";
import VerbTable from "./components/VerbTable";
import { loadProgress, saveProgress } from "./storage/persistence";
import type { PracticeMode } from "./storage/progress";
import { SyncProvider } from "./sync/SyncProvider";
import { useTheme } from "./theme/useTheme";

type Tab = "home" | "learn" | "table" | "settings";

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
  // 设置页内部的二级页面：版本更新（安卓专属）
  const [settingsPage, setSettingsPage] = useState<"root" | "update">("root");
  // undefined = 用户尚未选择练习模式 → 首次打开弹窗询问
  const [mode, setMode] = useState<PracticeMode | undefined>(
    () => loadProgress().practiceMode,
  );
  const theme = useTheme();

  const chooseMode = (m: PracticeMode) => {
    saveProgress({ ...loadProgress(), practiceMode: m });
    setMode(m);
  };

  // 切换主标签时回到设置首页，避免下次进入设置仍停留在版本更新页
  const openTab = (next: Tab) => {
    setTab(next);
    setSettingsPage("root");
  };

  return (
    <main className="app-shell">
      <h1 style={{ marginBottom: 4 }}>变にまび</h1>
      <p className="subtitle">天天变，烦不烦？</p>

      <div style={{ marginBottom: 16 }}>
        <AccountBadge onOpenSettings={() => openTab("settings")} />
      </div>

      <nav className="tabs" aria-label="主导航">
        <TabButton active={tab === "home"} onClick={() => openTab("home")}>
          主页
        </TabButton>
        <TabButton active={tab === "learn"} onClick={() => openTab("learn")}>
          学习
        </TabButton>
        <TabButton active={tab === "table"} onClick={() => openTab("table")}>
          查词
        </TabButton>
        <TabButton active={tab === "settings"} onClick={() => openTab("settings")}>
          设置
        </TabButton>
      </nav>

      <div key={tab} className="fade-slide-in">
        {tab === "home" && <Training />}
        {tab === "learn" && <LearnScreen />}
        {tab === "table" && <VerbTable />}
        {tab === "settings" &&
          (settingsPage === "update" ? (
            <UpdateScreen onBack={() => setSettingsPage("root")} />
          ) : (
            <SettingsScreen
              themeMode={theme.mode}
              onThemeChange={theme.changeTheme}
              onOpenUpdate={() => setSettingsPage("update")}
            />
          ))}
      </div>

      {tab === "home" && mode === undefined && <ModeSelectModal onChoose={chooseMode} />}
      <SyncConflictModal />
    </main>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      onClick={onClick}
      className={active ? "tab-button tab-button-active" : "tab-button"}
      aria-pressed={active}
    >
      {children}
    </button>
  );
}
