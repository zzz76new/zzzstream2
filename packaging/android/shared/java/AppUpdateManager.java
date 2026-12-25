package vn.zzzstream.app;

import android.app.Activity;
import android.app.Dialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.json.JSONArray;
import org.json.JSONObject;

final class AppUpdateManager {
    private static final String SITE = "https://zzzstream.vercel.app";
    private static final String UPDATE_API = SITE + "/api/app-update";
    private static final String GITHUB_RELEASES_API = "https://api.github.com/repos/zzz76new/zzzstream2/releases?per_page=12";
    private static final String UPDATES_DIR = "updates";
    private static final String APK_FILE = "zzzstream-update.apk";
    private static final int MAX_REDIRECTS = 5;
    private static final int MAX_WAIT_RETRIES = 20;

    private static final Pattern VERSION_CODE_OVERRIDE = Pattern.compile("<!--\\s*versionCode\\s*:\\s*(\\d+)\\s*-->", Pattern.CASE_INSENSITIVE);
    private static final Pattern SEMVER = Pattern.compile("^(0|[1-9]\\d{0,2})\\.(0|[1-9]\\d{0,2})\\.(0|[1-9]\\d{0,2})(?:-[0-9A-Za-z.-]+)?$");
    private static final Pattern BULLET = Pattern.compile("^[-*•]\\s+(.+)$");
    private static final Pattern TV_APK = Pattern.compile("(AndroidTV|Tivi).*\\.apk$", Pattern.CASE_INSENSITIVE);
    private static final Pattern MOBILE_APK = Pattern.compile("(Mobile|DienThoai).*\\.apk$", Pattern.CASE_INSENSITIVE);

    private static final Set<String> DISMISSED_TAGS = new HashSet<>();

    interface Host {
        boolean canShowUpdatePopup();
        void requestUnknownSourcesPermission(Intent intent);
        WebView getAppWebView();
    }

    static final class UpdateInfo {
        final String tag;
        final String versionName;
        final long versionCode;
        final String downloadUrl;
        final List<String> changelog;

        UpdateInfo(String tag, String versionName, long versionCode, String downloadUrl, List<String> changelog) {
            this.tag = tag;
            this.versionName = versionName;
            this.versionCode = versionCode;
            this.downloadUrl = downloadUrl;
            this.changelog = changelog;
        }
    }

    private final Activity activity;
    private final Host host;
    private final String platform;
    private final boolean isTv;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelled = new AtomicBoolean(false);
    private final AtomicBoolean checked = new AtomicBoolean(false);

    private Dialog dialog;
    private File pendingApk;
    private TextView statusView;
    private TextView sizeView;
    private TextView errorView;
    private ProgressBar progressBar;
    private Button primaryButton;
    private Button secondaryButton;
    private boolean downloading;
    private int waitRetries;

    AppUpdateManager(Activity activity, Host host, String platform) {
        this.activity = activity;
        this.host = host;
        this.platform = platform;
        this.isTv = "tv".equals(platform);
    }

    void checkOnLaunch() {
        if (!checked.compareAndSet(false, true)) return;
        final long installedCode = getInstalledVersionCode();
        if (installedCode <= 0) return;

        executor.execute(() -> {
            UpdateInfo latest = fetchFromApi();
            if (latest == null) latest = fetchFromGithub();
            if (latest == null || latest.versionCode <= installedCode || latest.downloadUrl.isEmpty()) return;
            if (!isAllowedDownloadUrl(latest.downloadUrl)) return;
            final UpdateInfo found = latest;
            main.post(() -> tryShowWhenReady(found));
        });
    }

    void onUnknownSourcesResult() {
        File apk = pendingApk;
        if (apk == null || !apk.exists()) return;
        if (Build.VERSION.SDK_INT < 26 || activity.getPackageManager().canRequestPackageInstalls()) {
            pendingApk = null;
            launchInstaller(apk);
        } else {
            Toast.makeText(activity, "Chưa cấp quyền cài đặt ứng dụng không rõ nguồn gốc.", Toast.LENGTH_LONG).show();
        }
    }

    void destroy() {
        cancelled.set(true);
        main.removeCallbacksAndMessages(null);
        dismissDialogQuietly();
        executor.shutdownNow();
    }

    private long getInstalledVersionCode() {
        try {
            PackageInfo info = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= 28) return info.getLongVersionCode();
            return info.versionCode;
        } catch (PackageManager.NameNotFoundException ignored) {
            return 0;
        }
    }

    private UpdateInfo fetchFromApi() {
        HttpURLConnection conn = null;
        try {
            conn = openJsonConnection(UPDATE_API);
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) return null;
            JSONObject root = new JSONObject(readStream(conn.getInputStream()));
            JSONObject item = root.optJSONObject(platform);
            if (item == null) return null;
            String tag = item.optString("tag", "").trim();
            String version = item.optString("version", "").trim();
            String downloadUrl = item.optString("downloadUrl", "").trim();
            long versionCode = item.optLong("versionCode", 0);
            if (versionCode <= 0) versionCode = computeVersionCode(tag, null);
            List<String> notes = new ArrayList<>();
            JSONArray list = item.optJSONArray("changelog");
            if (list != null) {
                for (int i = 0; i < list.length() && notes.size() < 4; i++) {
                    String line = list.optString(i, "").trim();
                    if (!line.isEmpty()) notes.add(line);
                }
            }
            if (notes.isEmpty()) notes.add("Cập nhật giao diện, hiệu năng và sửa lỗi mới nhất.");
            if (tag.isEmpty() || version.isEmpty() || downloadUrl.isEmpty() || versionCode <= 0) return null;
            return new UpdateInfo(tag, version, versionCode, downloadUrl, notes);
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private UpdateInfo fetchFromGithub() {
        HttpURLConnection conn = null;
        try {
            conn = openJsonConnection(GITHUB_RELEASES_API);
            conn.setRequestProperty("Accept", "application/vnd.github+json");
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) return null;
            JSONArray releases = new JSONArray(readStream(conn.getInputStream()));
            Pattern targetPattern = isTv ? TV_APK : MOBILE_APK;
            for (int i = 0; i < releases.length(); i++) {
                JSONObject release = releases.optJSONObject(i);
                if (release == null || release.optBoolean("draft") || release.optBoolean("prerelease")) continue;
                JSONArray assets = release.optJSONArray("assets");
                if (assets == null) continue;
                for (int j = 0; j < assets.length(); j++) {
                    JSONObject asset = assets.optJSONObject(j);
                    if (asset == null) continue;
                    String name = asset.optString("name", "");
                    String url = asset.optString("browser_download_url", "").trim();
                    if (targetPattern.matcher(name).find() && !url.isEmpty()) {
                        String tag = release.optString("tag_name", "").trim();
                        String body = release.optString("body", "");
                        String version = normalizeVersion(tag);
                        long code = computeVersionCode(tag, body);
                        if (tag.isEmpty() || version.isEmpty() || code <= 0) continue;
                        return new UpdateInfo(tag, version, code, url, parseChangelog(body));
                    }
                }
            }
            return null;
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private HttpURLConnection openJsonConnection(String rawUrl) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(rawUrl).openConnection();
        conn.setConnectTimeout(5000);
        conn.setReadTimeout(6000);
        conn.setRequestProperty("User-Agent", "ZzzStream-Android-Updater");
        conn.setInstanceFollowRedirects(true);
        return conn;
    }

    private String readStream(InputStream stream) throws IOException {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) sb.append(line);
        }
        return sb.toString();
    }

    private static String normalizeVersion(String tag) {
        String clean = tag.trim();
        if (clean.startsWith("tv-")) clean = clean.substring(3);
        else if (clean.startsWith("mobile-")) clean = clean.substring(7);
        if (clean.startsWith("v") || clean.startsWith("V")) clean = clean.substring(1);
        return clean.trim();
    }

    private static long computeVersionCode(String tag, String body) {
        if (body != null) {
            Matcher override = VERSION_CODE_OVERRIDE.matcher(body);
            if (override.find()) {
                try {
                    long parsed = Long.parseLong(override.group(1));
                    if (parsed > 0) return parsed;
                } catch (NumberFormatException ignored) { /* Fall back to semver */ }
            }
        }
        Matcher m = SEMVER.matcher(normalizeVersion(tag));
        if (!m.matches()) return 0;
        long major = Long.parseLong(m.group(1));
        long minor = Long.parseLong(m.group(2));
        long patch = Long.parseLong(m.group(3));
        return major * 1_000_000L + minor * 1_000L + patch + 1L;
    }

    private static List<String> parseChangelog(String body) {
        List<String> items = new ArrayList<>();
        if (body != null) {
            for (String rawLine : body.split("\\r?\\n")) {
                Matcher m = BULLET.matcher(rawLine.trim());
                if (!m.matches()) continue;
                String text = m.group(1).replace("**", "").replace("`", "").trim();
                if (!text.isEmpty()) items.add(text);
                if (items.size() >= 4) break;
            }
        }
        if (items.isEmpty()) items.add("Cập nhật giao diện, hiệu năng và sửa lỗi mới nhất.");
        return items;
    }

    private static boolean isAllowedDownloadUrl(String rawUrl) {
        try {
            URL url = new URL(rawUrl);
            if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
            String host = url.getHost().toLowerCase(Locale.ROOT);
            return host.equals("github.com")
                || host.endsWith(".github.com")
                || host.endsWith(".githubusercontent.com");
        } catch (Exception ignored) {
            return false;
        }
    }

    private void tryShowWhenReady(UpdateInfo info) {
        if (activity.isFinishing() || activity.isDestroyed() || DISMISSED_TAGS.contains(info.tag)) return;
        if (dialog != null && dialog.isShowing()) return;

        WebView web = host.getAppWebView();
        String url = web != null ? web.getUrl() : null;
        // Never interrupt playback when user already navigated to the watch screen.
        if (url != null && url.startsWith(SITE + "/xem-phim/")) return;

        if (!host.canShowUpdatePopup()) {
            if (waitRetries < MAX_WAIT_RETRIES) {
                waitRetries++;
                main.postDelayed(() -> tryShowWhenReady(info), 450);
            }
            return;
        }

        if (web != null) {
            web.evaluateJavascript(
                "Array.from(document.querySelectorAll('video')).some(function(v){return !v.paused && !v.ended;})",
                result -> {
                    if (activity.isFinishing() || activity.isDestroyed() || DISMISSED_TAGS.contains(info.tag)) return;
                    if ("true".equals(result)) return;
                    String latestUrl = web.getUrl();
                    if (latestUrl != null && latestUrl.startsWith(SITE + "/xem-phim/")) return;
                    showDialog(info);
                });
        } else {
            showDialog(info);
        }
    }

    private void showDialog(UpdateInfo info) {
        if (activity.isFinishing() || activity.isDestroyed()) return;
        dismissDialogQuietly();
        cancelled.set(false);
        downloading = false;

        dialog = new Dialog(activity);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        dialog.setCanceledOnTouchOutside(false);

        LinearLayout card = new LinearLayout(activity);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(20), dp(18), dp(20), dp(18));
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(isTv ? 0xff0a0a0a : 0xff1b1b21);
        cardBg.setCornerRadius(dp(16));
        cardBg.setStroke(dp(isTv ? 2 : 1), isTv ? 0xffe50914 : 0x73e11d48);
        card.setBackground(cardBg);

        TextView title = new TextView(activity);
        title.setText("Có bản cập nhật mới (" + (isTv ? "Android TV" : "Android Mobile") + ")");
        title.setTextColor(isTv ? Color.WHITE : 0xffe4e1ea);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, isTv ? 20 : 17);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        card.addView(title);

        TextView versionText = new TextView(activity);
        versionText.setText("Phiên bản v" + info.versionName + " (mã " + info.versionCode + ")");
        versionText.setTextColor(isTv ? 0xffe50914 : 0xffffb3b6);
        versionText.setTextSize(TypedValue.COMPLEX_UNIT_SP, isTv ? 15 : 14);
        LinearLayout.LayoutParams versionLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        versionLp.topMargin = dp(6);
        card.addView(versionText, versionLp);

        ScrollView scroll = new ScrollView(activity);
        LinearLayout notesBox = new LinearLayout(activity);
        notesBox.setOrientation(LinearLayout.VERTICAL);
        notesBox.setPadding(dp(12), dp(10), dp(12), dp(10));
        GradientDrawable notesBg = new GradientDrawable();
        notesBg.setColor(isTv ? Color.BLACK : 0x4d000000);
        notesBg.setCornerRadius(dp(12));
        if (isTv) notesBg.setStroke(dp(1), 0xff262626);
        notesBox.setBackground(notesBg);
        for (String item : info.changelog) {
            TextView line = new TextView(activity);
            line.setText("• " + item);
            line.setTextColor(isTv ? 0xffd4d4d4 : 0xffd4d1dc);
            line.setTextSize(TypedValue.COMPLEX_UNIT_SP, isTv ? 14 : 13);
            line.setLineSpacing(dp(2), 1f);
            LinearLayout.LayoutParams lineLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lineLp.bottomMargin = dp(4);
            notesBox.addView(line, lineLp);
        }
        scroll.addView(notesBox);
        LinearLayout.LayoutParams scrollLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        scrollLp.topMargin = dp(12);
        card.addView(scroll, scrollLp);

        statusView = new TextView(activity);
        statusView.setTextColor(isTv ? Color.WHITE : 0xffe4e1ea);
        statusView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        statusView.setVisibility(View.GONE);
        LinearLayout.LayoutParams statusLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        statusLp.topMargin = dp(12);
        card.addView(statusView, statusLp);

        progressBar = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setProgress(0);
        progressBar.setProgressTintList(ColorStateList.valueOf(0xffe50914));
        progressBar.setProgressBackgroundTintList(ColorStateList.valueOf(isTv ? 0xff262626 : 0xff3f3f46));
        progressBar.setVisibility(View.GONE);
        LinearLayout.LayoutParams barLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(10));
        barLp.topMargin = dp(6);
        card.addView(progressBar, barLp);

        sizeView = new TextView(activity);
        sizeView.setTextColor(isTv ? 0xffa3a3a3 : 0xffacaab2);
        sizeView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        sizeView.setVisibility(View.GONE);
        LinearLayout.LayoutParams sizeLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sizeLp.topMargin = dp(4);
        card.addView(sizeView, sizeLp);

        errorView = new TextView(activity);
        errorView.setTextColor(isTv ? 0xffe50914 : 0xffffb3b6);
        errorView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        errorView.setVisibility(View.GONE);
        LinearLayout.LayoutParams errLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        errLp.topMargin = dp(8);
        card.addView(errorView, errLp);

        LinearLayout actions = new LinearLayout(activity);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams actionsLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        actionsLp.topMargin = dp(16);

        primaryButton = makeButton("Cập nhật ngay", true);
        secondaryButton = makeButton("Để sau", false);

        LinearLayout.LayoutParams primaryLp = new LinearLayout.LayoutParams(0, dp(48), 1f);
        primaryLp.setMarginEnd(dp(8));
        LinearLayout.LayoutParams secondaryLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, dp(48));
        secondaryButton.setMinWidth(dp(104));

        actions.addView(primaryButton, primaryLp);
        actions.addView(secondaryButton, secondaryLp);
        card.addView(actions, actionsLp);

        primaryButton.setOnClickListener(v -> startDownload(info));
        secondaryButton.setOnClickListener(v -> {
            if (downloading) cancelled.set(true);
            else DISMISSED_TAGS.add(info.tag);
            dismissDialogQuietly();
        });
        dialog.setOnCancelListener(d -> {
            if (downloading) cancelled.set(true);
            else DISMISSED_TAGS.add(info.tag);
        });

        dialog.setContentView(card);
        Window window = dialog.getWindow();
        if (window != null) {
            window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
            int screenW = activity.getResources().getDisplayMetrics().widthPixels;
            int width = Math.min(dp(isTv ? 500 : 420), Math.round(screenW * (isTv ? 0.72f : 0.90f)));
            window.setLayout(width, ViewGroup.LayoutParams.WRAP_CONTENT);
            WindowManager.LayoutParams wlp = window.getAttributes();
            wlp.dimAmount = isTv ? 0.85f : 0.72f;
            window.setAttributes(wlp);
        }
        dialog.show();
        primaryButton.requestFocus();
    }

    private Button makeButton(String text, boolean primary) {
        Button button = new Button(activity);
        button.setAllCaps(false);
        button.setText(text);
        button.setTextColor(primary || isTv ? Color.WHITE : 0xffe4e1ea);
        button.setTextSize(TypedValue.COMPLEX_UNIT_SP, isTv ? 15 : 14);
        button.setTypeface(primary ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        button.setPadding(dp(14), 0, dp(14), 0);
        button.setFocusable(true);

        GradientDrawable normal = new GradientDrawable();
        normal.setColor(primary ? (isTv ? 0xffe50914 : 0xffe11d48) : (isTv ? 0xff141414 : 0x1affffff));
        normal.setCornerRadius(dp(12));
        if (!primary) normal.setStroke(dp(1), isTv ? 0xff333333 : 0x33ffffff);

        GradientDrawable focused = new GradientDrawable();
        focused.setColor(primary ? (isTv ? 0xffb80710 : 0xffbe123c) : (isTv ? 0xff1f1f1f : 0x33ffffff));
        focused.setCornerRadius(dp(12));
        focused.setStroke(dp(3), !primary && isTv ? 0xffe50914 : Color.WHITE);

        StateListDrawable states = new StateListDrawable();
        states.addState(new int[]{android.R.attr.state_focused}, focused);
        states.addState(new int[]{android.R.attr.state_pressed}, focused);
        states.addState(new int[]{}, normal);
        button.setBackground(states);
        return button;
    }

    private void startDownload(UpdateInfo info) {
        if (downloading) return;
        downloading = true;
        cancelled.set(false);
        errorView.setVisibility(View.GONE);
        statusView.setVisibility(View.VISIBLE);
        statusView.setText("Đang tải bản cập nhật...");
        progressBar.setVisibility(View.VISIBLE);
        progressBar.setIndeterminate(true);
        sizeView.setVisibility(View.GONE);
        primaryButton.setEnabled(false);
        primaryButton.setAlpha(0.55f);
        secondaryButton.setText("Huỷ");
        secondaryButton.requestFocus();

        executor.execute(() -> {
            File dir = new File(activity.getCacheDir(), UPDATES_DIR);
            if (!dir.exists() && !dir.mkdirs()) {
                postDownloadError("Không thể tạo thư mục tạm để tải APK.");
                return;
            }
            File part = new File(dir, APK_FILE + ".part");
            File target = new File(dir, APK_FILE);
            HttpURLConnection conn = null;
            try {
                conn = openDownloadWithRedirects(info.downloadUrl);
                int status = conn.getResponseCode();
                if (status != HttpURLConnection.HTTP_OK) {
                    postDownloadError("Máy chủ trả về mã lỗi " + status + ".");
                    return;
                }
                long total = conn.getContentLengthLong();
                long downloaded = 0;
                long lastUiUpdate = 0;
                byte[] buffer = new byte[16 * 1024];

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(part)) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelled.get()) {
                            part.delete();
                            return;
                        }
                        out.write(buffer, 0, read);
                        downloaded += read;
                        long now = System.currentTimeMillis();
                        if (now - lastUiUpdate >= 80 || downloaded == total) {
                            lastUiUpdate = now;
                            final long bytes = downloaded;
                            final long all = total;
                            main.post(() -> updateProgress(bytes, all));
                        }
                    }
                    out.flush();
                }

                if (cancelled.get()) {
                    part.delete();
                    return;
                }
                if (target.exists()) target.delete();
                if (!part.renameTo(target)) {
                    postDownloadError("Không thể lưu tệp cài đặt APK.");
                    return;
                }
                main.post(() -> {
                    downloading = false;
                    dismissDialogQuietly();
                    installApk(target);
                });
            } catch (Exception error) {
                part.delete();
                if (!cancelled.get()) {
                    postDownloadError("Tải bản cập nhật thất bại. Vui lòng thử lại.");
                }
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private HttpURLConnection openDownloadWithRedirects(String initialUrl) throws IOException {
        String current = initialUrl;
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            if (!isAllowedDownloadUrl(current)) {
                throw new IOException("Disallowed download host");
            }
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(20000);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("User-Agent", "ZzzStream-Android-Updater");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307 || code == 308) {
                String next = conn.getHeaderField("Location");
                conn.disconnect();
                if (next == null || next.isEmpty()) throw new IOException("Empty redirect");
                current = new URL(new URL(current), next).toString();
                continue;
            }
            return conn;
        }
        throw new IOException("Too many redirects");
    }

    private void updateProgress(long downloaded, long total) {
        if (dialog == null || !dialog.isShowing()) return;
        if (total > 0) {
            int pct = (int) Math.min(100, Math.round(downloaded * 100.0 / total));
            progressBar.setIndeterminate(false);
            progressBar.setProgress(pct);
            statusView.setText("Đang tải bản cập nhật... " + pct + "%");
            sizeView.setVisibility(View.VISIBLE);
            sizeView.setText(formatMb(downloaded) + " / " + formatMb(total));
        } else {
            progressBar.setIndeterminate(true);
            statusView.setText("Đang tải bản cập nhật...");
            sizeView.setVisibility(View.VISIBLE);
            sizeView.setText(formatMb(downloaded));
        }
    }

    private void postDownloadError(String message) {
        main.post(() -> {
            downloading = false;
            if (dialog == null || !dialog.isShowing()) return;
            progressBar.setVisibility(View.GONE);
            sizeView.setVisibility(View.GONE);
            statusView.setVisibility(View.GONE);
            errorView.setVisibility(View.VISIBLE);
            errorView.setText(message);
            primaryButton.setEnabled(true);
            primaryButton.setAlpha(1f);
            primaryButton.setText("Thử lại");
            secondaryButton.setText("Để sau");
            primaryButton.requestFocus();
        });
    }

    private void installApk(File apk) {
        if (activity.isFinishing() || activity.isDestroyed()) return;
        if (Build.VERSION.SDK_INT >= 26 && !activity.getPackageManager().canRequestPackageInstalls()) {
            pendingApk = apk;
            Toast.makeText(activity, "Vui lòng bật cho phép cài đặt từ nguồn này để cập nhật.", Toast.LENGTH_LONG).show();
            try {
                Intent settings = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName()));
                host.requestUnknownSourcesPermission(settings);
            } catch (ActivityNotFoundException ignored) {
                Toast.makeText(activity, "Không mở được cài đặt quyền cài APK.", Toast.LENGTH_LONG).show();
            }
            return;
        }
        launchInstaller(apk);
    }

    private void launchInstaller(File apk) {
        try {
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", apk);
            Intent install = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(install);
        } catch (Exception ignored) {
            Toast.makeText(activity, "Không mở được trình cài đặt APK.", Toast.LENGTH_LONG).show();
        }
    }

    private void dismissDialogQuietly() {
        if (dialog != null) {
            try {
                if (dialog.isShowing()) dialog.dismiss();
            } catch (Exception ignored) { /* Window already detached */ }
            dialog = null;
        }
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, value, activity.getResources().getDisplayMetrics()));
    }

    private static String formatMb(long bytes) {
        return String.format(Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0));
    }
}
