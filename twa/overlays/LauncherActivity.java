package ru.svodka.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.AtomicFile;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** Оболочка «Сводки»: WebView, выбор файлов, хранилище и обновление внутри приложения. */
public class LauncherActivity extends Activity {
    private static final String HOST = "romero2207.github.io";
    private static final String BASE_PATH = "/finance-app/";
    private static final String START_URL = "https://" + HOST + BASE_PATH;
    private static final String RELEASE_URL =
            "https://github.com/Romero2207/finance-app/releases/download/apk-latest/";
    // Случайный суффикс: чужие приложения не могут подделать ответ установщика.
    private static final String ACTION_INSTALL_STATUS =
            "ru.svodka.app.INSTALL_STATUS." + java.util.UUID.randomUUID();
    private static final String CHANNEL = "svodka";
    private static final int BG = Color.rgb(0xF3, 0xF5, 0xF7);

    private static final int REQ_PICK = 11;
    private static final int REQ_SAVE = 12;
    private static final int REQ_INSTALL_PERMISSION = 13;
    private static final int REQ_NOTIFY = 14;

    private FrameLayout root;
    private WebView web;
    private AtomicFile store;
    private final Object storeLock = new Object();
    private volatile boolean trusted = true;

    private ValueCallback<Uri[]> pickCallback;
    private String pendingSave;
    private volatile boolean downloading;
    private File readyApk;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        store = new AtomicFile(new File(getFilesDir(), "svodka-data.json"));

        root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        setContentView(root);
        setupWindow();

        createWebView();
        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) {
            web.loadUrl(START_URL);
        }

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        //noinspection ResultOfMethodCallIgnored
        apkFile().delete();
    }

    @SuppressWarnings("deprecation")
    private void setupWindow() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            w.setStatusBarColor(Color.TRANSPARENT);
            w.setNavigationBarColor(Color.TRANSPARENT);
            w.setNavigationBarContrastEnforced(false);
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(mask, mask);
            }
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        } else {
            w.setStatusBarColor(BG);
            int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) {
                w.setNavigationBarColor(BG);
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            w.getDecorView().setSystemUiVisibility(flags);
        }
    }

    private static boolean isOurs(Uri u) {
        if (u == null || !"https".equals(u.getScheme()) || !HOST.equals(u.getHost())) return false;
        String path = u.getPath();
        return path != null && (path.startsWith(BASE_PATH) || path.equals("/finance-app"));
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void createWebView() {
        web = new WebView(this);
        web.setBackgroundColor(BG);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " SvodkaApp/" + versionCode());
        web.addJavascriptInterface(new Bridge(), "SvodkaNative");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (isOurs(u)) return false;
                if (req.isForMainFrame()) openExternal(u);
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                if (url != null && url.startsWith("http")) trusted = isOurs(Uri.parse(url));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (!req.isForMainFrame()) return;
                String html = "<meta name='viewport' content='width=device-width,initial-scale=1'>"
                        + "<body style='font-family:sans-serif;background:#f3f5f7;color:#1c2128;"
                        + "display:flex;flex-direction:column;align-items:center;justify-content:center;"
                        + "height:90vh;text-align:center;padding:24px'>"
                        + "<h2>Нет подключения к интернету</h2>"
                        + "<p>Данные на месте. Подключитесь к сети и попробуйте ещё раз.</p>"
                        + "<a href='" + START_URL + "' style='background:#2457a0;color:#fff;"
                        + "padding:14px 28px;border-radius:14px;text-decoration:none'>Повторить</a></body>";
                view.loadDataWithBaseURL(null, html, "text/html", "utf-8", START_URL);
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                root.removeView(view);
                view.destroy();
                createWebView();
                web.loadUrl(START_URL);
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (pickCallback != null) pickCallback.onReceiveValue(null);
                pickCallback = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                // Android часто не распознаёт тип CSV, поэтому показываем все файлы.
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(i, REQ_PICK);
                } catch (Exception e) {
                    pickCallback = null;
                    return false;
                }
                return true;
            }
        });

        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void openExternal(Uri u) {
        String scheme = u.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (Exception ignored) {
        }
    }

    private void goBack() {
        if (web != null && web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        goBack();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_PICK && pickCallback != null) {
            Uri[] result = null;
            if (res == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    result = new Uri[clip.getItemCount()];
                    for (int i = 0; i < result.length; i++) result[i] = clip.getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            pickCallback.onReceiveValue(result);
            pickCallback = null;
        } else if (req == REQ_SAVE) {
            String content = pendingSave;
            pendingSave = null;
            if (res != RESULT_OK || data == null || data.getData() == null || content == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (out == null) throw new IOException("no stream");
                out.write(content.getBytes(StandardCharsets.UTF_8));
                toast("Копия сохранена");
            } catch (Exception e) {
                toast("Не получилось сохранить файл");
            }
        } else if (req == REQ_INSTALL_PERMISSION) {
            if (canInstall()) installReady();
            else emit("update", "error", "Нужно разрешить «Сводке» устанавливать обновления");
        }
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] results) {
        super.onRequestPermissionsResult(req, perms, results);
        if (req == REQ_NOTIFY) {
            boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            emit("notify", ok ? "granted" : "denied", "");
        }
    }

    private void toast(String text) {
        Toast.makeText(this, text, Toast.LENGTH_SHORT).show();
    }

    private void emit(String type, String state, String value) {
        final String js = "window.dispatchEvent(new CustomEvent('svodka-native',{detail:{type:"
                + JSONObject.quote(type) + ",state:" + JSONObject.quote(state)
                + ",value:" + JSONObject.quote(value == null ? "" : value) + "}}))";
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(js, null);
        });
    }

    @SuppressWarnings("deprecation")
    private static long codeOf(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    private long versionCode() {
        try {
            return codeOf(getPackageManager().getPackageInfo(getPackageName(), 0));
        } catch (Exception e) {
            return 0;
        }
    }

    // ---------- Обновление ----------

    private File apkFile() {
        return new File(getCacheDir(), "update.apk");
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setInstanceFollowRedirects(true);
        c.setUseCaches(false);
        int code = c.getResponseCode();
        if (code != 200) {
            c.disconnect();
            throw new IOException("HTTP " + code);
        }
        return c;
    }

    private void checkShellUpdate() {
        new Thread(() -> {
            try {
                HttpURLConnection c = open(RELEASE_URL + "apk.json");
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] b = new byte[8192];
                    int n;
                    while ((n = in.read(b)) > 0) buf.write(b, 0, n);
                } finally {
                    c.disconnect();
                }
                JSONObject o = new JSONObject(buf.toString("UTF-8"));
                if (o.optLong("versionCode", 0) > versionCode()) emit("shell", "available", o.toString());
                else emit("shell", "none", "");
            } catch (Exception e) {
                emit("shell", "none", "");
            }
        }).start();
    }

    private void startUpdate() {
        if (downloading) return;
        if (readyApk != null && readyApk.exists()) {
            installReady();
            return;
        }
        downloading = true;
        emit("update", "progress", "0");
        new Thread(() -> {
            File f = apkFile();
            try {
                HttpURLConnection c = open(RELEASE_URL + "svodka.apk");
                long total = c.getContentLength();
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(f)) {
                    byte[] b = new byte[65536];
                    long done = 0;
                    int last = 0;
                    int n;
                    while ((n = in.read(b)) > 0) {
                        out.write(b, 0, n);
                        done += n;
                        int pct = total > 0 ? (int) (done * 100 / total) : 0;
                        if (pct != last) {
                            last = pct;
                            emit("update", "progress", String.valueOf(pct));
                        }
                    }
                } finally {
                    c.disconnect();
                }
                PackageInfo info = getPackageManager().getPackageArchiveInfo(f.getPath(), 0);
                if (info == null || !getPackageName().equals(info.packageName)) {
                    throw new IOException("bad apk");
                }
                if (codeOf(info) <= versionCode()) {
                    emit("update", "error", "Новая версия ещё готовится. Попробуйте через несколько минут.");
                    return;
                }
                runOnUiThread(() -> {
                    readyApk = f;
                    installReady();
                });
            } catch (Exception e) {
                emit("update", "error", "Не получилось скачать обновление. Проверьте интернет и попробуйте ещё раз.");
            } finally {
                downloading = false;
            }
        }).start();
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls();
    }

    private void installReady() {
        final File f = readyApk;
        if (f == null) {
            startUpdate();
            return;
        }
        if (!canInstall()) {
            emit("update", "permission", "");
            try {
                startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())), REQ_INSTALL_PERMISSION);
            } catch (Exception e) {
                emit("update", "error", "Разрешите установку приложений для «Сводки» в настройках телефона");
            }
            return;
        }
        emit("update", "installing", "");
        new Thread(() -> {
            PackageInstaller pi = getPackageManager().getPackageInstaller();
            int id = -1;
            try {
                PackageInstaller.SessionParams params =
                        new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(getPackageName());
                params.setSize(f.length());
                if (Build.VERSION.SDK_INT >= 31) {
                    params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                }
                id = pi.createSession(params);
                try (PackageInstaller.Session session = pi.openSession(id)) {
                    try (InputStream in = new FileInputStream(f);
                         OutputStream out = session.openWrite("base.apk", 0, f.length())) {
                        byte[] b = new byte[65536];
                        int n;
                        while ((n = in.read(b)) > 0) out.write(b, 0, n);
                        session.fsync(out);
                    }
                    Intent cb = new Intent(this, LauncherActivity.class).setAction(ACTION_INSTALL_STATUS);
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                    if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
                    session.commit(PendingIntent.getActivity(this, id, cb, flags).getIntentSender());
                }
            } catch (Exception e) {
                if (id >= 0) {
                    try {
                        pi.abandonSession(id);
                    } catch (Exception ignored) {
                    }
                }
                emit("update", "error", "Не получилось установить обновление");
            }
        }).start();
    }

    @SuppressWarnings("deprecation")
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (!ACTION_INSTALL_STATUS.equals(intent.getAction())) return;
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                try {
                    startActivity(confirm);
                    return;
                } catch (Exception ignored) {
                }
            }
            emit("update", "error", "Не получилось открыть установку");
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            emit("update", "cancelled", "");
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            emit("update", "error", "Не получилось установить обновление");
        }
    }

    // ---------- Уведомления ----------

    private boolean notifyAllowed() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        return nm != null && nm.areNotificationsEnabled();
    }

    @SuppressWarnings("deprecation")
    private void showNotification(String title, String body) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null || !nm.areNotificationsEnabled()) return;
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            b = builderO(nm);
        } else {
            b = new Notification.Builder(this);
        }
        PendingIntent pi = PendingIntent.getActivity(this, 0, new Intent(this, LauncherActivity.class),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        nm.notify(1, b.setSmallIcon(android.R.drawable.stat_notify_more)
                .setContentTitle(title).setContentText(body)
                .setContentIntent(pi).setAutoCancel(true).build());
    }

    @TargetApi(26)
    private Notification.Builder builderO(NotificationManager nm) {
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Сводка", NotificationManager.IMPORTANCE_DEFAULT));
        return new Notification.Builder(this, CHANNEL);
    }

    // ---------- Мост для веб-части ----------

    private class Bridge {
        @JavascriptInterface
        public String readData() {
            if (!trusted) return null;
            synchronized (storeLock) {
                try {
                    return new String(store.readFully(), StandardCharsets.UTF_8);
                } catch (IOException e) {
                    return null;
                }
            }
        }

        @JavascriptInterface
        public boolean writeData(String json) {
            if (!trusted || json == null) return false;
            synchronized (storeLock) {
                FileOutputStream out = null;
                try {
                    out = store.startWrite();
                    out.write(json.getBytes(StandardCharsets.UTF_8));
                    store.finishWrite(out);
                    return true;
                } catch (IOException e) {
                    if (out != null) store.failWrite(out);
                    return false;
                }
            }
        }

        @JavascriptInterface
        public void saveFile(String name, String content) {
            if (!trusted) return;
            runOnUiThread(() -> {
                pendingSave = content;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/json");
                i.putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(i, REQ_SAVE);
                } catch (Exception e) {
                    toast("Не получилось открыть выбор папки");
                }
            });
        }

        @JavascriptInterface
        public void checkUpdate() {
            if (trusted) checkShellUpdate();
        }

        @JavascriptInterface
        public void installUpdate() {
            if (trusted) runOnUiThread(LauncherActivity.this::startUpdate);
        }

        @JavascriptInterface
        public void requestNotifications() {
            if (!trusted) return;
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
                } else {
                    emit("notify", notifyAllowed() ? "granted" : "denied", "");
                }
            });
        }

        @JavascriptInterface
        public void showNotice(String title, String body) {
            if (trusted) showNotification(title, body);
        }
    }
}
