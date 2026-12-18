package com.kenaut.bnmb;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * 发现新版本时的系统通知。
 * 只在安装包已缓存后发送，点开通知进入应用即可在弹窗 / 更新页里直接安装。
 */
final class UpdateNotification {

    private static final String CHANNEL_ID = "bnmb_updates";
    private static final String CHANNEL_NAME = "版本更新";
    private static final int NOTIFICATION_ID = 7303;

    private UpdateNotification() {
    }

    static void post(Context context, String version, String changelog) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        ensureChannel(manager);

        String title = "✨ 发现新版本 v" + version;
        String body = firstLine(changelog);
        if (body.isEmpty()) {
            body = "安装包已准备好，点开即可直接更新，学习数据不受影响。";
        }

        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(context, 7304, open, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setAutoCancel(true)
                .setContentIntent(contentIntent);
        try {
            manager.notify(NOTIFICATION_ID, builder.build());
        } catch (Exception ignored) {
            // 少数 ROM 在关闭通知权限后 notify 会抛异常，静默处理
        }
    }

    /** 用户勾选「下次不要提示」或已忽略该版本时撤掉通知 */
    static void cancel(Context context) {
        try {
            NotificationManager manager =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.cancel(NOTIFICATION_ID);
        } catch (Exception ignored) {
        }
    }

    /** 更新日志首行：去掉 Markdown 标题与列表符号，作为通知正文 */
    private static String firstLine(String changelog) {
        if (changelog == null) return "";
        for (String raw : changelog.replace("\r\n", "\n").split("\n")) {
            String line = raw.trim()
                    .replaceAll("^#{1,6}\\s+", "")
                    .replaceAll("^[-*+]\\s+", "")
                    .replace("**", "");
            if (!line.isEmpty() && !line.matches("^[=-]{3,}$")) {
                return line;
            }
        }
        return "";
    }

    private static void ensureChannel(NotificationManager manager) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("发现新版本时的更新提醒");
        manager.createNotificationChannel(channel);
    }
}
