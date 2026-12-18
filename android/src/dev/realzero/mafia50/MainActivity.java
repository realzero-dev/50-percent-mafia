package dev.realzero.mafia50;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.DialogInterface;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class MainActivity extends Activity {
    private static final String HOME = "https://five0-percent-mafia.onrender.com/";
    private static final String HOST = "five0-percent-mafia.onrender.com";
    private WebView game;
    private LinearLayout offline;
    private boolean failed = false;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.BLACK);
        getWindow().setNavigationBarColor(Color.BLACK);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(20, 32, 30));
        game = new WebView(this);
        game.setBackgroundColor(Color.rgb(20, 32, 30));
        game.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setUserAgentString(settings.getUserAgentString() + " Mafia50Android/0.3.6");
        game.setWebChromeClient(new WebChromeClient());
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && HOST.equalsIgnoreCase(uri.getHost())) return false;
                if (request.hasGesture() && "https".equals(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) {}
                }
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                failed = false;
                offline.setVisibility(View.GONE);
                game.setVisibility(View.VISIBLE);
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showOffline();
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 500) showOffline();
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!failed) offline.setVisibility(View.GONE);
                immersive();
            }
        });
        offline = new LinearLayout(this);
        offline.setOrientation(LinearLayout.VERTICAL);
        offline.setGravity(Gravity.CENTER);
        offline.setPadding(32, 18, 32, 18);
        offline.setBackgroundColor(Color.rgb(20, 32, 30));
        TextView title = new TextView(this);
        title.setText("게임 서버에 연결하지 못했습니다");
        title.setTextSize(21);
        title.setTextColor(Color.rgb(238, 240, 224));
        title.setGravity(Gravity.CENTER);
        offline.addView(title);
        TextView hint = new TextView(this);
        hint.setText("인터넷 연결을 확인하고 다시 시도하세요.");
        hint.setTextColor(Color.LTGRAY);
        hint.setGravity(Gravity.CENTER);
        hint.setPadding(0,12,0,12);
        offline.addView(hint);
        Button retry = new Button(this);
        retry.setText("다시 연결");
        retry.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { game.loadUrl(HOME); }
        });
        offline.addView(retry);
        offline.setVisibility(View.GONE);
        root.addView(game, new FrameLayout.LayoutParams(-1,-1));
        root.addView(offline, new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        immersive();
        if (saved == null || game.restoreState(saved) == null) game.loadUrl(HOME);
    }
    private void showOffline() { failed = true; offline.setVisibility(View.VISIBLE); }
    private void immersive() {
        final Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = w.getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) immersive();
    }
    @Override protected void onResume() { super.onResume(); immersive(); }
    @Override protected void onSaveInstanceState(Bundle out) { game.saveState(out); super.onSaveInstanceState(out); }
    @Override public void onBackPressed() {
        if (offline.getVisibility() != View.VISIBLE && game.canGoBack()) { game.goBack(); return; }
        new AlertDialog.Builder(this).setTitle("50% 마피아").setMessage("앱을 종료하시겠습니까?")
            .setNegativeButton("계속 플레이", null).setPositiveButton("종료", new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int which) { finish(); }
            }).show();
    }
    @Override protected void onDestroy() {
        if (game != null) { game.stopLoading(); game.destroy(); }
        super.onDestroy();
    }
}
