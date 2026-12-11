package com.kenaut.bnmb;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * 重启或应用更新后恢复提醒闹钟。
 * AlarmManager 中的闹钟在设备重启 / 应用被替换后会被系统清空，需要重新按配置安排。
 */
public class ReminderBootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        ReminderScheduler.rescheduleAll(context);
    }
}
