import { useEffect, useState } from "react";
import { loadProgress } from "../storage/persistence";
import { toLocalDate } from "../training/streak";
import {
  loadReminderConfig,
  MAX_REMINDER_TIMES,
  previewReminder,
  REMINDER_MODE_LABELS,
  saveReminderConfig,
  type ReminderConfig,
  type ReminderMode,
} from "../notifications/config";
import {
  getNotificationPermission,
  openNotificationSettings,
  requestNotificationPermission,
  sendTestReminder,
  syncReminderToNative,
  type NotificationPermissionState,
} from "../notifications/native";
import { loadUpdateConfig, saveUpdateConfig } from "../update/config";
import { syncUpdatePrefs } from "../update/native";

const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: 20,
};

const sectionTitleStyle: React.CSSProperties = { margin: "0 0 4px", fontSize: 18 };
const sectionDescStyle: React.CSSProperties = {
  margin: "0 0 16px",
  fontSize: 13,
  color: "var(--text-secondary)",
  lineHeight: 1.6,
};

const MODE_INFO: Record<ReminderMode, { desc: string; badge?: string }> = {
  smart: {
    desc: "根据你的连胜情况，在晚上自动挑选合适的时间提醒；当天已练习则不会打扰。",
    badge: "推荐",
  },
  custom: {
    desc: "自己设置提醒时间，可以添加多个，按你喜欢的节奏来。",
  },
  off: {
    desc: "关闭所有练习提醒，不再发送任何通知。",
  },
};

const MODE_ORDER: ReminderMode[] = ["smart", "custom", "off"];

/** 新增时间时优先填入的候选时刻，避免和已有时间重复 */
const CANDIDATE_TIMES = ["08:00", "12:30", "20:30", "22:00", "07:30", "19:00"];

export default function NotificationSettings() {
  const [config, setConfig] = useState<ReminderConfig>(() => loadReminderConfig());
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission(),
  );
  const [progress] = useState(() => loadProgress());
  const [testSent, setTestSent] = useState(false);
  /** 发现新版本时的系统通知开关（默认开启，关掉不影响应用内提示） */
  const [updateNotify, setUpdateNotify] = useState(() => loadUpdateConfig().notify);

  const today = toLocalDate(Date.now());
  const preview = previewReminder(config, progress.streak, today);
  const nativeAvailable = permission !== "unsupported";

  /** 首次进入且未授权时自动弹一次系统授权框（不打扰已授权用户） */
  useEffect(() => {
    if (getNotificationPermission() !== "denied") return;
    if (loadReminderConfig().mode === "off") return;
    requestNotificationPermission();
    const timer = setTimeout(() => setPermission(getNotificationPermission()), 1600);
    return () => clearTimeout(timer);
  }, []);

  /** 从系统通知设置返回后刷新权限状态 */
  useEffect(() => {
    const refresh = () => setPermission(getNotificationPermission());
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  /** 启动时把当前配置同步给原生，确保默认智能提醒立即生效 */
  useEffect(() => {
    syncReminderToNative(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function apply(next: ReminderConfig) {
    setConfig(next);
    saveReminderConfig(next);
    syncReminderToNative(next);
    if (next.mode !== "off" && nativeAvailable && permission !== "granted") {
      requestNotificationPermission();
      setTimeout(() => setPermission(getNotificationPermission()), 1600);
    }
  }

  function pickMode(mode: ReminderMode) {
    apply({ mode, times: config.times });
  }

  /** 更新推送：保存偏好并同步给原生（关闭后后台仍会检查，只是不弹系统通知） */
  function toggleUpdateNotify(next: boolean) {
    setUpdateNotify(next);
    const updateConfig = { ...loadUpdateConfig(), notify: next };
    saveUpdateConfig(updateConfig);
    syncUpdatePrefs(updateConfig);
    if (next && nativeAvailable && permission !== "granted") {
      requestNotificationPermission();
      setTimeout(() => setPermission(getNotificationPermission()), 1600);
    }
  }

  function updateTime(index: number, value: string) {
    if (!value) return;
    const times = config.times.map((t, i) => (i === index ? value : t));
    apply({ ...config, times });
  }

  function addTime() {
    if (config.times.length >= MAX_REMINDER_TIMES) return;
    const candidate =
      CANDIDATE_TIMES.find((t) => !config.times.includes(t)) ??
      config.times[config.times.length - 1] ??
      "20:30";
    apply({ mode: "custom", times: [...config.times, candidate] });
  }

  function removeTime(index: number) {
    if (config.times.length <= 1) return;
    apply({ ...config, times: config.times.filter((_, i) => i !== index) });
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section style={cardStyle}>
        <h2 style={sectionTitleStyle}>提醒方式</h2>
        <p style={sectionDescStyle}>默认开启智能提醒，随时可以切换或关闭。</p>
        <div style={{ display: "grid", gap: 10 }}>
          {MODE_ORDER.map((mode) => {
            const active = config.mode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => pickMode(mode)}
                aria-pressed={active}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 12,
                  textAlign: "left",
                  cursor: "pointer",
                  backgroundColor: active ? "var(--accent-bg)" : "var(--surface)",
                  border: active ? "2px solid var(--accent)" : "1px solid var(--border)",
                  borderRadius: 10,
                  padding: "14px 16px",
                  color: "var(--text)",
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 18,
                    height: 18,
                    marginTop: 2,
                    borderRadius: "50%",
                    border: active ? "5px solid var(--accent)" : "2px solid var(--border)",
                    flexShrink: 0,
                    boxSizing: "border-box",
                    backgroundColor: active ? "var(--surface)" : "transparent",
                  }}
                />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>
                      {REMINDER_MODE_LABELS[mode]}
                    </span>
                    {MODE_INFO[mode].badge && (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: "var(--accent)",
                          border: "1px solid var(--accent)",
                          borderRadius: 999,
                          padding: "0 8px",
                        }}
                      >
                        {MODE_INFO[mode].badge}
                      </span>
                    )}
                  </span>
                  <span
                    style={{
                      display: "block",
                      marginTop: 4,
                      fontSize: 13,
                      color: "var(--text-secondary)",
                      lineHeight: 1.5,
                    }}
                  >
                    {MODE_INFO[mode].desc}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section style={cardStyle}>
        <h2 style={sectionTitleStyle}>更新推送</h2>
        <p style={sectionDescStyle}>
          后台发现新版本时发送系统通知，点开即可直接更新；关闭后仍会在设置页标记「发现新版本」。
        </p>
        <button
          type="button"
          onClick={() => toggleUpdateNotify(!updateNotify)}
          aria-pressed={updateNotify}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            width: "100%",
            minHeight: 48,
            padding: "10px 14px",
            border: "1px solid var(--border)",
            borderRadius: 10,
            backgroundColor: "var(--surface)",
            color: "var(--text)",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          <span style={{ display: "grid", gap: 2 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>更新推送通知</span>
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              {updateNotify ? "已开启，发现新版本会通知你" : "已关闭，不再发送更新通知"}
            </span>
          </span>
          <span
            aria-hidden
            style={{
              width: 46,
              height: 26,
              flexShrink: 0,
              borderRadius: 999,
              padding: 3,
              boxSizing: "border-box",
              backgroundColor: updateNotify ? "var(--accent)" : "var(--border)",
              transition: "background-color 160ms var(--ease-out)",
            }}
          >
            <span
              style={{
                display: "block",
                width: 20,
                height: 20,
                borderRadius: "50%",
                backgroundColor: "#fff",
                transform: updateNotify ? "translateX(20px)" : "translateX(0)",
                transition: "transform 160ms var(--ease-spring)",
              }}
            />
          </span>
        </button>
      </section>

      {config.mode === "custom" && (
        <section style={cardStyle}>
          <h2 style={sectionTitleStyle}>提醒时间</h2>
          <p style={sectionDescStyle}>
            可添加多个时间，每天按这些时刻提醒；最多 {MAX_REMINDER_TIMES} 个。
          </p>
          <div style={{ display: "grid", gap: 10 }}>
            {config.times.map((time, index) => (
              <div
                key={`${time}-${index}`}
                style={{ display: "flex", alignItems: "center", gap: 10 }}
              >
                <input
                  type="time"
                  value={time}
                  onChange={(e) => updateTime(index, e.target.value)}
                  aria-label={`提醒时间 ${index + 1}`}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: "8px 12px",
                    fontSize: 16,
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    backgroundColor: "var(--surface)",
                    color: "var(--text)",
                  }}
                />
                <button
                  type="button"
                  onClick={() => removeTime(index)}
                  disabled={config.times.length <= 1}
                  aria-label={`删除提醒时间 ${time}`}
                  style={{
                    width: 40,
                    height: 40,
                    flexShrink: 0,
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    background: "none",
                    color: config.times.length <= 1 ? "var(--text-tertiary)" : "var(--danger)",
                    cursor: config.times.length <= 1 ? "default" : "pointer",
                    fontSize: 18,
                  }}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={addTime}
              disabled={config.times.length >= MAX_REMINDER_TIMES}
              style={{
                minHeight: 44,
                borderRadius: 8,
                border: "1px dashed var(--border)",
                background: "none",
                color:
                  config.times.length >= MAX_REMINDER_TIMES
                    ? "var(--text-tertiary)"
                    : "var(--accent)",
                fontSize: 14,
                cursor:
                  config.times.length >= MAX_REMINDER_TIMES ? "default" : "pointer",
              }}
            >
              + 添加提醒时间
            </button>
          </div>
        </section>
      )}

      <section style={cardStyle}>
        <h2 style={sectionTitleStyle}>通知权限</h2>
        {permission === "granted" && (
          <p style={{ margin: 0, fontSize: 14, color: "var(--success)" }}>
            ✓ 已获得通知权限，提醒可以正常送达。
          </p>
        )}
        {permission === "unsupported" && (
          <p style={{ ...sectionDescStyle, margin: 0 }}>
            当前为网页预览，无法发送系统通知；安装安卓 APK 后提醒才会生效。
          </p>
        )}
        {permission === "denied" && (
          <>
            <p style={{ ...sectionDescStyle, margin: "0 0 12px" }}>
              通知权限未开启，提醒无法送达。请在系统弹窗中允许，或前往系统设置手动开启。
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => {
                  requestNotificationPermission();
                  setTimeout(() => setPermission(getNotificationPermission()), 1600);
                }}
                style={{
                  minHeight: 40,
                  padding: "0 16px",
                  border: "none",
                  borderRadius: 8,
                  backgroundColor: "var(--accent)",
                  color: "#fff",
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                开启通知
              </button>
              <button
                type="button"
                onClick={openNotificationSettings}
                style={{
                  minHeight: 40,
                  padding: "0 16px",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  background: "none",
                  color: "var(--text)",
                  fontSize: 14,
                  cursor: "pointer",
                }}
              >
                打开系统设置
              </button>
            </div>
          </>
        )}
      </section>

      <section style={cardStyle}>
        <h2 style={sectionTitleStyle}>文案预览</h2>
        <p style={sectionDescStyle}>
          每天的提醒文案会随机变化，这里展示今天可能出现的样子。
        </p>
        {preview ? (
          <div
            style={{
              display: "flex",
              gap: 12,
              alignItems: "flex-start",
              backgroundColor: "var(--surface-subtle)",
              border: "1px solid var(--border-muted)",
              borderRadius: 12,
              padding: "14px 16px",
            }}
          >
            <span
              aria-hidden
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                backgroundColor: "var(--accent-bg)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 20,
                flexShrink: 0,
              }}
            >
              {config.mode === "custom" ? "⏰" : progress.streak.current > 0 ? "🔥" : "🌱"}
            </span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 11, color: "var(--text-tertiary)" }}>
                变にまび · 现在
              </span>
              <span style={{ display: "block", fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                {preview.title}
              </span>
              <span
                style={{
                  display: "block",
                  fontSize: 13,
                  color: "var(--text-secondary)",
                  lineHeight: 1.5,
                  marginTop: 2,
                }}
              >
                {preview.body}
              </span>
            </span>
          </div>
        ) : (
          <p style={{ ...sectionDescStyle, margin: 0 }}>提醒已关闭，不会再收到通知。</p>
        )}

        {nativeAvailable && permission === "granted" && config.mode !== "off" && (
          <button
            type="button"
            onClick={() => {
              const ok = sendTestReminder();
              setTestSent(ok);
              if (ok) setTimeout(() => setTestSent(false), 2000);
            }}
            style={{
              marginTop: 14,
              minHeight: 40,
              padding: "0 16px",
              border: "1px solid var(--border)",
              borderRadius: 8,
              background: "none",
              color: "var(--text)",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            {testSent ? "已发送，去通知栏看看～" : "发送一条测试通知"}
          </button>
        )}
      </section>
    </div>
  );
}
