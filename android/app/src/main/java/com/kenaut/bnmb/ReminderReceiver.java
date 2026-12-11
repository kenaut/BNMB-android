package com.kenaut.bnmb;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Random;

/**
 * 到点触发练习提醒。智能提醒会先检查今天是否已经练习：
 * 已练习则跳过本次（不打扰），并把闹钟排到明天。
 */
public class ReminderReceiver extends BroadcastReceiver {

    private static final String CHANNEL_ID = "bnmb_reminders";
    private static final String CHANNEL_NAME = "练习提醒";
    private static final int NOTIFICATION_ID = 7301;

    /** 智能提醒：连胜即将中断（文案中的 %d 会替换成连胜天数） */
    private static final String[][] SMART_BREAK = {
            {"🔥 连胜火花要熄灭啦！", "已经连胜 %d 天啦，今天还没有练习哦～现在练几题就能续上，别让火花消失喵！"},
            {"🥺 火花在等你回来～", "连胜 %d 天，今天还差一点点。花 3 分钟练几题，把火花续上吧！"},
            {"✨ 连胜即将断掉！", "%d 天的连胜记录在向你招手，赶紧来练一题点亮今天吧～"},
    };

    /** 智能提醒：今天还没开始练习 */
    private static final String[][] SMART_START = {
            {"🌱 今天还没有点亮火花", "来练几道题，让今天的第一簇火花亮起来吧～"},
            {"🕯️ 新的一天，从一题开始", "练一题就有火花啦，今天也一起变变变吧！"},
    };

    /** 自选提醒：到点温柔催一下 */
    private static final String[][] CUSTOM = {
            {"⏰ 练习时间到啦～", "说好的要一起变变变哦，今天的题目已经在等你啦 ✨"},
            {"📚 来练几题吧！", "休息一下，练几道日语题，火花和手感都要保住喵～"},
            {"🍵 小练习时间", "花 3 分钟做几题，今天也算认真学习了哦～"},
    };

    @Override
    public void onReceive(Context context, Intent intent) {
        String kind = intent.getStringExtra(ReminderScheduler.EXTRA_KIND);
        JSONObject config = ReminderScheduler.parseConfig(ReminderScheduler.load(context));
        if (config == null) return;
        String mode = config.optString("mode", "off");
        if ("off".equals(mode)) return;

        if (ReminderScheduler.KIND_SMART.equals(kind)) {
            if (!"smart".equals(mode)) return;
            if (isStudiedToday(config)) {
                // 今天已经练习过：本次不打扰，闹钟排到明天
                ReminderScheduler.rescheduleAll(context);
                return;
            }
        } else if (!"custom".equals(mode)) {
            return;
        }

        post(context, config, kind);
        // 一次性闹钟：响过之后重新安排明天的同一时间
        ReminderScheduler.rescheduleAll(context);
    }

    /** 设置页「发送一条测试通知」 */
    static void postTest(Context context) {
        JSONObject config = ReminderScheduler.parseConfig(ReminderScheduler.load(context));
        post(context, config, ReminderScheduler.KIND_CUSTOM);
    }

    private static void post(Context context, JSONObject config, String kind) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        ensureChannel(manager);

        String[] lines = pickLines(config, kind);
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(context, 7302, open, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(lines[0])
                .setContentText(lines[1])
                .setStyle(new NotificationCompat.BigTextStyle().bigText(lines[1]))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(contentIntent);
        try {
            manager.notify(NOTIFICATION_ID, builder.build());
        } catch (Exception ignored) {
            // 个别 ROM 关闭通知权限时 notify 可能抛异常，静默处理
        }
    }

    private static void ensureChannel(NotificationManager manager) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("连胜提醒与自定义练习提醒");
        manager.createNotificationChannel(channel);
    }

    /** 按提醒类型挑选文案；智能提醒根据连胜天数生成「快断了」的可爱文案 */
    private static String[] pickLines(JSONObject config, String kind) {
        Random random = new Random();
        if (ReminderScheduler.KIND_SMART.equals(kind)) {
            int streak = config == null ? 0 : config.optInt("streak", 0);
            if (streak > 0) {
                String[] template = SMART_BREAK[random.nextInt(SMART_BREAK.length)];
                return new String[]{
                        template[0],
                        String.format(Locale.CHINA, template[1], streak),
                };
            }
            return SMART_START[random.nextInt(SMART_START.length)].clone();
        }
        return CUSTOM[random.nextInt(CUSTOM.length)].clone();
    }

    private static boolean isStudiedToday(JSONObject config) {
        String last = config.optString("lastStudyDate", "");
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.CHINA)
                .format(new Date());
        return today.equals(last);
    }
}
