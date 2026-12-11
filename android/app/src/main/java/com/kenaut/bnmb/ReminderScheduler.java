package com.kenaut.bnmb;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * 练习提醒的本地调度：
 * - 智能提醒：每天固定时段检查，当天已练习则由 Receiver 跳过；
 * - 自选提醒：用户设置的多个 HH:mm，每天各提醒一次；
 * - 关闭：取消全部闹钟。
 * 闹钟使用 setAndAllowWhileIdle，无需精确闹钟权限，Doze 下也能送达。
 */
final class ReminderScheduler {

    static final String PREFS = "bnmb-reminders";
    static final String KEY_CONFIG = "config";
    static final String ACTION_REMIND = "com.kenaut.bnmb.action.REMIND";
    static final String EXTRA_KIND = "kind";
    static final String EXTRA_TIME = "time";
    static final String KIND_SMART = "smart";
    static final String KIND_CUSTOM = "custom";

    private static final int REQUEST_SMART = 4100;
    private static final int REQUEST_CUSTOM_BASE = 4200;
    private static final int MAX_CUSTOM_SLOTS = 8;
    private static final int DEFAULT_HOUR = 20;
    private static final int DEFAULT_MINUTE = 30;

    private ReminderScheduler() {
    }

    /** 保存网页下发的配置并重新安排闹钟 */
    static void apply(Context context, String json) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        if (json == null || json.trim().isEmpty()) {
            prefs.edit().remove(KEY_CONFIG).apply();
            cancelAll(context);
            return;
        }
        prefs.edit().putString(KEY_CONFIG, json).apply();
        rescheduleAll(context);
    }

    static String load(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString(KEY_CONFIG, null);
    }

    /** 读取已保存的配置；缺失或损坏时返回 null */
    static JSONObject parseConfig(String json) {
        if (json == null || json.trim().isEmpty()) return null;
        try {
            return new JSONObject(json);
        } catch (Exception e) {
            return null;
        }
    }

    /** 按已保存配置重新安排全部闹钟（重复调用是安全的） */
    static void rescheduleAll(Context context) {
        AlarmManager manager =
                (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return;
        cancelAll(context);

        JSONObject config = parseConfig(load(context));
        if (config == null) return;
        String mode = config.optString("mode", "off");

        if ("custom".equals(mode)) {
            JSONArray times = config.optJSONArray("times");
            if (times == null) return;
            int slot = 0;
            for (int i = 0; i < times.length() && slot < MAX_CUSTOM_SLOTS; i++) {
                String time = times.optString(i, "");
                if (!isValidTime(time)) continue;
                schedule(context, manager, REQUEST_CUSTOM_BASE + slot,
                        hourOf(time), minuteOf(time), KIND_CUSTOM, time);
                slot++;
            }
        } else if ("smart".equals(mode)) {
            String time = config.optString("smartTime", "20:30");
            boolean valid = isValidTime(time);
            schedule(context, manager, REQUEST_SMART,
                    valid ? hourOf(time) : DEFAULT_HOUR,
                    valid ? minuteOf(time) : DEFAULT_MINUTE,
                    KIND_SMART, "");
        }
    }

    /** 取消全部提醒闹钟 */
    static void cancelAll(Context context) {
        AlarmManager manager =
                (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return;
        manager.cancel(pendingIntent(context, REQUEST_SMART, KIND_SMART, ""));
        for (int slot = 0; slot < MAX_CUSTOM_SLOTS; slot++) {
            manager.cancel(pendingIntent(context, REQUEST_CUSTOM_BASE + slot, KIND_CUSTOM, ""));
        }
    }

    private static void schedule(Context context, AlarmManager manager, int requestCode,
                                 int hour, int minute, String kind, String time) {
        try {
            manager.setAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    nextTriggerAt(hour, minute),
                    pendingIntent(context, requestCode, kind, time));
        } catch (Exception ignored) {
            // 个别 ROM 限制后台闹钟时静默失败，应用内功能不受影响
        }
    }

    private static PendingIntent pendingIntent(Context context, int requestCode,
                                               String kind, String time) {
        Intent intent = new Intent(context, ReminderReceiver.class);
        intent.setAction(ACTION_REMIND);
        intent.putExtra(EXTRA_KIND, kind);
        intent.putExtra(EXTRA_TIME, time);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, requestCode, intent, flags);
    }

    /** 下一次触发时间：今天该时刻已过则顺延到明天 */
    private static long nextTriggerAt(int hour, int minute) {
        Calendar calendar = Calendar.getInstance();
        calendar.set(Calendar.HOUR_OF_DAY, hour);
        calendar.set(Calendar.MINUTE, minute);
        calendar.set(Calendar.SECOND, 0);
        calendar.set(Calendar.MILLISECOND, 0);
        if (calendar.getTimeInMillis() <= System.currentTimeMillis()) {
            calendar.add(Calendar.DAY_OF_MONTH, 1);
        }
        return calendar.getTimeInMillis();
    }

    private static boolean isValidTime(String time) {
        return time != null && time.matches("([01]\\d|2[0-3]):[0-5]\\d");
    }

    private static int hourOf(String time) {
        return Integer.parseInt(time.substring(0, 2));
    }

    private static int minuteOf(String time) {
        return Integer.parseInt(time.substring(3, 5));
    }
}
