package com.kenaut.bnmb;

import android.annotation.SuppressLint;
import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.TextToSpeech.EngineInfo;
import android.util.Log;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 用 WebView 承载内置的 Web 版《变にまび》。
 * 页面资源通过 WebViewAssetLoader 以 https 虚拟域名提供，
 * 这样 ES Module、localStorage 等都能像普通网页一样正常工作。
 */
public class MainActivity extends Activity {

    private static final String START_URL =
            "https://appassets.androidplatform.net/assets/www/index.html";
    private static final int FILE_CHOOSER_REQUEST = 100;
    private static final int EXPORT_FILE_REQUEST = 101;
    private static final int NOTIFICATION_PERMISSION_REQUEST = 102;
    private static final String EXPORT_MIME_TYPE = "application/json";
    private static final int BACKGROUND_COLOR = Color.parseColor("#f7f7f5");
    /** 与网页深色主题 --bg 一致 */
    private static final int DARK_BACKGROUND_COLOR = Color.parseColor("#0d1117");
    private static final String TTS_TAG = "BNMB/Tts";
    /**
     * 生产 API 入口：前端走相对路径 /api，由 fetch shim 经原生转发到这里（服务端到服务端，免 CORS）。
     * 使用网页端的 Pages 同源代理入口而非 workers.dev——国内设备直连 workers.dev 会被 DNS 污染/阻断，
     * 而 pages.dev 上的 /api/* 由 Cloudflare 边缘函数内部转发到 Worker，不经过用户网络，国内可访问。
     */
    private static final String API_WORKER_ORIGIN =
            "https://bnmb-apf.pages.dev";
    private static final String API_TAG = "BNMB/Api";
    private static final String LINK_TAG = "BNMB/Link";
    /** 内置页面域名：站内跳转仍由 WebView 处理，其余链接交给系统浏览器 */
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    /**
     * 设置页的开发者入口都带 target="_blank"，WebView 未开启多窗口时会被吞掉；
     * 统一拦截点击并交给系统处理（浏览器 / 邮件 / 拨号），避免停留在空白页。
     */
    private static final String EXTERNAL_LINK_SCRIPT =
            "(function(){" +
            "if(window.__bnmbExternalLinks)return;" +
            "window.__bnmbExternalLinks=true;" +
            "document.addEventListener('click',function(e){" +
            "var t=e.target;if(!t||!t.closest)return;" +
            "var a=t.closest('a[href]');if(!a)return;" +
            "var h=a.getAttribute('href')||'';" +
            "if(!/^(https?:|mailto:|tel:)/i.test(h))return;" +
            "if(h.indexOf('" + ASSET_HOST + "')>=0)return;" +
            "if(!window.BNMBNative||typeof window.BNMBNative.openExternal!=='function')return;" +
            "e.preventDefault();" +
            "BNMBNative.openExternal(a.href);" +
            "},true);" +
            "})();";

    private WebView webView;
    private ImageView splashView;
    private ValueCallback<Uri[]> fileChooserCallback;
    private UpdateManager updateManager;
    private TextToSpeech textToSpeech;
    /** 引擎状态会被 JS 桥线程读取，需要可见性保证 */
    private volatile boolean ttsReady;
    private volatile boolean ttsJapanese;
    /** 当前实际使用的引擎包名（设置页诊断展示） */
    private volatile String ttsEngineName;
    /** 最近一次语言检测返回码，>=0 为可用，<0 为缺失/不支持 */
    private volatile int ttsLastError;
    /** 默认引擎不支持日语时，逐个尝试的候选引擎队列 */
    private List<String> ttsPendingEngines;
    /** 当前正在初始化的引擎包名（避免依赖 API 26 的 getCurrentEngine） */
    private volatile String ttsTryingEngine;
    /** 等待用户选择保存位置后再写入的备份内容 */
    private String pendingExportContent;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureSystemBars(isNightMode());

        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView = new WebView(this);
        webView.setBackgroundColor(isNightMode() ? DARK_BACKGROUND_COLOR : BACKGROUND_COLOR);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        // 学习进度保存在 localStorage 中，必须开启 DOM Storage
        settings.setDomStorageEnabled(true);
        // 网页已自带 viewport 与移动端适配，禁止额外的缩放操作
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // 应用固定浅色主题，禁止系统深色模式强制反色
            settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // 启动图只覆盖原生初始化与首个网页加载，不额外延迟进入应用
                if (splashView != null) {
                    splashView.setVisibility(View.GONE);
                    splashView = null;
                }
                // 开发者链接等外部跳转改由系统打开，重复注入由页面内的标记拦截
                view.evaluateJavascript(EXTERNAL_LINK_SCRIPT, null);
                // 首次安装启动时询问一次通知权限（更新推送与练习提醒都需要）
                view.postDelayed(MainActivity.this::requestNotificationPermissionOnce, 800);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleExternalNavigation(request.getUrl());
            }

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleExternalNavigation(Uri.parse(url));
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String path = request.getUrl().getPath();
                // WebViewAssetLoader 不支持 HTTP Range，内置视频需要单独处理才能拖动进度
                if (path != null && path.endsWith(".mp4")) {
                    WebResourceResponse response = serveVideo(request, path);
                    if (response != null) {
                        return response;
                    }
                }
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                showJsDialog(message, result, false);
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                showJsDialog(message, result, true);
                return true;
            }

            /** 支持数据管理页的「导入数据」文件选择 */
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (fileChooserCallback != null) {
                    fileChooserCallback.onReceiveValue(null);
                }
                fileChooserCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), FILE_CHOOSER_REQUEST);
                    return true;
                } catch (Exception e) {
                    fileChooserCallback = null;
                    callback.onReceiveValue(null);
                    return false;
                }
            }
        });

        FrameLayout content = new FrameLayout(this);
        content.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        splashView = new ImageView(this);
        // 启动图跟随系统深色模式：背景与图片资源自动使用 values-night / drawable-night 变体
        splashView.setBackgroundColor(isNightMode() ? DARK_BACKGROUND_COLOR : BACKGROUND_COLOR);
        splashView.setImageResource(R.drawable.splash_brand);
        splashView.setScaleType(ImageView.ScaleType.CENTER);
        splashView.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        content.addView(splashView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(content);
        // 供数据管理页导出备份：WebView 内 blob 下载不会真正落盘
        webView.addJavascriptInterface(new NativeBridge(), "BNMBNative");
        // 供本地 TTS 使用：引擎初始化是异步的，网页通过 getStatus 轮询可用性
        initTts();
        webView.addJavascriptInterface(new TtsBridge(), "BNMBTts");
        // 供设置页的版本更新使用
        webView.addJavascriptInterface(new UpdateBridge(), "BNMBUpdater");
        updateManager = new UpdateManager(this, updateListener);
        webView.loadUrl(START_URL);
    }

    /** 暴露给网页的最小原生能力 */
    private class NativeBridge {
        @JavascriptInterface
        public void saveTextFile(String fileName, String content) {
            runOnUiThread(() -> startExport(fileName, content));
        }

        /** 网页主题切换时同步状态栏 / 导航栏颜色（applyTheme 的唯一入口调用） */
        @JavascriptInterface
        public void setSystemBarsDark(boolean dark) {
            runOnUiThread(() -> configureSystemBars(dark));
        }

        /**
         * fetch shim 把同源 /api/* 请求序列化后交给原生转发到生产 Worker。
         * 原因：Worker 下发的是 SameSite=Lax Cookie，跨站（appassets → 生产 API 域名）fetch 不会携带，
         * 且 WebResourceRequest 不暴露请求体，无法在 shouldInterceptRequest 里转发 POST。
         */
        @JavascriptInterface
        public void fetchApi(String json) {
            proxyApiRequest(json);
        }

        /** 网页内的外部链接（开发者主页、邮箱、QQ 群等）交给系统应用打开 */
        @JavascriptInterface
        public void openExternal(String url) {
            runOnUiThread(() -> openExternalUri(Uri.parse(url)));
        }

        /** 当前应用版本号（设置-关于页展示，与 APK 完全一致） */
        @JavascriptInterface
        public String getAppVersion() {
            try {
                String version = getPackageManager()
                        .getPackageInfo(getPackageName(), 0).versionName;
                return version == null ? "" : version;
            } catch (Exception e) {
                return "";
            }
        }

        /** 通知与提醒配置（JSON：mode / times / smartTime / streak / lastStudyDate） */
        @JavascriptInterface
        public void setReminderConfig(String json) {
            ReminderScheduler.apply(getApplicationContext(), json);
        }

        /** 通知权限状态：granted / denied（安卓 13 以下默认已授予） */
        @JavascriptInterface
        public String getNotificationPermission() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                return checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        == PackageManager.PERMISSION_GRANTED ? "granted" : "denied";
            }
            return "granted";
        }

        /** 弹出系统通知授权框（仅安卓 13+ 未授权时有效） */
        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(
                            new String[]{Manifest.permission.POST_NOTIFICATIONS},
                            NOTIFICATION_PERMISSION_REQUEST);
                }
            });
        }

        /** 跳转系统通知设置（用户永久拒绝后的兜底入口） */
        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(intent);
                } catch (Exception e) {
                    try {
                        startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:" + getPackageName())));
                    } catch (Exception ignored) {
                        // 极少数 ROM 没有对应设置页
                    }
                }
            });
        }

        /** 立即发送一条测试通知（设置页「发送一条测试通知」） */
        @JavascriptInterface
        public void sendTestReminder() {
            ReminderReceiver.postTest(getApplicationContext());
        }
    }

    /**
     * 首次安装启动后询问一次通知权限：
     * 更新推送与练习提醒都依赖该权限，被拒绝后不再重复弹系统框，
     * 用户可随时在设置页重新授权或前往系统设置。
     */
    private void requestNotificationPermissionOnce() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        android.content.SharedPreferences prefs =
                getSharedPreferences("bnmb_app", MODE_PRIVATE);
        if (prefs.getBoolean("notificationAsked", false)) return;
        prefs.edit().putBoolean("notificationAsked", true).apply();
        if (checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED) {
            return;
        }
        requestPermissions(
                new String[]{Manifest.permission.POST_NOTIFICATIONS},
                NOTIFICATION_PERMISSION_REQUEST);
    }

    /** 站内页面继续由 WebView 加载，外部 http(s) / mailto / tel 交给系统处理 */    private boolean handleExternalNavigation(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme();
        if (scheme == null) return false;
        boolean web = "http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme);
        if (web && ASSET_HOST.equalsIgnoreCase(uri.getHost())) return false;
        if (!web && !"mailto".equalsIgnoreCase(scheme) && !"tel".equalsIgnoreCase(scheme)) {
            return false;
        }
        openExternalUri(uri);
        return true;
    }

    private void openExternalUri(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (Exception e) {
            Log.w(LINK_TAG, "无法打开外部链接: " + uri, e);
        }
    }

    /** 由 fetch shim 调用：转发 /api 请求到生产 Worker，Cookie 在 WebView 同源（appassets）下存取。 */
    private void proxyApiRequest(String json) {
        new Thread(() -> {
            int id = -1;
            try {
                JSONObject req = new JSONObject(json);
                id = req.optInt("id", -1);
                String method = req.optString("method", "GET").toUpperCase(Locale.ROOT);
                URL src = new URL(req.getString("url"));
                String target = API_WORKER_ORIGIN + src.getPath()
                        + (src.getQuery() != null ? "?" + src.getQuery() : "");
                HttpURLConnection conn = (HttpURLConnection) new URL(target).openConnection();
                try {
                    conn.setRequestMethod(method);
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(10000);
                    conn.setReadTimeout(15000);

                    CookieManager cm = CookieManager.getInstance();
                    String cookie = cm.getCookie(START_URL);
                    if (cookie != null && !cookie.isEmpty()) {
                        conn.setRequestProperty("Cookie", cookie);
                    }
                    JSONObject hdrs = req.optJSONObject("headers");
                    if (hdrs != null) {
                        Iterator<String> it = hdrs.keys();
                        while (it.hasNext()) {
                            String k = it.next();
                            String v = hdrs.optString(k, null);
                            if (v == null) continue;
                            String lk = k.toLowerCase(Locale.ROOT);
                            // 跳过由连接层管理的头
                            if (lk.equals("cookie") || lk.equals("host")
                                    || lk.equals("content-length") || lk.equals("connection")) {
                                continue;
                            }
                            conn.setRequestProperty(k, v);
                        }
                    }

                    String body = req.optString("body", null);
                    if (body != null && !"GET".equals(method) && !"HEAD".equals(method)) {
                        conn.setDoOutput(true);
                        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                        conn.setFixedLengthStreamingMode(bytes.length);
                        conn.getOutputStream().write(bytes);
                    }

                    int status = conn.getResponseCode();
                    InputStream is = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                    String respBody = is != null
                            ? new String(readAllBytes(is), StandardCharsets.UTF_8) : "";

                    List<String> setCookies = conn.getHeaderFields().get("Set-Cookie");
                    if (setCookies != null) {
                        for (String sc : setCookies) {
                            // 剥离 Domain 属性，让 CookieManager 按 appassets 同源存为 host-only
                            cm.setCookie(START_URL, stripDomainAttribute(sc));
                        }
                        cm.flush();
                    }

                    JSONObject respHeaders = new JSONObject();
                    String ct = conn.getContentType();
                    if (ct != null) respHeaders.put("content-type", ct);
                    String loc = conn.getHeaderField("Location");
                    if (loc != null) respHeaders.put("location", loc);

                    JSONObject resp = new JSONObject();
                    resp.put("status", status);
                    String msg = conn.getResponseMessage();
                    resp.put("statusText", msg == null ? "" : msg);
                    resp.put("headers", respHeaders);
                    resp.put("body", respBody);
                    resolveApi(id, resp.toString());
                } finally {
                    conn.disconnect();
                }
            } catch (Exception e) {
                Log.w(API_TAG, "API 代理失败 id=" + id, e);
                // status=0 让前端按网络错误处理（AuthProvider 据此降级为 offline）
                try {
                    JSONObject resp = new JSONObject();
                    resp.put("status", 0);
                    resp.put("statusText", "network_error");
                    resp.put("body", "");
                    resolveApi(id, resp.toString());
                } catch (Exception ignored) {
                }
            }
        }).start();
    }

    /** 把原生响应回传给 fetch shim 的回调（必须在 UI 线程 evaluateJavascript）。 */
    private void resolveApi(int id, String respJson) {
        final String script = "window.__bnmbApiResolve && window.__bnmbApiResolve("
                + id + "," + respJson + ")";
        if (webView != null) {
            webView.post(() -> webView.evaluateJavascript(script, null));
        }
    }

    /** 移除 Set-Cookie 中的 Domain 属性，使其按当前页 origin 存为 host-only。 */
    private static String stripDomainAttribute(String cookie) {
        return cookie.replaceAll("(?i);?\\s*domain=[^;]*", "");
    }

    private static byte[] readAllBytes(InputStream is) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) != -1) {
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    /** 释放当前 TTS 引擎；切换引擎与 Activity 销毁时调用 */
    private void shutdownTts() {
        if (textToSpeech != null) {
            try {
                textToSpeech.stop();
            } catch (Exception ignored) {
            }
            try {
                textToSpeech.shutdown();
            } catch (Exception ignored) {
            }
            textToSpeech = null;
        }
    }

    /** 初始化系统 TTS 引擎；重复调用用于「重新检测」（例如用户刚装好语音引擎）。
     *  默认引擎往往只支持中文，会逐个尝试已安装的引擎，选第一个支持日语的。 */
    private void initTts() {
        shutdownTts();
        ttsReady = false;
        ttsJapanese = false;
        ttsEngineName = null;
        ttsLastError = 0;
        ttsPendingEngines = null;
        ttsTryingEngine = null;
        try {
            textToSpeech = new TextToSpeech(getApplicationContext(), this::onTtsInit);
        } catch (Exception e) {
            // 设备没有任何 TTS 引擎时构造可能直接失败
            ttsLastError = -2;
            Log.w(TTS_TAG, "构造默认 TTS 失败", e);
        }
    }

    /** TextToSpeech 初始化回调：检查日语支持，不支持则切换到下一个候选引擎 */
    private void onTtsInit(int status) {
        TextToSpeech engine = textToSpeech;
        if (status != TextToSpeech.SUCCESS || engine == null) {
            ttsLastError = status;
            Log.w(TTS_TAG, "TTS 初始化失败 status=" + status);
            tryNextEngine();
            return;
        }
        String name = ttsTryingEngine != null ? ttsTryingEngine : "default";
        int avail = engine.isLanguageAvailable(Locale.JAPANESE);
        if (avail >= TextToSpeech.LANG_AVAILABLE) {
            ttsReady = true;
            ttsJapanese = true;
            ttsEngineName = name;
            ttsLastError = avail;
            Log.i(TTS_TAG, "TTS 就绪 engine=" + name + " ja=" + avail);
            return;
        }
        Log.i(TTS_TAG, "引擎 " + name + " 不支持日语 avail=" + avail);
        // 首次进入此分支时收集所有已安装引擎，逐个尝试
        if (ttsPendingEngines == null) {
            ttsPendingEngines = new ArrayList<>();
            try {
                for (EngineInfo info : engine.getEngines()) {
                    // 默认引擎包名在 minSdk 24 下无法直接获取，全量收集逐个尝试；
                    // 已失败的默认引擎最多再重试一次，不影响最终结果。
                    if (info.name != null) ttsPendingEngines.add(info.name);
                }
            } catch (Exception ignored) {
            }
        }
        tryNextEngine();
    }

    /** 默认引擎不支持日语时，依次尝试其它已安装引擎 */
    private void tryNextEngine() {
        if (ttsPendingEngines == null || ttsPendingEngines.isEmpty()) {
            if (ttsLastError == 0) ttsLastError = -99;
            Log.w(TTS_TAG, "未找到支持日语的 TTS 引擎");
            return;
        }
        String candidate = ttsPendingEngines.remove(0);
        shutdownTts();
        ttsTryingEngine = candidate;
        try {
            textToSpeech = new TextToSpeech(getApplicationContext(), this::onTtsInit, candidate);
        } catch (Exception e) {
            Log.w(TTS_TAG, "构造引擎失败 " + candidate, e);
            tryNextEngine();
        }
    }

    /** 本地 TTS 桥：状态查询为同步返回，朗读与检测切回主线程 */
    private class TtsBridge {
        @JavascriptInterface
        public String getStatus() {
            JSONObject o = new JSONObject();
            try {
                o.put("ready", ttsReady);
                o.put("japanese", ttsReady && ttsJapanese);
                o.put("engine", ttsEngineName != null ? ttsEngineName : JSONObject.NULL);
                o.put("lastError", ttsLastError);
            } catch (Exception ignored) {
            }
            return o.toString();
        }

        @JavascriptInterface
        public void speak(String text, float volume) {
            runOnUiThread(() -> {
                TextToSpeech engine = textToSpeech;
                if (!ttsReady || engine == null || text == null || text.isEmpty()) return;
                int langResult = engine.setLanguage(Locale.JAPANESE);
                if (langResult < TextToSpeech.LANG_AVAILABLE) {
                    ttsLastError = langResult;
                    Log.w(TTS_TAG, "setLanguage(ja) 失败 code=" + langResult
                            + " engine=" + ttsEngineName);
                    return;
                }
                Bundle params = new Bundle();
                params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume);
                // QUEUE_FLUSH：新朗读打断上一段，与网页端「同时只播一段」一致
                int r = engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, "bnmb-tts");
                Log.i(TTS_TAG, "speak 返回 " + r + " 文本=\"" + text
                        + "\" engine=" + ttsEngineName);
            });
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> {
                if (textToSpeech != null) {
                    try {
                        textToSpeech.stop();
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void refresh() {
            runOnUiThread(() -> initTts());
        }

        /** 跳转系统「文字转语音输出」设置，便于选择引擎与下载日语语音数据 */
        @JavascriptInterface
        public void openSettings() {
            try {
                startActivity(new Intent("com.android.settings.TTS_SETTINGS"));
            } catch (Exception ignored) {
                // 极少数 ROM 没有此页面，网页端会保留文字指引
            }
        }
    }

    /** 版本更新：检查与下载都在后台线程执行，结果通过 JS 回调返回 */
    private class UpdateBridge {
        @JavascriptInterface
        public void checkUpdate(String mirror) {
            updateManager.check(mirror, false);
        }

        @JavascriptInterface
        public void checkInBackground() {
            updateManager.check(null, true);
        }

        @JavascriptInterface
        public void downloadUpdate(String url, String apkName, String sha256) {
            updateManager.download(url, apkName, sha256);
        }

        /** 安装后台缓存的安装包（无需重新下载） */
        @JavascriptInterface
        public void installCachedUpdate() {
            updateManager.installCached();
        }

        /** 缓存的更新状态（JSON），供网页启动时直接展示入口标记 */
        @JavascriptInterface
        public String getUpdateState() {
            return updateManager.getState();
        }

        /** 同步更新偏好：镜像 / 是否推送通知 / 「下次不要提示」的版本 */
        @JavascriptInterface
        public void setUpdatePrefs(String json) {
            updateManager.setPrefs(json);
        }
    }

    private final UpdateManager.Listener updateListener = new UpdateManager.Listener() {
        @Override
        public void onCheckResult(JSONObject result) {
            evaluateJs("window.__bnmbUpdateResult && window.__bnmbUpdateResult("
                    + JSONObject.quote(result.toString()) + ")");
        }

        @Override
        public void onProgress(int percent, String status) {
            evaluateJs("window.__bnmbUpdateProgress && window.__bnmbUpdateProgress("
                    + percent + "," + JSONObject.quote(status) + ")");
        }

        @Override
        public void onDownloadResult(JSONObject result) {
            evaluateJs("window.__bnmbDownloadResult && window.__bnmbDownloadResult("
                    + JSONObject.quote(result.toString()) + ")");
        }

        @Override
        public void onUpdateAvailable(JSONObject result) {
            evaluateJs("window.__bnmbUpdateAvailable && window.__bnmbUpdateAvailable("
                    + JSONObject.quote(result.toString()) + ")");
        }

        @Override
        public void onInstallResult(JSONObject result) {
            evaluateJs("window.__bnmbInstallResult && window.__bnmbInstallResult("
                    + JSONObject.quote(result.toString()) + ")");
        }
    };

    private void evaluateJs(String script) {
        if (webView != null) {
            webView.evaluateJavascript(script, null);
        }
    }

    private void startExport(String fileName, String content) {
        pendingExportContent = content;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(EXPORT_MIME_TYPE);
        intent.putExtra(Intent.EXTRA_TITLE, fileName);
        try {
            startActivityForResult(intent, EXPORT_FILE_REQUEST);
        } catch (Exception e) {
            pendingExportContent = null;
            notifyExportResult(false);
        }
    }

    private void writeExportFile(Uri uri) {
        boolean ok = false;
        if (uri != null && pendingExportContent != null) {
            try (OutputStream output = getContentResolver().openOutputStream(uri, "wt")) {
                if (output != null) {
                    output.write(pendingExportContent.getBytes(StandardCharsets.UTF_8));
                    ok = true;
                }
            } catch (IOException ignored) {
                ok = false;
            }
        }
        pendingExportContent = null;
        notifyExportResult(ok);
    }

    private void notifyExportResult(boolean ok) {
        if (webView != null) {
            webView.evaluateJavascript(
                    "window.__bnmbExportResult && window.__bnmbExportResult(" + ok + ")", null);
        }
    }

    /** 以支持 HTTP Range 的方式流式返回内置视频，保证播放器可以起播并拖动进度 */
    private WebResourceResponse serveVideo(WebResourceRequest request, String path) {
        String assetPath = path.startsWith("/") ? path.substring(1) : path;
        if (assetPath.startsWith("assets/")) {
            assetPath = assetPath.substring("assets/".length());
        }

        AssetFileDescriptor descriptor;
        try {
            // 视频在 APK 中保持未压缩，因此可以直接定位并读取指定字节区间
            descriptor = getAssets().openFd(assetPath);
        } catch (IOException e) {
            return null;
        }

        boolean streamReturned = false;
        try {
            long total = descriptor.getLength();
            if (total <= 0) {
                return null;
            }

            long start = 0;
            long end = total - 1;
            int status = 200;
            String reason = "OK";
            Map<String, String> headers = new HashMap<>();
            headers.put("Accept-Ranges", "bytes");
            headers.put("Content-Type", "video/mp4");

            String range = findRangeHeader(request);
            if (range != null && range.startsWith("bytes=")) {
                String[] parts = range.substring("bytes=".length()).trim().split("-", -1);
                try {
                    if (parts[0].isEmpty() && parts.length > 1) {
                        long suffix = Long.parseLong(parts[1]);
                        start = Math.max(0, total - suffix);
                    } else {
                        start = Long.parseLong(parts[0]);
                        if (parts.length > 1 && !parts[1].isEmpty()) {
                            end = Long.parseLong(parts[1]);
                        }
                    }
                    if (start >= total || start > end) {
                        Map<String, String> invalidHeaders = new HashMap<>();
                        invalidHeaders.put("Content-Range", "bytes */" + total);
                        return new WebResourceResponse("video/mp4", null, 416,
                                "Range Not Satisfiable", invalidHeaders,
                                new ByteArrayInputStream(new byte[0]));
                    }
                    end = Math.min(end, total - 1);
                    status = 206;
                    reason = "Partial Content";
                    headers.put("Content-Range", "bytes " + start + "-" + end + "/" + total);
                } catch (NumberFormatException ignored) {
                    start = 0;
                    end = total - 1;
                }
            }

            long contentLength = end - start + 1;
            headers.put("Content-Length", String.valueOf(contentLength));
            FileInputStream input = descriptor.createInputStream();
            input.getChannel().position(descriptor.getStartOffset() + start);
            WebResourceResponse response = new WebResourceResponse("video/mp4", null,
                    status, reason, headers, new BoundedInputStream(input, contentLength));
            streamReturned = true;
            return response;
        } catch (IOException e) {
            return null;
        } finally {
            // createInputStream 返回自动关闭流；只有未交给 WebView 时才需在此关闭 FD
            if (!streamReturned) {
                try {
                    descriptor.close();
                } catch (IOException ignored) {
                }
            }
        }
    }

    private String findRangeHeader(WebResourceRequest request) {
        for (Map.Entry<String, String> entry : request.getRequestHeaders().entrySet()) {
            if ("range".equalsIgnoreCase(entry.getKey())) {
                return entry.getValue();
            }
        }
        return null;
    }

    /** 限制响应流只能读取当前 Range 的字节，避免定位后越过资源末尾 */
    private static final class BoundedInputStream extends InputStream {
        private final InputStream input;
        private long remaining;

        BoundedInputStream(InputStream input, long length) {
            this.input = input;
            this.remaining = length;
        }

        @Override
        public int read() throws IOException {
            if (remaining == 0) {
                return -1;
            }
            int value = input.read();
            if (value != -1) {
                remaining--;
            }
            return value;
        }

        @Override
        public int read(byte[] buffer, int offset, int length) throws IOException {
            if (length == 0) {
                return 0;
            }
            if (remaining == 0) {
                return -1;
            }
            int count = input.read(buffer, offset, (int) Math.min(length, remaining));
            if (count > 0) {
                remaining -= count;
            }
            return count;
        }

        @Override
        public long skip(long byteCount) throws IOException {
            if (byteCount <= 0 || remaining == 0) {
                return 0;
            }
            long skipped = input.skip(Math.min(byteCount, remaining));
            if (skipped > 0) {
                remaining -= skipped;
            }
            return skipped;
        }

        @Override
        public int available() throws IOException {
            return (int) Math.min(input.available(), remaining);
        }

        @Override
        public void close() throws IOException {
            input.close();
        }
    }

    /** 启动时先跟随系统深浅色，随后网页 applyTheme 会按用户设置再次同步 */
    private boolean isNightMode() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
    }

    /** 状态栏/导航栏跟随应用主题：深色主题用深色背景 + 浅色图标，浅色主题反之 */
    private void configureSystemBars(boolean dark) {
        int background = dark ? DARK_BACKGROUND_COLOR : BACKGROUND_COLOR;
        getWindow().setStatusBarColor(background);
        int flags = dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getWindow().setNavigationBarColor(background);
            if (!dark) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
        } else {
            // Android 7.x 不支持浅色导航栏图标，改用深色导航栏
            getWindow().setNavigationBarColor(Color.parseColor("#1f2328"));
        }
        getWindow().getDecorView().setSystemUiVisibility(flags);
    }

    private void showJsDialog(String message, JsResult result, boolean confirm) {
        AlertDialog.Builder builder = new AlertDialog.Builder(this)
                .setMessage(message)
                .setPositiveButton(android.R.string.ok, (dialog, which) -> result.confirm())
                .setOnCancelListener(dialog -> result.cancel());
        if (confirm) {
            builder.setNegativeButton(android.R.string.cancel, (dialog, which) -> result.cancel());
        }
        builder.show();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == EXPORT_FILE_REQUEST) {
            writeExportFile(resultCode == RESULT_OK && data != null ? data.getData() : null);
            return;
        }
        if (requestCode != FILE_CHOOSER_REQUEST) {
            super.onActivityResult(requestCode, resultCode, data);
            return;
        }
        if (fileChooserCallback != null) {
            Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            fileChooserCallback.onReceiveValue(results);
            fileChooserCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        shutdownTts();
        if (updateManager != null) {
            updateManager.shutdown();
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
