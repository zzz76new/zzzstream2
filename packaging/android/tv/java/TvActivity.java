package vn.zzzstream.app;

import android.app.ActivityManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.speech.RecognizerIntent;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.InputMethodManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.WebViewListener;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import org.json.JSONObject;

public final class TvActivity extends MainActivity {
    private static final String SITE = "https://zzzstream.vercel.app";
    private WebView web;
    private TvLaunchView intro;
    private View skeleton;
    private View errorPanel;
    private long lastHomeBack = -1;
    private boolean skipping;
    private String runtime;
    private boolean hasMessages;

    @Override protected String updatePlatform() {
        return "tv";
    }

    @Override public boolean canShowUpdatePopup() {
        return super.canShowUpdatePopup()
            && errorPanel == null
            && (intro == null || !intro.isAttachedToWindow());
    }

    private final ActivityResultLauncher<Intent> voice = registerForActivityResult(
        new ActivityResultContracts.StartActivityForResult(), result -> {
            Intent data = result.getData();
            if (result.getResultCode() != RESULT_OK || data == null) return;
            var matches = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (matches != null && !matches.isEmpty()) {
                send("voice", JSONObject.quote(matches.get(0)));
            }
        });

    private Intent speechIntent() {
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "vi-VN")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, getString(R.string.tv_voice));
    }

    private void startVoice() {
        try {
            voice.launch(speechIntent());
        } catch (ActivityNotFoundException | SecurityException unavailable) {
            send("keyboard", "0");
        }
    }

    private String readAsset(String file) {
        StringBuilder text = new StringBuilder();
        try (BufferedReader input = new BufferedReader(new InputStreamReader(
                getAssets().open(file), StandardCharsets.UTF_8))) {
            String line;
            while ((line = input.readLine()) != null) text.append(line).append('\n');
            return text.toString();
        } catch (IOException error) {
            throw new IllegalStateException("Missing TV asset " + file, error);
        }
    }

    private boolean trusted() {
        return web != null && web.getUrl() != null && web.getUrl().startsWith(SITE + "/");
    }

    @Override protected void load() {
        web = findViewById(com.getcapacitor.android.R.id.webview);
        web.setBackgroundColor(TvLaunchView.CANVAS);
        var origins = Collections.singleton(SITE);
        hasMessages = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER);
        if (hasMessages) {
            WebViewCompat.addWebMessageListener(web, "ZzzTvHost", origins,
                (view, message, origin, mainFrame, reply) -> {
                    if (!mainFrame || !trusted() || message.getData() == null) return;
                    switch (message.getData()) {
                        case "awake" -> web.setKeepScreenOn(true);
                        case "sleep" -> web.setKeepScreenOn(false);
                        case "keyboard" -> getSystemService(InputMethodManager.class)
                            .showSoftInput(web, InputMethodManager.SHOW_IMPLICIT);
                        case "voice" -> startVoice();
                    }
                });
        }
        ActivityManager manager = getSystemService(ActivityManager.class);
        boolean lite = manager.isLowRamDevice() || manager.getMemoryClass() <= 128;
        boolean speech = hasMessages && speechIntent().resolveActivity(getPackageManager()) != null;
        runtime = "(" + readAsset("tv.js") + ")(" + JSONObject.quote(readAsset("tv.css"))
            + "," + lite + "," + speech + ")";
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, runtime, origins);
        }
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override public void onPageStarted(WebView view) {
                lastHomeBack = -1;
                view.setKeepScreenOn(false);
            }

            @Override public void onPageCommitVisible(WebView view, String url) {
                ready();
            }

            @Override public void onPageLoaded(WebView view) {
                ready();
            }
        });
        super.load();
        web.getSettings().setCacheMode(WebSettings.LOAD_DEFAULT);
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) offline(request.getUrl());
                else super.onReceivedError(view, request, error);
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 500) offline(request.getUrl());
                else if (!request.isForMainFrame()) super.onReceivedHttpError(view, request, response);
            }

            @Override public void doUpdateVisitedHistory(WebView view, String url, boolean reload) {
                super.doUpdateVisitedHistory(view, url, reload);
                lastHomeBack = -1;
                if (!hasMessages) view.setKeepScreenOn(url != null && url.startsWith(SITE + "/xem-phim/"));
            }
        });
    }

    private void ready() {
        if (!trusted() || errorPanel != null) return;
        web.evaluateJavascript("if (!window.ZzzTv) {" + runtime + "}", null);
        if (skeleton != null) {
            View loading = skeleton;
            skeleton = null;
            loading.animate().alpha(0).setDuration(180).withEndAction(() -> remove(loading)).start();
        }
    }

    private void remove(View view) {
        if (view != null && view.getParent() instanceof ViewGroup parent) parent.removeView(view);
    }

    private void overlay(View view) {
        addContentView(view, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void offline(Uri url) {
        if (errorPanel != null) return;
        web.setKeepScreenOn(false);
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        panel.setBackgroundColor(TvLaunchView.CANVAS);
        TextView message = new TextView(this);
        message.setText(R.string.tv_offline);
        message.setTextSize(22);
        message.setTextColor(Color.WHITE);
        panel.addView(message);
        Button retry = new Button(this);
        retry.setAllCaps(false);
        retry.setText(R.string.tv_retry);
        retry.setTextSize(18);
        retry.setTextColor(Color.WHITE);
        var normal = new android.graphics.drawable.GradientDrawable();
        normal.setColor(0xffe50914);
        normal.setCornerRadius(14);
        var focused = new android.graphics.drawable.GradientDrawable();
        focused.setColor(0xffb80710);
        focused.setCornerRadius(14);
        focused.setStroke(5, Color.WHITE);
        var states = new android.graphics.drawable.StateListDrawable();
        states.addState(new int[]{android.R.attr.state_focused}, focused);
        states.addState(new int[]{android.R.attr.state_pressed}, focused);
        states.addState(new int[]{}, normal);
        retry.setBackground(states);
        retry.setPadding(40, 18, 40, 18);
        var retryLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        retryLp.topMargin = 28;
        retry.setOnClickListener(v -> {
            remove(panel);
            errorPanel = null;
            web.requestFocus();
            web.loadUrl(url != null && url.toString().startsWith(SITE + "/") ? url.toString() : SITE + "/");
        });
        panel.addView(retry, retryLp);
        errorPanel = panel;
        overlay(panel);
        retry.requestFocus();
        if (intro != null) intro.skip();
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (web == null) return;
        immersive();
        skeleton = TvLaunchView.skeleton(this);
        overlay(skeleton);
        if (state == null) {
            intro = new TvLaunchView(this);
            overlay(intro);
        }
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (errorPanel != null || !trusted()) {
                    if (web.canGoBack() && errorPanel == null) web.goBack();
                    else homeBack();
                    return;
                }
                web.evaluateJavascript("window.ZzzTv && ZzzTv.back()", answer -> {
                    if (isFinishing() || isDestroyed()) return;
                    if ("\"home\"".equals(answer)) homeBack();
                    else if (!"\"handled\"".equals(answer)) {
                        if (web.canGoBack()) web.goBack();
                        else if (SITE.concat("/").equals(web.getUrl())) homeBack();
                        else web.loadUrl(SITE + "/");
                    }
                });
            }
        });
    }

    private void homeBack() {
        long now = SystemClock.elapsedRealtime();
        if (lastHomeBack >= 0 && now - lastHomeBack <= 2000) finish();
        else {
            lastHomeBack = now;
            Toast.makeText(this, R.string.tv_exit, Toast.LENGTH_SHORT).show();
        }
    }

    private void immersive() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        var bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }

    private void send(String action, String argument) {
        if (trusted()) web.evaluateJavascript("window.ZzzTv && ZzzTv." + action + "(" + argument + ")", null);
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        int key = event.getKeyCode();
        boolean down = event.getAction() == KeyEvent.ACTION_DOWN;
        if (key == KeyEvent.KEYCODE_DPAD_CENTER || key == KeyEvent.KEYCODE_ENTER) {
            if (down && intro != null && intro.isAttachedToWindow()) {
                skipping = true;
                intro.skip();
            }
            if (skipping) {
                if (!down) skipping = false;
                return true;
            }
        }
        if (down && key != KeyEvent.KEYCODE_BACK) lastHomeBack = -1;
        if (errorPanel != null || !trusted()) return super.dispatchKeyEvent(event);
        String action = switch (key) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_HEADSETHOOK -> "toggle";
            case KeyEvent.KEYCODE_MEDIA_PLAY -> "play";
            case KeyEvent.KEYCODE_MEDIA_PAUSE -> "pause";
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> "forward";
            case KeyEvent.KEYCODE_MEDIA_REWIND -> "rewind";
            case KeyEvent.KEYCODE_MEDIA_NEXT, KeyEvent.KEYCODE_CHANNEL_UP -> "next";
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS, KeyEvent.KEYCODE_CHANNEL_DOWN -> "previous";
            case KeyEvent.KEYCODE_MEDIA_STOP -> "stop";
            case KeyEvent.KEYCODE_MENU -> "menu";
            case KeyEvent.KEYCODE_SEARCH -> "keyboard";
            case KeyEvent.KEYCODE_VOICE_ASSIST -> "voice";
            default -> null;
        };
        if (action == null) return super.dispatchKeyEvent(event);
        if (down && (event.getRepeatCount() == 0 || action.equals("forward") || action.equals("rewind"))) {
            if (action.equals("voice")) startVoice();
            else send("remote", JSONObject.quote(action) + "," + event.getRepeatCount());
        }
        return true;
    }

    @Override public void onPause() {
        if (web != null) web.setKeepScreenOn(false);
        send("pause", "0");
        super.onPause();
    }
}
