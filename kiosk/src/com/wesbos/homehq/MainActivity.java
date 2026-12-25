package com.wesbos.homehq;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.CertificateException;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;
import java.net.URL;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Full-screen kiosk WebView for the Home HQ wall tablet.
 * - Immersive mode hides the status + navigation bars (true 1280x800).
 * - Controls: hold two fingers still on the screen for 1.5s for launcher/settings/Wi-Fi/reload.
 *   Optional single-tap Menu button: launch with --ez menu_button true (false removes it).
 * - Offline: a failed page load shows a native screen instead of WebView's error page (which
 *   prints the full URL, including any token in it). With no Wi-Fi it offers Wi-Fi settings.
 * - Remote debugging is OFF unless launched with the debug extra (every app on this device
 *   gets root, so the devtools socket should only exist while actively debugging):
 *     adb shell am start -n com.wesbos.homehq/.MainActivity --ez debug true
 * - Launch with a URL: adb shell am start -a android.intent.action.VIEW -d <url> -n com.wesbos.homehq/.MainActivity
 * - Set the saved URL, used on every later launch: adb shell am start -n com.wesbos.homehq/.MainActivity --es url <url>
 * - A site bundled at build time (KIOSK_SITE) is answered at http://127.0.0.1:8765/ from the
 *   APK's assets/site/, with no server; every other URL goes to the network as usual.
 * - Offer the kiosk as a Home app (--ez home false undoes it), then pick it:
 *     adb shell am start -n com.wesbos.homehq/.MainActivity --ez home true
 *     adb shell cmd package set-home-activity com.wesbos.homehq/.Home
 * - Or keep the vendor Home app and open the kiosk after boot (--ez boot false undoes it; Android 10+
 *   also needs: adb shell appops set com.wesbos.homehq SYSTEM_ALERT_WINDOW allow):
 *     adb shell am start -n com.wesbos.homehq/.MainActivity --ez boot true
 * - Wi-Fi with a sign-in page (captive portal): when the dashboard can't load on Wi-Fi, the kiosk
 *   checks for one and shows it, so the terms can be accepted; then it returns to the dashboard.
 */
public class MainActivity extends Activity {
  static final String TAG = "HomeHQ";
  static final String DEFAULT_URL = "http://127.0.0.1:8765/";
  static final String PREFS = "kiosk";
  static final String PREF_URL = "url";
  static final String PREF_UPLOAD_KEY = "upload_key";
  static final String PREF_MENU_BUTTON = "menu_button";
  static final String PREF_BOOTANIM_EXIT = "bootanim_exit";
  static final long EXIT_HOLD_MS = 1500;
  static final int CANCEL_POINTER_IDS = 10; // touch ids 0-9
  static final long RETRY_MS = 5000;
  static final long STALL_MS = 15000;
  static final long NAV_CHECK_MS = 5000;
  static final long NAV_REBIND_MS = 1000;
  static final float EXIT_SLOP_PX = 60;
  static final String LOCAL_HOST = "127.0.0.1";
  static final int LOCAL_PORT = 8765;
  static final String LOCAL_ASSETS = "site";
  // Android's own captive portal check: 204 when online, anything else when a portal answers.
  // Plain HTTP so a portal can redirect it, and so it works before the clock is set.
  static final String PORTAL_PROBE = "http://connectivitycheck.gstatic.com/generate_204";
  static final int PROBE_TIMEOUT_MS = 10000;
  static final long PORTAL_CHECK_MS = 5000;
  static final long PORTAL_GIVE_UP_MS = 10 * 60 * 1000;
  static final int PROBE_ONLINE = 0, PROBE_PORTAL = 1, PROBE_FAILED = 2;
  static final long TIME_NUDGE_MS = 60 * 1000;

  private WebView web;
  private Button menuButton;
  private Thread bootanimThread;
  private final Handler handler = new Handler(Looper.getMainLooper());
  // Not cleared in onDestroy, so a navigation rebind that has started always finishes.
  private final Handler rebindHandler = new Handler(Looper.getMainLooper());
  private final int[] exitIds = new int[2];
  private final float[] exitX = new float[2];
  private final float[] exitY = new float[2];
  private boolean exitArmed;
  private String retryUrl;
  private String mainUrl;
  private boolean pageFailed;
  // A retry is queued: keep the offline screen up until it runs, even if the failed load "finishes".
  private boolean retryPending;
  private boolean resumed;
  private LinearLayout offline;
  private TextView offlineTitle, offlineText;
  private Button signIn;
  // Captive portal: found by the last probe, on screen, closed by the owner, or its page failed.
  private boolean probing, portalFound, portalMode, portalDismissed, portalFailed;
  private long portalSince;
  private long lastTimeNudge = -TIME_NUDGE_MS;
  private LinearLayout portalBar;
  private TextView portalText;

  private final Runnable retry = new Runnable() {
    @Override
    public void run() {
      if (!resumed) return;
      retryPending = false;
      if (retryUrl == null) return;
      load(retryUrl);
      // A retry started while Wi-Fi is joining can hang for about a minute with no error and no
      // finish, so no further retry is posted. Start a new one if it is still pending.
      handler.removeCallbacks(stall);
      handler.postDelayed(stall, STALL_MS);
    }
  };

  private final Runnable stall = new Runnable() {
    @Override
    public void run() {
      if (!resumed || retryUrl == null || offline.getVisibility() != View.VISIBLE) return;
      Log.w(TAG, "Retry still pending after " + STALL_MS + " ms, starting a new one");
      retry.run();
    }
  };

  // On frames that start Wi-Fi after boot, the error screen is up when Wi-Fi connects. Retry then,
  // and correct the "Connect to Wi-Fi?" text, instead of waiting for the next error.
  private final BroadcastReceiver networkChange = new BroadcastReceiver() {
    @Override
    public void onReceive(Context context, Intent intent) {
      if (!resumed || retryUrl == null || offline.getVisibility() != View.VISIBLE || !wifiConnected()) return;
      Log.i(TAG, "Wi-Fi connected or clock changed, retrying now");
      showOffline();
      handler.removeCallbacks(retry);
      handler.removeCallbacks(stall);
      retryPending = true;
      handler.post(retry);
    }
  };

  // While the sign-in page is up, check every few seconds whether the frame is online yet.
  private final Runnable portalCheck = this::checkPortal;

  private final Runnable showControls = new Runnable() {
    @Override
    public void run() {
      exitArmed = false;
      handler.removeCallbacks(showControls);
      Log.i(TAG, "Opening kiosk controls");
      cancelPageTouches();
      new AlertDialog.Builder(MainActivity.this)
          .setTitle("Home HQ")
          .setItems(new String[] {"Open launcher", "Android settings", "Wi-Fi settings", "Reload dashboard"},
              (dialog, which) -> {
                if (which == 0) openLauncher();
                else if (which == 1) startActivity(new Intent(Settings.ACTION_SETTINGS));
                else if (which == 2) openWifiSettings();
                else web.reload();
              })
          .setNegativeButton("Back to dashboard", null).show();
    }
  };

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    applyDebugFlag(getIntent());
    applyHomeFlag(getIntent());
    applyBootanimFlag(getIntent());
    applyBootFlag(getIntent());
    keepNavigationEnabled();
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        | WindowManager.LayoutParams.FLAG_FULLSCREEN);

    startUploadServer();
    if (getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean(PREF_UPDATE_PENDING, false)) handler.postDelayed(this::rollbackIfUnconfirmed, UPDATE_CONFIRM_MS);
    else dropUpdateOlderThanApp();

    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setUseWideViewPort(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    // Keep navigation inside the kiosk. When the kiosk starts at boot before Wi-Fi is up, the
    // first load fails and would stay on the error page, so retry failed main-frame loads.
    // The offline screen covers WebView's error page until a load succeeds.
    web.setWebViewClient(new WebViewClient() {
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
        Uri u = req.getUrl();
        if (u != null && "POST".equals(req.getMethod()) && LOCAL_HOST.equals(u.getHost())
            && u.getPort() == LOCAL_PORT && "/__delete-photo".equals(u.getPath())) {
          return deletePhoto(u.getQueryParameter("p"));
        }
        return localAsset(u);
      }

      @Override
      public void onPageStarted(WebView view, String url, Bitmap icon) {
        pageFailed = false;
        mainUrl = url;
      }

      @Override
      public void onPageCommitVisible(WebView view, String url) {
        // The retry reached the server and is drawing; let a slow page finish.
        handler.removeCallbacks(stall);
      }

      @Override
      public void onPageFinished(WebView view, String url) {
        if (!pageFailed && !retryPending) {
          offline.setVisibility(View.GONE);
          handler.removeCallbacks(stall);
        }
      }

      @Override
      @SuppressWarnings("deprecation")
      public void onReceivedError(WebView view, int code, String desc, String failingUrl) {
        if (portalMode) {
          // The sign-in page itself didn't load; the next portal check loads it again.
          Log.w(TAG, "Wi-Fi sign-in page failed (" + desc + ")");
          portalFailed = true;
          return;
        }
        Log.w(TAG, "Load failed (" + desc + "), retrying in " + RETRY_MS + " ms");
        pageFailed = true;
        showOffline();
        retryUrl = failingUrl;
        handler.removeCallbacks(retry);
        handler.removeCallbacks(stall);
        retryPending = true;
        if (resumed) handler.postDelayed(retry, RETRY_MS);
      }

      @Override
      public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse res) {
        // A hosting proxy answers with its own error page while the app restarts or deploys
        // ("upstream connect error ... 503"). That page has no reload code of its own, so the kiosk
        // would show it until someone reloads by hand. Treat a 5xx on the page itself as a failed load.
        if (!req.isForMainFrame() || res.getStatusCode() < 500 || res.getStatusCode() >= 600) return;
        Log.w(TAG, "Page answered HTTP " + res.getStatusCode() + ", retrying in " + RETRY_MS + " ms");
        pageFailed = true;
        showOffline();
        retryUrl = req.getUrl().toString();
        handler.removeCallbacks(retry);
        handler.removeCallbacks(stall);
        retryPending = true;
        if (resumed) handler.postDelayed(retry, RETRY_MS);
      }

      @Override
      public void onReceivedSslError(WebView view, SslErrorHandler h, SslError error) {
        // Never bypass a certificate error. Frames without a clock battery boot with an old date
        // after a power cut, so every certificate looks invalid until network time arrives. Treat
        // it as a failed load and retry the saved page until the clock is right.
        h.cancel();
        // Images and scripts report certificate errors here too. Android 6 doesn't trust every
        // CA, so one such image must not cover a working page; only the page itself counts.
        if (mainUrl != null && !mainUrl.equals(error.getUrl())) {
          Log.w(TAG, "Certificate error " + error.getPrimaryError() + " on a subresource; blocked");
          return;
        }
        if (portalMode) {
          Log.w(TAG, "Certificate error " + error.getPrimaryError() + " on the Wi-Fi sign-in page");
          portalFailed = true;
          portalText.setText("This Wi-Fi's sign-in page has a certificate problem. Trying again\u2026");
          return;
        }
        Log.w(TAG, "Certificate error " + error.getPrimaryError() + ", retrying in " + RETRY_MS + " ms");
        pageFailed = true;
        showOffline();
        if (error.hasError(SslError.SSL_NOTYETVALID) || error.hasError(SslError.SSL_EXPIRED)
            || error.hasError(SslError.SSL_DATE_INVALID)) {
          offlineTitle.setText("Setting the clock\u2026");
          offlineText.setText("The frame's date is wrong after a power cut. It reloads once the time is set.");
          if (resumed) nudgeNetworkTime();
        }
        retryUrl = error.getUrl() != null ? error.getUrl() : savedUrl();
        handler.removeCallbacks(retry);
        handler.removeCallbacks(stall);
        retryPending = true;
        if (resumed) handler.postDelayed(retry, RETRY_MS);
      }
    });
    LinearLayout column = new LinearLayout(this);
    column.setOrientation(LinearLayout.VERTICAL);
    column.addView(buildPortalBar());
    column.addView(web, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
    FrameLayout root = new FrameLayout(this);
    root.addView(column);
    root.addView(buildOffline());
    menuButton = new Button(this);
    menuButton.setText("Menu");
    menuButton.setAllCaps(false);
    menuButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
    menuButton.setTextColor(Color.WHITE);
    menuButton.setContentDescription("Open kiosk controls");
    menuButton.setPadding(0, 0, 0, 0);
    GradientDrawable menuBackground = new GradientDrawable();
    menuBackground.setColor(Color.argb(220, 35, 35, 35));
    menuBackground.setCornerRadius(dp(10));
    menuBackground.setStroke(dp(1), Color.rgb(90, 90, 90));
    menuButton.setBackground(menuBackground);
    menuButton.setOnClickListener(v -> showControls.run());
    FrameLayout.LayoutParams menuPosition = new FrameLayout.LayoutParams(
        dp(72), dp(48), Gravity.BOTTOM | Gravity.LEFT);
    menuPosition.setMargins(dp(12), dp(12), dp(12), dp(12));
    root.addView(menuButton, menuPosition);
    applyMenuButtonFlag(getIntent());
    setContentView(root);

    String url = urlFrom(getIntent());
    load(url != null ? url : savedUrl());
    @SuppressWarnings("deprecation")
    IntentFilter connectivity = new IntentFilter(ConnectivityManager.CONNECTIVITY_ACTION);
    connectivity.addAction(Intent.ACTION_TIME_CHANGED); // network time arrived after a power cut
    registerReceiver(networkChange, connectivity);
  }

  @Override
  protected void onResume() {
    super.onResume();
    resumed = true;
    web.resumeTimers();
    web.onResume();
    NavigationService.setDashboardVisible(true);
    if (portalMode) {
      handler.removeCallbacks(portalCheck);
      handler.post(portalCheck);
    } else if (retryUrl != null && offline.getVisibility() == View.VISIBLE) {
      handler.removeCallbacks(retry);
      handler.removeCallbacks(stall);
      retryPending = true;
      handler.post(retry);
    }
  }

  @Override
  protected void onPause() {
    resumed = false;
    cancelExit();
    // pauseTimers affects every WebView in this app process. Native retries need pausing too.
    web.onPause();
    web.pauseTimers();
    handler.removeCallbacks(retry);
    handler.removeCallbacks(stall);
    handler.removeCallbacks(portalCheck);
    NavigationService.setDashboardVisible(false);
    super.onPause();
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    applyDebugFlag(intent);
    applyHomeFlag(intent);
    applyBootFlag(intent);
    applyMenuButtonFlag(intent);
    applyBootanimFlag(intent);
    if (ACTION_WAKE.equals(intent.getAction())) wakeScreen();
    String url = urlFrom(intent);
    if (url != null) {
      closePortal();
      handler.removeCallbacks(retry);
      handler.removeCallbacks(stall);
      retryPending = false;
      retryUrl = url;
      load(url);
    }
  }

  /** A "url" extra is saved for later launches. A VIEW link from another app is shown, not saved. */
  private String urlFrom(Intent intent) {
    String saved = intent.getStringExtra(PREF_URL);
    if (saved == null) {
      String link = intent.getDataString();
      return link != null && isWebUrl(link) ? link : null;
    }
    if (!isWebUrl(saved)) return null;
    getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(PREF_URL, saved).apply();
    Log.i(TAG, "Saved kiosk URL: " + forLog(saved));
    return saved;
  }

  /**
   * The activity is exported, and an explicit intent skips the manifest's http/https filter. So
   * check both URL inputs: never load or save file:, content: or javascript:.
   */
  private static boolean isWebUrl(String url) {
    String scheme = Uri.parse(url).getScheme();
    if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) return true;
    Log.w(TAG, "Ignoring non-web kiosk URL (scheme " + scheme + ")");
    return false;
  }

  /**
   * The URL without user info, query or fragment, for logcat. Those parts can carry API keys or
   * tokens, and any app with READ_LOGS (or anyone with ADB) can read the log.
   */
  static String forLog(String url) {
    Uri u = Uri.parse(url);
    String port = u.getPort() == -1 ? "" : ":" + u.getPort();
    String path = u.getEncodedPath() == null ? "" : u.getEncodedPath();
    boolean hidden = u.getEncodedUserInfo() != null || u.getEncodedQuery() != null
        || u.getEncodedFragment() != null;
    return u.getScheme() + "://" + u.getHost() + port + path + (hidden ? " (query, fragment or user info not logged)" : "");
  }

  // Some WebViews report the page's certificate error before onPageStarted, so remember the
  // page here too.
  private void load(String url) {
    mainUrl = url;
    web.loadUrl(url);
  }

  private String savedUrl() {
    return getSharedPreferences(PREFS, MODE_PRIVATE).getString(PREF_URL, DEFAULT_URL);
  }

  /**
   * Answers http://127.0.0.1:8765/<path> from assets/site/<path> (bundled by build.sh from
   * KIOSK_SITE). Any other URL returns null and goes to the network as usual. Nothing listens on
   * the port; only this WebView sees these responses. Paths ending in / get index.html.
   */
  private WebResourceResponse localAsset(Uri u) {
    if (u == null || !"http".equalsIgnoreCase(u.getScheme()) || !LOCAL_HOST.equals(u.getHost())
        || u.getPort() != LOCAL_PORT) return null;
    String path = u.getPath();
    if (path == null || path.isEmpty()) path = "/";
    if (path.equals("/__ics")) return fetchRemote(u.getQueryParameter("u"), "text/calendar");
    if (path.equals("/__page")) return fetchRemote(u.getQueryParameter("u"), "text/html");
    // The WebView itself can't verify many sites' certificates, so recipe photos come through here too.
    if (path.equals("/__img")) return fetchRemote(u.getQueryParameter("u"), "image/jpeg");
    if (path.equals("/__icloud")) return jsonResponse(icloudSync(u.getQueryParameter("t"), u.getQueryParameter("sync") != null));
    if (path.startsWith("/__photos")) return photo(path.substring("/__photos".length()));
    if (path.equals("/__pending-calendars")) {
      Map<String, String> h = new HashMap<>();
      h.put("Cache-Control", "no-cache");
      String json = uploads == null ? "[]" : uploads.takeCalendars();
      return new WebResourceResponse("application/json", "utf-8", 200, "OK", h,
          new ByteArrayInputStream(json.getBytes()));
    }
    // The dashboard's sound slider: GET reads the media volume, ?v=N sets it (0..max).
    if (path.equals("/__volume")) {
      android.media.AudioManager am = (android.media.AudioManager) getSystemService(Context.AUDIO_SERVICE);
      int max = am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);
      String v = u.getQueryParameter("v");
      if (v != null) {
        try {
          am.setStreamVolume(android.media.AudioManager.STREAM_MUSIC, Math.max(0, Math.min(max, Integer.parseInt(v))), 0);
        } catch (NumberFormatException e) { /* ignore a bad value */ }
      }
      Map<String, String> h = new HashMap<>();
      h.put("Cache-Control", "no-cache");
      String json = "{\"v\":" + am.getStreamVolume(android.media.AudioManager.STREAM_MUSIC) + ",\"max\":" + max + "}";
      return new WebResourceResponse("application/json", "utf-8", 200, "OK", h, new ByteArrayInputStream(json.getBytes()));
    }
    if (path.equals("/__screen")) {
      final boolean sleep = "1".equals(u.getQueryParameter("sleep"));
      long w = 0;
      try { w = Long.parseLong(String.valueOf(u.getQueryParameter("wake"))); } catch (NumberFormatException e) { /* no wake time */ }
      final long wakeAt = w;
      handler.post(() -> setSleep(sleep, wakeAt));
      return jsonResponse("{}");
    }
    if (path.equals("/__recipe-result")) {
      if (uploads != null) uploads.setRecipeResult(u.getQueryParameter("id"), "1".equals(u.getQueryParameter("ok")), u.getQueryParameter("msg"));
      return jsonResponse("{}");
    }
    if (path.equals("/__wifi")) return jsonResponse(wifiState());
    if (path.equals("/__wifi-join")) return jsonResponse(wifiJoin(u.getQueryParameter("ssid"), u.getQueryParameter("pass")));
    if (path.equals("/__wifi-settings")) { handler.post(this::openWifiSettings); return jsonResponse("{}"); }
    if (path.equals("/__app")) {
      try {
        return jsonResponse("{\"code\":" + getPackageManager().getPackageInfo(getPackageName(), 0).versionCode + "}");
      } catch (PackageManager.NameNotFoundException e) { return jsonResponse("{}"); }
    }
    if (path.equals("/__update-app")) return jsonResponse(installAppUpdate(u.getQueryParameter("code")));
    if (path.equals("/__update")) return jsonResponse(installUpdate());
    if (path.equals("/__update-ok")) { confirmUpdate(); return jsonResponse("{}"); }
    if (path.equals("/__upload-info")) {
      Map<String, String> h = new HashMap<>();
      h.put("Cache-Control", "no-cache");
      String json = "{\"url\":\"" + (uploads == null ? "" : uploads.address()) + "\"}";
      return new WebResourceResponse("application/json", "utf-8", 200, "OK", h,
          new ByteArrayInputStream(json.getBytes()));
    }
    if (path.endsWith("/")) path += "index.html";
    Map<String, String> headers = new HashMap<>();
    headers.put("Cache-Control", "no-cache");
    if (path.contains("..") || path.contains("//")) {
      return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, null);
    }
    try {
      InputStream in = openSite(path);
      return new WebResourceResponse(mimeFor(path), "utf-8", 200, "OK", headers, in);
    } catch (IOException e) {
      Log.w(TAG, "No bundled file for " + path);
      return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, null);
    }
  }

  private UploadServer uploads;

  // ---------- sleep mode ----------
  // The dashboard asks for sleep at night: backlight down, and the screen may time out. An alarm
  // brings it back at the wake time even though the WebView's timers are paused while it's off.
  static final String ACTION_WAKE = "com.wesbos.homehq.WAKE";

  private void setSleep(boolean sleep, long wakeAt) {
    WindowManager.LayoutParams lp = getWindow().getAttributes();
    lp.screenBrightness = sleep ? 0f : WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
    getWindow().setAttributes(lp);
    if (sleep) getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    else getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    android.app.AlarmManager am = (android.app.AlarmManager) getSystemService(Context.ALARM_SERVICE);
    android.app.PendingIntent pi = android.app.PendingIntent.getActivity(this, 7,
        new Intent(this, MainActivity.class).setAction(ACTION_WAKE), android.app.PendingIntent.FLAG_UPDATE_CURRENT);
    am.cancel(pi);
    if (sleep && wakeAt > System.currentTimeMillis()) am.setExactAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, wakeAt, pi);
  }

  @SuppressWarnings("deprecation")
  private void wakeScreen() {
    android.os.PowerManager pm = (android.os.PowerManager) getSystemService(Context.POWER_SERVICE);
    pm.newWakeLock(android.os.PowerManager.SCREEN_BRIGHT_WAKE_LOCK | android.os.PowerManager.ACQUIRE_CAUSES_WAKEUP, "homehq:wake").acquire(10000);
    setSleep(false, 0);
  }

  // ---------- over-Wi-Fi updates ----------
  // A newer site/ is unpacked into files/site and used instead of the bundled copy. The old copy is
  // kept in files/site.old until the new page reports in (/__update-ok); if it doesn't within
  // UPDATE_CONFIRM_MS, the frame goes back to the old copy. Kiosk (Java) changes still need a USB install.
  static final String UPDATE_URL = "https://github.com/tpark24/family-dashboard/releases/download/latest/site.zip";
  static final String PREF_UPDATE_PENDING = "update_pending";
  static final long UPDATE_CONFIRM_MS = 90000;

  private File siteDir(String name) { return new File(getFilesDir(), name); }

  private InputStream openSite(String path) throws IOException {
    File dir = siteDir("site");
    if (new File(dir, "index.html").isFile()) return new FileInputStream(new File(dir, path));
    return getAssets().open(LOCAL_ASSETS + path);
  }

  private static void deleteTree(File f) {
    File[] kids = f.listFiles();
    if (kids != null) for (File k : kids) deleteTree(k);
    f.delete();
  }

  private WebResourceResponse jsonResponse(String json) {
    Map<String, String> h = new HashMap<>();
    h.put("Cache-Control", "no-cache");
    return new WebResourceResponse("application/json", "utf-8", 200, "OK", h, new ByteArrayInputStream(json.getBytes()));
  }

  private synchronized String installUpdate() {
    File next = siteDir("site.new"), cur = siteDir("site"), old = siteDir("site.old");
    deleteTree(next);
    try {
      WebResourceResponse r = fetchRemote(UPDATE_URL, "application/zip");
      if (r.getStatusCode() != 200 || r.getData() == null) throw new IOException("download got " + r.getStatusCode());
      String root = next.getCanonicalPath() + File.separator;
      byte[] buf = new byte[8192];
      try (java.util.zip.ZipInputStream z = new java.util.zip.ZipInputStream(r.getData())) {
        java.util.zip.ZipEntry e;
        while ((e = z.getNextEntry()) != null) {
          File f = new File(next, e.getName());
          if (!f.getCanonicalPath().startsWith(root)) throw new IOException("bad zip entry " + e.getName());
          if (e.isDirectory()) { f.mkdirs(); continue; }
          f.getParentFile().mkdirs();
          try (java.io.FileOutputStream o = new java.io.FileOutputStream(f)) {
            int n;
            while ((n = z.read(buf)) > 0) o.write(buf, 0, n);
          }
        }
      }
      if (!new File(next, "index.html").isFile() || !new File(next, "app.js").isFile()) throw new IOException("update is missing files");
      // site.old empty-but-present marks "go back to the bundled copy".
      deleteTree(old);
      if (cur.exists()) { if (!cur.renameTo(old)) throw new IOException("couldn't move the old version"); }
      else old.mkdirs();
      if (!next.renameTo(cur)) { old.renameTo(cur); throw new IOException("couldn't move the new version"); }
      getSharedPreferences(PREFS, MODE_PRIVATE).edit().putBoolean(PREF_UPDATE_PENDING, true).commit();
      handler.postDelayed(this::rollbackIfUnconfirmed, UPDATE_CONFIRM_MS);
      Log.i(TAG, "Update installed");
      // The phone pages come from the dashboard files too.
      if (uploads != null) uploads.setPages(readAsset("/upload.html"), readAsset("/calendar.html"), readAsset("/recipe.html"));
      return "{\"ok\":true}";
    } catch (IOException e) {
      Log.w(TAG, "Update failed", e);
      deleteTree(next);
      return "{\"ok\":false,\"error\":\"" + String.valueOf(e.getMessage()).replace("\"", "'") + "\"}";
    }
  }

  // A USB install brings its own, newer site; an update downloaded before it would hide it.
  private void dropUpdateOlderThanApp() {
    File cur = siteDir("site");
    try {
      if (cur.exists() && cur.lastModified() < getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime) deleteTree(cur);
    } catch (PackageManager.NameNotFoundException e) { /* can't happen for our own package */ }
  }

  // The frame app itself: the release's APK (same signing key), handed to Android's installer.
  // shortcut: a file:// link works on Android 6-7 frames only; newer Android needs a FileProvider.
  static final String APP_UPDATE_URL = "https://github.com/tpark24/family-dashboard/releases/download/latest/app-update.apk";

  @SuppressWarnings("deprecation")
  private synchronized String installAppUpdate(String code) {
    try {
      int want = Integer.parseInt(String.valueOf(code));
      if (want <= getPackageManager().getPackageInfo(getPackageName(), 0).versionCode) return "{\"ok\":true,\"app\":false}";
      ContentResolver cr = getContentResolver();
      if (Settings.Secure.getInt(cr, Settings.Secure.INSTALL_NON_MARKET_APPS, 0) == 0) {
        // Turns itself on when the setup granted WRITE_SECURE_SETTINGS; otherwise the person does it once.
        try { Settings.Secure.putInt(cr, Settings.Secure.INSTALL_NON_MARKET_APPS, 1); } catch (SecurityException e) { /* not granted */ }
      }
      if (Settings.Secure.getInt(cr, Settings.Secure.INSTALL_NON_MARKET_APPS, 0) == 0) {
        handler.post(() -> startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)));
        return "{\"ok\":false,\"error\":\"unknown-sources\"}";
      }
      WebResourceResponse r = fetchRemote(APP_UPDATE_URL, "application/vnd.android.package-archive");
      if (r.getStatusCode() != 200 || r.getData() == null) throw new IOException("download got " + r.getStatusCode());
      File apk = new File(getExternalCacheDir(), "app-update.apk");
      try (InputStream in = r.getData(); java.io.FileOutputStream o = new java.io.FileOutputStream(apk)) {
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
      }
      final Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(Uri.fromFile(apk), "application/vnd.android.package-archive")
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      handler.post(() -> startActivity(i));
      Log.i(TAG, "App update downloaded; showing the installer");
      return "{\"ok\":true,\"app\":true}";
    } catch (Exception e) {
      Log.w(TAG, "App update failed", e);
      return "{\"ok\":false,\"error\":\"app\"}";
    }
  }

  private synchronized void confirmUpdate() {
    android.content.SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
    if (!p.getBoolean(PREF_UPDATE_PENDING, false)) return;
    p.edit().putBoolean(PREF_UPDATE_PENDING, false).commit();
    deleteTree(siteDir("site.old"));
  }

  private synchronized void rollbackIfUnconfirmed() {
    android.content.SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
    if (!p.getBoolean(PREF_UPDATE_PENDING, false)) return;
    Log.w(TAG, "New version never started; going back to the old one");
    File cur = siteDir("site"), old = siteDir("site.old");
    deleteTree(cur);
    if (new File(old, "index.html").isFile()) old.renameTo(cur); else deleteTree(old);
    p.edit().putBoolean(PREF_UPDATE_PENDING, false).commit();
    web.reload();
  }

  private byte[] readAsset(String path) throws IOException {
    InputStream in = openSite(path);
    java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
    byte[] buf = new byte[8192];
    int n;
    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
    in.close();
    return out.toByteArray();
  }

  private void startUploadServer() {
    android.content.SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
    String key = prefs.getString(PREF_UPLOAD_KEY, null);
    if (key == null) {
      String abc = "abcdefghjkmnpqrstuvwxyz23456789";
      java.security.SecureRandom r = new java.security.SecureRandom();
      StringBuilder b = new StringBuilder();
      for (int i = 0; i < 10; i++) b.append(abc.charAt(r.nextInt(abc.length())));
      key = b.toString();
      prefs.edit().putString(PREF_UPLOAD_KEY, key).apply();
    }
    try {
      uploads = new UploadServer(key, readAsset("/upload.html"), readAsset("/calendar.html"), readAsset("/recipe.html"));
      uploads.start();
    } catch (IOException e) {
      Log.w(TAG, "No upload page bundled; phone uploads are off", e);
    }
  }

  private static final String BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

  /**
   * Calendar feeds (Google, iCloud, Outlook) send no CORS headers, so the page can't fetch them
   * itself. This fetches one for the page. Only http(s) URLs; runs on WebView's IO thread.
   */
  /** Fetches a calendar feed or a recipe page for the dashboard, which can't read other sites itself. */
  private WebResourceResponse fetchRemote(String target, String mime) {
    Map<String, String> headers = new HashMap<>();
    // Logos and recipe photos don't change; let the WebView keep them for a day.
    headers.put("Cache-Control", mime.startsWith("image/") ? "max-age=86400" : "no-cache");
    if (target != null && target.startsWith("webcal://")) target = "https://" + target.substring(9);
    if (target == null || !(target.startsWith("https://") || target.startsWith("http://"))) {
      return new WebResourceResponse("text/plain", "utf-8", 400, "Bad Request", headers, null);
    }
    try {
      HttpURLConnection c = null;
      int code = 0;
      String start = target;
      // Yahoo blocks old Android user agents, but Cloudflare and Akamai sites (many recipe sites) block
      // a browser user agent that doesn't come with a browser's TLS handshake. Try one, then the other.
      for (String ua : new String[] {BROWSER_UA, "Dalvik/2.1.0 (Linux; U; Android " + android.os.Build.VERSION.RELEASE + ")"}) {
        target = start;
        // Follow redirects ourselves: HttpURLConnection won't follow http -> https, which short links
        // and old http:// recipe links need.
        for (int hop = 0; hop < 6; hop++) {
          c = (HttpURLConnection) new URL(target).openConnection();
          if (c instanceof HttpsURLConnection) ((HttpsURLConnection) c).setSSLSocketFactory(tls());
          c.setRequestProperty("User-Agent", ua);
          c.setRequestProperty("Accept", mime.startsWith("image/") ? "image/*,*/*;q=0.8" : "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8");
          c.setRequestProperty("Accept-Language", "en-US,en;q=0.9");
          c.setConnectTimeout(15000);
          c.setReadTimeout(30000);
          c.setInstanceFollowRedirects(false);
          code = c.getResponseCode();
          String next = c.getHeaderField("Location");
          if (code < 300 || code > 399 || next == null) break;
          target = new URL(new URL(target), next).toString();
          c.disconnect();
        }
        if (code != 401 && code != 403 && code != 429 && code != 503) break;
        c.disconnect();
      }
      if (code != 200) {
        Log.w(TAG, "Fetch for " + mime + " got HTTP " + code);
        // Pass the site's own status on, so the dashboard can tell "the site said no" from other failures.
        return new WebResourceResponse("text/plain", "utf-8", code >= 400 ? code : 502, "Upstream " + code, headers, null);
      }
      return new WebResourceResponse(mime, "utf-8", 200, "OK", headers, c.getInputStream());
    } catch (IOException | GeneralSecurityException e) {
      Log.w(TAG, "Fetch failed for " + mime, e);
      return new WebResourceResponse("text/plain", "utf-8", 502, "Bad Gateway", headers, null);
    }
  }

  // Android 6 predates the Let's Encrypt roots that many sites now chain to, so trust the bundled
  // ISRG roots as well as the system's. Only used for the kiosk's own fetches, not the WebView.
  private SSLSocketFactory tlsFactory;

  private synchronized SSLSocketFactory tls() throws IOException, GeneralSecurityException {
    if (tlsFactory != null) return tlsFactory;
    TrustManagerFactory sysF = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
    sysF.init((KeyStore) null);
    KeyStore extra = KeyStore.getInstance(KeyStore.getDefaultType());
    extra.load(null, null);
    CertificateFactory cf = CertificateFactory.getInstance("X.509");
    for (String name : new String[] {"isrg-root-x1", "isrg-root-x2"}) {
      extra.setCertificateEntry(name, cf.generateCertificate(new ByteArrayInputStream(readAsset("/certs/" + name + ".pem"))));
    }
    TrustManagerFactory extraF = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
    extraF.init(extra);
    final X509TrustManager sys = (X509TrustManager) sysF.getTrustManagers()[0];
    final X509TrustManager isrg = (X509TrustManager) extraF.getTrustManagers()[0];
    X509TrustManager both = new X509TrustManager() {
      @Override public void checkClientTrusted(X509Certificate[] chain, String auth) throws CertificateException {
        sys.checkClientTrusted(chain, auth);
      }
      @Override public void checkServerTrusted(X509Certificate[] chain, String auth) throws CertificateException {
        try {
          sys.checkServerTrusted(chain, auth);
        } catch (CertificateException e) {
          isrg.checkServerTrusted(chain, auth);
        }
      }
      @Override public X509Certificate[] getAcceptedIssuers() { return sys.getAcceptedIssuers(); }
    };
    SSLContext ctx = SSLContext.getInstance("TLS");
    ctx.init(null, new TrustManager[] {both}, null);
    tlsFactory = ctx.getSocketFactory();
    return tlsFactory;
  }

  // ---------- iCloud shared album ----------
  // Copies a public iCloud Shared Album into Pictures/Shared Album, so its photos mix into the
  // slideshow with everything else and still show offline. Uses the endpoints icloud.com's own
  // album page calls (unofficial, no sign-in). Photos removed from the album are removed here too.
  static final File ALBUM_DIR = new File("/sdcard/Pictures/Shared Album");
  static final int ALBUM_MAX = 500;
  private volatile boolean albumRunning = false;
  private volatile String albumStatus = "{}";

  /** With sync, starts one in the background. Returns the last result. An empty token removes the album. */
  private synchronized String icloudSync(final String token, boolean sync) {
    if (token == null || token.isEmpty()) { deleteTree(ALBUM_DIR); albumStatus = "{}"; return albumStatus; }
    if (!token.matches("[A-Za-z0-9]{8,40}")) return "{\"error\":\"bad link\"}";
    if (sync && !albumRunning) {
      albumRunning = true;
      new Thread(() -> {
        // Classic Shared Album codes start with A or B; newer shared collections use a short GUID.
        try { albumStatus = token.matches("[AB].*") ? syncAlbum(token) : syncCollection(token); }
        catch (Exception e) { Log.w(TAG, "Album sync failed", e); albumStatus = "{\"error\":\"" + e.getClass().getSimpleName() + "\"}"; }
        finally { albumRunning = false; }
      }).start();
    }
    return "{\"running\":" + albumRunning + (albumStatus.equals("{}") ? "}" : "," + albumStatus.substring(1));
  }

  private String syncAlbum(String token) throws Exception {
    String host = "p23-sharedstreams.icloud.com";
    org.json.JSONObject stream = new org.json.JSONObject(postJson(host, token, "webstream", "{\"streamCtag\":null}"));
    if (stream.has("X-Apple-MMe-Host")) {
      // The album lives on another partition; Apple says which.
      host = stream.getString("X-Apple-MMe-Host");
      stream = new org.json.JSONObject(postJson(host, token, "webstream", "{\"streamCtag\":null}"));
    }
    org.json.JSONArray photos = stream.optJSONArray("photos");
    if (photos == null) throw new IOException("no photos");
    // For each photo, the biggest version up to 2048 px (the frame is 1280 wide).
    Map<String, String> want = new HashMap<>(); // checksum -> file name
    org.json.JSONArray guids = new org.json.JSONArray();
    for (int i = 0; i < photos.length() && want.size() < ALBUM_MAX; i++) {
      org.json.JSONObject p = photos.getJSONObject(i);
      if ("video".equals(p.optString("mediaAssetType"))) continue;
      org.json.JSONObject ders = p.optJSONObject("derivatives");
      if (ders == null) continue;
      String best = null;
      int bestW = 0;
      java.util.Iterator<String> keys = ders.keys();
      while (keys.hasNext()) {
        org.json.JSONObject d = ders.getJSONObject(keys.next());
        int w = Math.max(d.optInt("width"), d.optInt("height"));
        if (w <= 2048 && w > bestW) { bestW = w; best = d.optString("checksum", null); }
      }
      if (best == null) continue;
      want.put(best, p.getString("photoGuid") + ".jpg");
      guids.put(p.getString("photoGuid"));
    }
    ALBUM_DIR.mkdirs();
    // Remove photos that left the album.
    File[] have = ALBUM_DIR.listFiles();
    if (have != null) for (File f : have) if (!want.containsValue(f.getName())) f.delete();
    int added = 0;
    for (int i = 0; i < guids.length(); i += 25) {
      org.json.JSONArray batch = new org.json.JSONArray();
      boolean missing = false;
      for (int j = i; j < Math.min(i + 25, guids.length()); j++) {
        batch.put(guids.getString(j));
        if (!new File(ALBUM_DIR, guids.getString(j) + ".jpg").isFile()) missing = true;
      }
      if (!missing) continue;
      org.json.JSONObject items = new org.json.JSONObject(postJson(host, token, "webasseturls",
          new org.json.JSONObject().put("photoGuids", batch).toString())).optJSONObject("items");
      if (items == null) continue;
      java.util.Iterator<String> sums = items.keys();
      while (sums.hasNext()) {
        String sum = sums.next();
        String name = want.get(sum);
        File out = name == null ? null : new File(ALBUM_DIR, name);
        if (out == null || out.isFile()) continue;
        org.json.JSONObject loc = items.getJSONObject(sum);
        if (saveImage("https://" + loc.getString("url_location") + loc.getString("url_path"), out)) added++;
      }
    }
    Log.i(TAG, "Album synced: " + want.size() + " photos, " + added + " new");
    return "{\"count\":" + want.size() + ",\"added\":" + added + ",\"name\":" + org.json.JSONObject.quote(stream.optString("streamName")) + "}";
  }

  /**
   * Newer iCloud shared albums ("shared collections", photos.icloud.com/shared/album/<guid>): the
   * same public CloudKit calls icloud.com's album page makes, with no sign-in. Takes each photo's
   * ~2048 px JPEG (an edit's own copy when there is one); skips videos, hidden and deleted photos.
   */
  private String syncCollection(String guid) throws Exception {
    String base = "/database/1/com.apple.photos.cloud/production/";
    org.json.JSONObject res = new org.json.JSONObject(post("https://ckdatabasews.icloud.com" + base + "public/records/resolve?remapEnums=true",
        "{\"shortGUIDs\":[{\"value\":" + org.json.JSONObject.quote(guid) + ",\"shouldFetchRootRecord\":true}]}"))
        .getJSONArray("results").getJSONObject(0);
    org.json.JSONObject zone = res.getJSONObject("zoneID"), anon = res.getJSONObject("anonymousPublicAccess");
    org.json.JSONObject title = res.optJSONObject("share") == null ? null
        : res.getJSONObject("share").optJSONObject("fields") == null ? null
        : res.getJSONObject("share").getJSONObject("fields").optJSONObject("cloudkit.title");
    String list = anon.getString("databasePartition").replace(":443", "") + base + "shared/changes/zone?remapEnums=true&sharing_url_key="
        + Uri.encode(guid) + "&publicAccessAuthToken=" + Uri.encode(anon.getString("token"));
    Map<String, org.json.JSONObject> masters = new HashMap<>(), assets = new HashMap<>();
    String sync = null;
    for (int page = 0; page < 100; page++) {
      org.json.JSONObject z = new org.json.JSONObject().put("zoneID", zone);
      if (sync != null) z.put("syncToken", sync);
      org.json.JSONObject r = new org.json.JSONObject(post(list, new org.json.JSONObject().put("zones", new org.json.JSONArray().put(z)).toString()))
          .getJSONArray("zones").getJSONObject(0);
      org.json.JSONArray recs = r.optJSONArray("records");
      for (int i = 0; recs != null && i < recs.length(); i++) {
        org.json.JSONObject rec = recs.getJSONObject(i);
        String type = rec.optString("recordType"), name = rec.optString("recordName");
        Map<String, org.json.JSONObject> into = "CPLMaster".equals(type) ? masters : "CPLAsset".equals(type) ? assets : null;
        if (into == null) continue;
        if (rec.optBoolean("deleted")) into.remove(name); else into.put(name, rec.optJSONObject("fields"));
      }
      sync = r.optString("syncToken", null);
      if (!r.optBoolean("moreComing")) break;
    }
    Map<String, String> want = new HashMap<>(); // file name -> download URL
    for (Map.Entry<String, org.json.JSONObject> e : assets.entrySet()) {
      org.json.JSONObject a = e.getValue();
      if (a == null || want.size() >= ALBUM_MAX || num(a, "isHidden") != 0 || num(a, "trashReason") != 0 || num(a, "duration") > 0) continue;
      org.json.JSONObject ref = a.optJSONObject("masterRef");
      org.json.JSONObject m = ref == null ? null : masters.get(ref.getJSONObject("value").optString("recordName"));
      if (m == null) continue;
      Object it = m.opt("itemType");
      String kind = it instanceof org.json.JSONObject ? ((org.json.JSONObject) it).optString("value") : String.valueOf(it);
      if (!(kind.equals("public.jpeg") || kind.equals("public.heic") || kind.equals("public.png"))) continue;
      org.json.JSONObject jpg = a.has("resJPEGMedRes") ? a.getJSONObject("resJPEGMedRes") : m.optJSONObject("resJPEGMedRes");
      if (jpg == null) continue;
      // The links are signed and expire, so they're used right away and never stored.
      want.put(e.getKey().replaceAll("[^A-Za-z0-9_-]", "_") + ".jpg", jpg.getJSONObject("value").getString("downloadURL").replace("${f}", "photo.jpg"));
    }
    ALBUM_DIR.mkdirs();
    File[] have = ALBUM_DIR.listFiles();
    if (have != null) for (File f : have) if (!want.containsKey(f.getName())) f.delete();
    int added = 0;
    for (Map.Entry<String, String> e : want.entrySet()) {
      File out = new File(ALBUM_DIR, e.getKey());
      if (!out.isFile() && saveImage(e.getValue(), out)) added++;
    }
    Log.i(TAG, "Shared collection synced: " + want.size() + " photos, " + added + " new");
    return "{\"count\":" + want.size() + ",\"added\":" + added + ",\"name\":" + org.json.JSONObject.quote(title == null ? "" : title.optString("value")) + "}";
  }

  private static long num(org.json.JSONObject fields, String key) {
    Object f = fields.opt(key); // CloudKit wraps values as {"value": …, "type": …}
    if (f instanceof org.json.JSONObject) f = ((org.json.JSONObject) f).opt("value");
    return f instanceof Number ? ((Number) f).longValue() : 0;
  }

  /** Downloads to a hidden temp file first, so the slideshow never shows half a photo. */
  private boolean saveImage(String url, File out) throws IOException {
    WebResourceResponse r = fetchRemote(url, "image/jpeg");
    if (r.getStatusCode() != 200 || r.getData() == null) return false;
    File tmp = new File(out.getParentFile(), "." + out.getName());
    try (InputStream in = r.getData(); java.io.FileOutputStream o = new java.io.FileOutputStream(tmp)) {
      byte[] buf = new byte[16384];
      int n;
      while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
    }
    return tmp.renameTo(out);
  }

  private String postJson(String host, String token, String what, String body) throws IOException, GeneralSecurityException {
    return post("https://" + host + "/" + token + "/sharedstreams/" + what, body);
  }

  private String post(String url, String body) throws IOException, GeneralSecurityException {
    HttpsURLConnection c = (HttpsURLConnection) new URL(url).openConnection();
    c.setRequestProperty("Origin", "https://www.icloud.com");
    c.setSSLSocketFactory(tls());
    c.setConnectTimeout(15000);
    c.setReadTimeout(30000);
    c.setDoOutput(true);
    c.setRequestProperty("Content-Type", "text/plain");
    c.getOutputStream().write(body.getBytes("UTF-8"));
    int code = c.getResponseCode();
    InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
    if (code >= 400 && code != 330) throw new IOException("iCloud said " + code);
    java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
    byte[] buf = new byte[8192];
    int n;
    while (in != null && (n = in.read(buf)) > 0) out.write(buf, 0, n);
    return out.toString("UTF-8");
  }

  // Photos copied to the frame's Pictures or DCIM folders (adb push or USB). Needs
  // READ_EXTERNAL_STORAGE, which the setup script grants.
  static final String[] PHOTO_DIRS = { "/sdcard/Pictures", "/sdcard/DCIM" };

  private WebResourceResponse photo(String path) {
    Map<String, String> headers = new HashMap<>();
    headers.put("Cache-Control", "no-cache");
    if (path.equals("") || path.equals("/")) {
      StringBuilder json = new StringBuilder("[");
      for (String dir : PHOTO_DIRS) listPhotos(new File(dir), json, 0);
      json.append("]");
      return new WebResourceResponse("application/json", "utf-8", 200, "OK", headers,
          new ByteArrayInputStream(json.toString().getBytes()));
    }
    String file = Uri.decode(path);
    boolean allowed = false;
    for (String dir : PHOTO_DIRS) if (file.startsWith(dir + "/")) allowed = true;
    if (!allowed || file.contains("..") || !isPhoto(file)) {
      return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, null);
    }
    try {
      return new WebResourceResponse(mimeFor(file), null, 200, "OK", headers, new FileInputStream(file));
    } catch (IOException e) {
      return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, null);
    }
  }

  /** Deletes one photo the dashboard listed. Only files under PHOTO_DIRS, after resolving links and "..". */
  private WebResourceResponse deletePhoto(String path) {
    Map<String, String> headers = new HashMap<>();
    headers.put("Cache-Control", "no-cache");
    int code = 404;
    try {
      File f = path == null ? null : new File(path).getCanonicalFile();
      boolean allowed = false;
      if (f != null && isPhoto(f.getName())) {
        for (String dir : PHOTO_DIRS) {
          if (f.getPath().startsWith(new File(dir).getCanonicalPath() + "/")) allowed = true;
        }
      }
      if (allowed && f.isFile()) code = f.delete() ? 200 : 500;
    } catch (IOException e) {
      Log.w(TAG, "delete failed", e);
    }
    return new WebResourceResponse("text/plain", "utf-8", code, code == 200 ? "OK" : code == 500 ? "Error" : "Not Found",
        headers, new ByteArrayInputStream(new byte[0]));
  }

  private static void listPhotos(File dir, StringBuilder json, int depth) {
    File[] files = dir.listFiles();
    if (files == null || depth > 3) return;
    for (File f : files) {
      if (f.getName().startsWith(".")) continue;
      if (f.isDirectory()) { listPhotos(f, json, depth + 1); continue; }
      if (!isPhoto(f.getName())) continue;
      if (json.length() > 1) json.append(',');
      json.append('"').append(Uri.encode(f.getAbsolutePath(), "/")).append('"');
    }
  }

  static boolean isPhoto(String name) {
    String n = name.toLowerCase(Locale.ROOT);
    return n.endsWith(".jpg") || n.endsWith(".jpeg") || n.endsWith(".png") || n.endsWith(".webp")
        || n.endsWith(".gif");
  }

  static String mimeFor(String path) {
    String p = path.toLowerCase(Locale.ROOT);
    if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
    if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
    if (p.endsWith(".css")) return "text/css";
    if (p.endsWith(".json")) return "application/json";
    if (p.endsWith(".svg")) return "image/svg+xml";
    if (p.endsWith(".png")) return "image/png";
    if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
    if (p.endsWith(".webp")) return "image/webp";
    if (p.endsWith(".gif")) return "image/gif";
    if (p.endsWith(".woff2")) return "font/woff2";
    if (p.endsWith(".txt")) return "text/plain";
    return "application/octet-stream";
  }

  private int dp(float v) {
    return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
  }

  private View buildOffline() {
    offline = new LinearLayout(this);
    offline.setOrientation(LinearLayout.VERTICAL);
    offline.setGravity(Gravity.CENTER);
    offline.setBackgroundColor(Color.rgb(17, 17, 17));
    offline.setVisibility(View.GONE);
    offline.setClickable(true); // keep taps off the error page underneath

    offlineTitle = new TextView(this);
    offlineTitle.setTextColor(Color.WHITE);
    offlineTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 40);
    offlineTitle.setGravity(Gravity.CENTER);
    offline.addView(offlineTitle);

    offlineText = new TextView(this);
    offlineText.setTextColor(Color.rgb(170, 170, 170));
    offlineText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
    offlineText.setGravity(Gravity.CENTER);
    offlineText.setPadding(dp(24), dp(12), dp(24), dp(28));
    offline.addView(offlineText);

    Button wifi = new Button(this);
    wifi.setText("Open Wi-Fi settings");
    wifi.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
    wifi.setPadding(dp(32), dp(16), dp(32), dp(16));
    wifi.setOnClickListener(v -> openWifiSettings());
    offline.addView(wifi, new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));

    signIn = new Button(this);
    signIn.setText("Sign in to Wi-Fi");
    signIn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
    signIn.setPadding(dp(32), dp(16), dp(32), dp(16));
    signIn.setVisibility(View.GONE);
    signIn.setOnClickListener(v -> openPortal());
    LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    lp.topMargin = dp(16);
    offline.addView(signIn, lp);
    return offline;
  }

  /** The strip above the Wi-Fi sign-in page. */
  private View buildPortalBar() {
    portalBar = new LinearLayout(this);
    portalBar.setOrientation(LinearLayout.HORIZONTAL);
    portalBar.setGravity(Gravity.CENTER_VERTICAL);
    portalBar.setBackgroundColor(Color.rgb(17, 17, 17));
    portalBar.setPadding(dp(16), dp(8), dp(8), dp(8));
    portalBar.setVisibility(View.GONE);

    portalText = new TextView(this);
    portalText.setTextColor(Color.WHITE);
    portalText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
    portalBar.addView(portalText, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));

    Button cancel = new Button(this);
    cancel.setText("Cancel");
    cancel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
    cancel.setOnClickListener(v -> {
      portalDismissed = true;
      leavePortal();
    });
    portalBar.addView(cancel);
    return portalBar;
  }

  /** Probes PORTAL_PROBE off the main thread; the result goes to onProbe. One probe at a time. */
  private void checkPortal() {
    if (!resumed || probing) return;
    probing = true;
    new Thread(() -> {
      int result = probePortal();
      handler.post(() -> {
        probing = false;
        if (!isDestroyed() && resumed) onProbe(result);
      });
    }, "portal-probe").start();
  }

  /** Runs on a background thread. Redirects are not followed, so a portal's redirect counts as a portal. */
  static int probePortal() {
    HttpURLConnection c = null;
    try {
      c = (HttpURLConnection) new URL(PORTAL_PROBE).openConnection();
      c.setInstanceFollowRedirects(false);
      c.setUseCaches(false);
      c.setConnectTimeout(PROBE_TIMEOUT_MS);
      c.setReadTimeout(PROBE_TIMEOUT_MS);
      int code = c.getResponseCode();
      // Like Android: an empty 200 (some proxies send it for 204) also means online.
      if (code == 204 || (code == 200 && c.getContentLength() == 0)) return PROBE_ONLINE;
      if (code >= 200 && code < 400) {
        Log.i(TAG, "Wi-Fi sign-in page found (probe answered " + code + ")");
        return PROBE_PORTAL;
      }
      return PROBE_FAILED;
    } catch (IOException e) {
      return PROBE_FAILED;
    } finally {
      if (c != null) c.disconnect();
    }
  }

  private void onProbe(int result) {
    if (!resumed) return;
    if (portalMode) {
      if (result == PROBE_ONLINE || !wifiConnected()) {
        Log.i(TAG, result == PROBE_ONLINE ? "Signed in to Wi-Fi, back to the dashboard" : "Wi-Fi dropped during sign-in");
        portalFound = false;
        leavePortal();
        return;
      }
      if (SystemClock.elapsedRealtime() - portalSince > PORTAL_GIVE_UP_MS) {
        Log.w(TAG, "Wi-Fi sign-in page still up after 10 min, retrying the dashboard");
        portalDismissed = true; // the offline screen offers "Sign in to Wi-Fi" instead
        leavePortal();
        return;
      }
      if (portalFailed && result == PROBE_PORTAL) {
        portalFailed = false;
        load(PORTAL_PROBE);
      }
      handler.postDelayed(portalCheck, PORTAL_CHECK_MS);
      return;
    }
    portalFound = result == PROBE_PORTAL;
    if (!portalFound || offline.getVisibility() != View.VISIBLE) return;
    if (portalDismissed) setOfflineText(); // offers the Sign in button instead
    else openPortal();
  }

  /**
   * Shows the network's sign-in page in place of the dashboard. Loading the probe URL lets the
   * portal redirect to its own page, as Android's sign-in app does.
   */
  private void openPortal() {
    portalMode = true;
    portalDismissed = false;
    portalFailed = false;
    portalSince = SystemClock.elapsedRealtime();
    handler.removeCallbacks(retry);
    handler.removeCallbacks(stall);
    handler.removeCallbacks(portalCheck);
    retryPending = false;
    if (retryUrl == null) retryUrl = savedUrl();
    portalText.setText("This Wi-Fi needs you to accept its terms. The dashboard comes back once the frame is online.");
    portalBar.setVisibility(View.VISIBLE);
    offline.setVisibility(View.GONE);
    load(PORTAL_PROBE);
    handler.postDelayed(portalCheck, PORTAL_CHECK_MS);
  }

  /** Closes the sign-in page and loads the dashboard again. */
  private void leavePortal() {
    closePortal();
    load(retryUrl != null ? retryUrl : savedUrl());
  }

  private void closePortal() {
    if (!portalMode) return;
    portalMode = false;
    handler.removeCallbacks(portalCheck);
    portalBar.setVisibility(View.GONE);
  }

  /**
   * Asks Android to fetch network time again, by turning automatic time off and on, at most once a
   * minute while the date is wrong and Wi-Fi is up. Android 6's time service gives up when its
   * boot-time attempts fail (Wi-Fi not ready yet, or a router that doesn't answer NTP) and waits
   * 24 h, leaving a frame with no clock battery in 1969. Seen on an RK3126 Frameo frame, where
   * `settings put global auto_time 0` then `1` set the time within seconds.
   * Needs the same optional grant as the navigation repair (WRITE_SECURE_SETTINGS); does nothing
   * if automatic time was turned off on purpose.
   */
  private void nudgeNetworkTime() {
    if (checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") != PackageManager.PERMISSION_GRANTED) return;
    if (!wifiConnected()) return;
    long now = SystemClock.elapsedRealtime();
    if (now - lastTimeNudge < TIME_NUDGE_MS) return;
    ContentResolver cr = getContentResolver();
    if (Settings.Global.getInt(cr, Settings.Global.AUTO_TIME, 1) != 1) return;
    lastTimeNudge = now;
    try {
      Settings.Global.putInt(cr, Settings.Global.AUTO_TIME, 0);
      Settings.Global.putInt(cr, Settings.Global.AUTO_TIME, 1);
      Log.i(TAG, "Clock is wrong; asked Android for network time again");
    } catch (SecurityException e) {
      Log.w(TAG, "Could not re-request network time: " + e);
    }
  }

  private boolean wifiConnected() {
    ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
    @SuppressWarnings("deprecation")
    NetworkInfo n = cm != null ? cm.getNetworkInfo(ConnectivityManager.TYPE_WIFI) : null;
    return n != null && n.isConnected();
  }

  private void showOffline() {
    boolean wifi = setOfflineText();
    offline.setVisibility(View.VISIBLE);
    // On Wi-Fi, a sign-in page may be what's blocking the dashboard.
    if (wifi) checkPortal();
  }

  /** Fills in the offline screen for the current state; returns whether Wi-Fi is connected. */
  private boolean setOfflineText() {
    boolean wifi = wifiConnected();
    if (!wifi) {
      // A new network gets its sign-in page opened again, even if the last one was closed.
      portalFound = false;
      portalDismissed = false;
    }
    signIn.setVisibility(wifi && portalFound ? View.VISIBLE : View.GONE);
    if (wifi && portalFound) {
      offlineTitle.setText("Sign in to Wi-Fi");
      offlineText.setText("This Wi-Fi shows a page where you accept its terms before the frame can go online.");
    } else if (wifi) {
      offlineTitle.setText("Can't reach the dashboard");
      offlineText.setText("Wi-Fi is connected. Retrying every few seconds.");
    } else {
      offlineTitle.setText("Connect to Wi-Fi?");
      offlineText.setText("The frame isn't on Wi-Fi. The dashboard comes back by itself once it is.");
    }
    return wifi;
  }

  /**
   * The dashboard's Wi-Fi screen. Android 6 only lists nearby networks to apps with the location
   * permission and with Location turned on, so ask once and report what's missing.
   */
  private boolean askedLocation;

  private String wifiState() {
    android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    org.json.JSONObject o = new org.json.JSONObject();
    try {
      if (!wm.isWifiEnabled()) wm.setWifiEnabled(true);
      android.net.wifi.WifiInfo info = wm.getConnectionInfo();
      String cur = info == null || info.getNetworkId() == -1 ? "" : unquote(info.getSSID());
      o.put("current", cur);
      boolean perm = checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
      if (!perm && !askedLocation) handler.post(() -> requestPermissions(new String[] {android.Manifest.permission.ACCESS_COARSE_LOCATION}, 7));
      askedLocation = true;
      o.put("needPermission", !perm);
      int mode = Settings.Secure.getInt(getContentResolver(), Settings.Secure.LOCATION_MODE, 0);
      o.put("locationOff", mode == Settings.Secure.LOCATION_MODE_OFF);
      java.util.Set<String> saved = new java.util.HashSet<>();
      java.util.List<android.net.wifi.WifiConfiguration> cfgs = wm.getConfiguredNetworks();
      if (cfgs != null) for (android.net.wifi.WifiConfiguration c : cfgs) saved.add(unquote(c.SSID));
      wm.startScan();
      // Strongest first, one row per name (a mesh network shows up once per access point).
      java.util.List<android.net.wifi.ScanResult> scan = new java.util.ArrayList<>(wm.getScanResults());
      java.util.Collections.sort(scan, (a, b) -> b.level - a.level);
      java.util.Set<String> seen = new java.util.HashSet<>();
      org.json.JSONArray list = new org.json.JSONArray();
      for (android.net.wifi.ScanResult r : scan) {
        if (r.SSID == null || r.SSID.isEmpty() || !seen.add(r.SSID)) continue;
        String caps = r.capabilities == null ? "" : r.capabilities;
        list.put(new org.json.JSONObject()
            .put("ssid", r.SSID)
            .put("bars", android.net.wifi.WifiManager.calculateSignalLevel(r.level, 4))
            .put("secure", caps.contains("WPA") || caps.contains("WEP"))
            .put("saved", saved.contains(r.SSID)));
      }
      o.put("networks", list);
    } catch (Exception e) {
      Log.w(TAG, "Wi-Fi state failed", e);
    }
    return o.toString();
  }

  /** Joins a network: a saved one by name, otherwise a new WPA (or open, with no password) one. */
  private String wifiJoin(String ssid, String pass) {
    if (ssid == null || ssid.isEmpty()) return "{\"error\":\"No network\"}";
    android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    int id = -1;
    java.util.List<android.net.wifi.WifiConfiguration> cfgs = wm.getConfiguredNetworks();
    if (cfgs != null) for (android.net.wifi.WifiConfiguration c : cfgs) if (ssid.equals(unquote(c.SSID))) id = c.networkId;
    if (pass != null && !pass.isEmpty()) {
      android.net.wifi.WifiConfiguration c = new android.net.wifi.WifiConfiguration();
      c.SSID = "\"" + ssid + "\"";
      c.preSharedKey = "\"" + pass + "\"";
      if (id != -1) {
        c.networkId = id;
        if (wm.updateNetwork(c) == -1) {
          // Android 6 won't let an app change a network that Android's own Wi-Fi screen saved.
          if (!wm.removeNetwork(id)) {
            return "{\"error\":\"This network was saved in Android's Wi-Fi settings. Forget it there, then try again.\"}";
          }
          c.networkId = -1;
          id = wm.addNetwork(c);
        }
      } else {
        id = wm.addNetwork(c);
      }
    } else if (id == -1) {
      android.net.wifi.WifiConfiguration c = new android.net.wifi.WifiConfiguration();
      c.SSID = "\"" + ssid + "\"";
      c.allowedKeyManagement.set(android.net.wifi.WifiConfiguration.KeyMgmt.NONE);
      id = wm.addNetwork(c);
    }
    if (id == -1) return "{\"error\":\"Android wouldn't add this network.\"}";
    wm.saveConfiguration();
    boolean ok = wm.enableNetwork(id, true) && wm.reconnect();
    return ok ? "{\"ok\":true}" : "{\"error\":\"Android wouldn't switch networks.\"}";
  }

  private static String unquote(String s) {
    if (s == null) return "";
    return s.length() > 1 && s.startsWith("\"") && s.endsWith("\"") ? s.substring(1, s.length() - 1) : s;
  }

  private void openWifiSettings() {
    try {
      startActivity(new Intent(Settings.ACTION_WIFI_SETTINGS));
    } catch (Exception e) {
      Log.w(TAG, "No Wi-Fi settings screen, opening Settings", e);
      startActivity(new Intent(Settings.ACTION_SETTINGS));
    }
  }

  /**
   * Some frames (PF1007L) run a vendor BackgroundManagerService that drops the navigation service
   * after the kiosk is updated or force-stopped, leaving no way back from Settings. If the owner
   * opted in by granting WRITE_SECURE_SETTINGS, put the service back on the enabled list:
   *   adb shell pm grant com.wesbos.homehq android.permission.WRITE_SECURE_SETTINGS
   * Android 6 also leaves the service listed but unbound after the kiosk's process is killed (the
   * Denver PFF-1015's low-RAM mode kills it on every app switch), so rebind it if it isn't running.
   */
  private void keepNavigationEnabled() {
    if (checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") != PackageManager.PERMISSION_GRANTED) return;
    String cur = Settings.Secure.getString(getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
    String others = withoutNavigation(cur);
    if (!isNavigationListed(cur)) {
      setNavigationServices(others.isEmpty() ? navigationService() : others + ":" + navigationService());
      Log.i(TAG, "Re-enabled navigation service");
      return;
    }
    // Some firmware keeps the selected service but resets only the master switch at boot. On a
    // PF1508 (Android 15) the switch alone doesn't bind the service, so still check it below.
    int enabled = Settings.Secure.getInt(getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, 0);
    if (enabled != 1) setAccessibilityEnabled();
    handler.postDelayed(() -> {
      if (NavigationService.isConnected()) return;
      // Writing the same list doesn't notify Android, so take the service off and put it back.
      setNavigationServices(others);
      rebindHandler.postDelayed(() -> setNavigationServices(cur), NAV_REBIND_MS);
      Log.i(TAG, "Navigation service listed but not running, rebinding");
    }, NAV_CHECK_MS);
  }

  private String navigationService() {
    return getPackageName() + "/" + NavigationService.class.getName();
  }

  private boolean isNavigationEntry(String entry) {
    return new ComponentName(this, NavigationService.class).equals(ComponentName.unflattenFromString(entry));
  }

  private boolean isNavigationListed(String services) {
    if (services == null) return false;
    for (String entry : services.split(":")) {
      if (isNavigationEntry(entry)) return true;
    }
    return false;
  }

  /** The enabled services list without the navigation service. */
  private String withoutNavigation(String services) {
    if (services == null) return "";
    StringBuilder rest = new StringBuilder();
    for (String entry : services.split(":")) {
      if (entry.isEmpty() || isNavigationEntry(entry)) continue;
      if (rest.length() > 0) rest.append(':');
      rest.append(entry);
    }
    return rest.toString();
  }

  private void setNavigationServices(String services) {
    try {
      Settings.Secure.putString(getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, services);
      if (Settings.Secure.getInt(getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, 0) != 1) {
        Settings.Secure.putString(getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, "1");
      }
    } catch (SecurityException e) {
      Log.w(TAG, "Could not update navigation service", e);
    }
  }

  /** Master switch only: a correct services list is left untouched. */
  private void setAccessibilityEnabled() {
    try {
      Settings.Secure.putString(getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, "1");
    } catch (SecurityException e) {
      Log.w(TAG, "Could not update accessibility master switch", e);
    }
  }

  private void openLauncher() {
    Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
    for (ResolveInfo info : getPackageManager().queryIntentActivities(home, 0)) {
      String pkg = info.activityInfo.packageName;
      if (pkg.equals(getPackageName()) || pkg.equals("com.android.settings")) continue;
      startActivity(new Intent(home).setComponent(new ComponentName(pkg, info.activityInfo.name)));
      return;
    }
    startActivity(new Intent(Settings.ACTION_SETTINGS));
  }

  @Override
  protected void onDestroy() {
    unregisterReceiver(networkChange);
    handler.removeCallbacksAndMessages(null);
    if (web != null) web.destroy();
    if (uploads != null) uploads.close();
    super.onDestroy();
  }

  /** Remote debugging only when explicitly requested; any normal launch turns it back off. */
  private void applyDebugFlag(Intent intent) {
    boolean debug = intent != null && intent.getBooleanExtra("debug", false);
    WebView.setWebContentsDebuggingEnabled(debug);
    Log.i(TAG, "WebView remote debugging " + (debug ? "ON" : "off"));
  }

  /** A saved opt-in for panels where the two-finger gesture is unreliable. */
  private void applyMenuButtonFlag(Intent intent) {
    if (intent != null && intent.hasExtra(PREF_MENU_BUTTON)) {
      getSharedPreferences(PREFS, MODE_PRIVATE).edit()
          .putBoolean(PREF_MENU_BUTTON, intent.getBooleanExtra(PREF_MENU_BUTTON, false)).apply();
    }
    menuButton.setVisibility(getSharedPreferences(PREFS, MODE_PRIVATE)
        .getBoolean(PREF_MENU_BUTTON, false) ? View.VISIBLE : View.GONE);
  }

  /**
   * A saved opt-in for frames whose vendor boot animation keeps covering the kiosk after a power
   * cut. sys.bootanim.exit is a per-boot property, so it has to be set again on every start. It
   * works without root only where SELinux is permissive or the app runs as system; where it is
   * refused, setprop fails, the failure is logged and nothing else changes.
   */
  private void applyBootanimFlag(Intent intent) {
    if (intent != null && intent.hasExtra(PREF_BOOTANIM_EXIT)) {
      getSharedPreferences(PREFS, MODE_PRIVATE).edit()
          .putBoolean(PREF_BOOTANIM_EXIT, intent.getBooleanExtra(PREF_BOOTANIM_EXIT, false)).apply();
    }
    boolean enabled = getSharedPreferences(PREFS, MODE_PRIVATE)
        .getBoolean(PREF_BOOTANIM_EXIT, false);
    Log.i(TAG, "Boot animation exit " + (enabled ? "on" : "off"));
    if (bootanimThread != null) bootanimThread.interrupt();
    if (!enabled) return;
    bootanimThread = new Thread(new Runnable() {
      @Override
      public void run() {
        // The property service may not be ready at the first start after a power cut, so try
        // twice. Both attempts are cheap and setting it when the animation is already gone is
        // harmless.
        for (int attempt = 0; attempt < 2; attempt++) {
          if (Thread.currentThread().isInterrupted()
              || !getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean(PREF_BOOTANIM_EXIT, false)) return;
          Process process = null;
          try {
            process = Runtime.getRuntime().exec(
                new String[] {"/system/bin/setprop", "sys.bootanim.exit", "1"});
            // Process.waitFor(timeout) requires API 26; bounded polling also works on API 23.
            long deadline = SystemClock.elapsedRealtime() + 2000;
            while (true) {
              try {
                int rc = process.exitValue();
                if (rc != 0) Log.w(TAG, "setprop sys.bootanim.exit exited " + rc);
                break;
              } catch (IllegalThreadStateException running) {
                if (SystemClock.elapsedRealtime() >= deadline) {
                  Log.w(TAG, "setprop sys.bootanim.exit timed out");
                  break;
                }
                Thread.sleep(50);
              }
            }
          } catch (IOException e) {
            Log.w(TAG, "Could not set sys.bootanim.exit");
            return;
          } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return;
          } finally {
            if (process != null) process.destroy();
          }
          if (attempt == 0) {
            try {
              Thread.sleep(RETRY_MS);
            } catch (InterruptedException e) {
              Thread.currentThread().interrupt();
              return;
            }
          }
        }
      }
    }, "bootanim-exit");
    bootanimThread.start();
  }

  /** Turns the Home alias on or off. The shell can't enable a component of a release app. */
  private void applyHomeFlag(Intent intent) {
    if (intent == null || !intent.hasExtra("home")) return;
    boolean home = intent.getBooleanExtra("home", false);
    getPackageManager().setComponentEnabledSetting(new ComponentName(this, getPackageName() + ".Home"),
        home ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DEFAULT,
        PackageManager.DONT_KILL_APP);
    Log.i(TAG, "Home alias " + (home ? "on" : "off"));
  }

  /** Turns BootReceiver on or off, for frames that keep their own Home app. Same reason as above. */
  private void applyBootFlag(Intent intent) {
    if (intent == null || !intent.hasExtra("boot")) return;
    boolean boot = intent.getBooleanExtra("boot", false);
    getPackageManager().setComponentEnabledSetting(new ComponentName(this, BootReceiver.class),
        boot ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DEFAULT,
        PackageManager.DONT_KILL_APP);
    Log.i(TAG, "Start after boot " + (boot ? "on" : "off"));
  }

  /** Watches for the two-finger exit hold; all touches still go to the page (after a stale-touch reset). */
  @Override
  public boolean dispatchTouchEvent(MotionEvent e) {
    switch (e.getActionMasked()) {
      case MotionEvent.ACTION_DOWN:
        // Android sends DOWN only when every earlier finger has lifted. If the page still holds a
        // touch from before (see cancelPageTouches), clear it first so this tap is not read as a
        // second finger. With no stale touch the cancel is a no-op.
        cancelPageTouches();
        break;
      case MotionEvent.ACTION_POINTER_DOWN:
        if (e.getPointerCount() == 2) {
          for (int i = 0; i < 2; i++) {
            exitIds[i] = e.getPointerId(i);
            exitX[i] = e.getX(i);
            exitY[i] = e.getY(i);
          }
          exitArmed = true;
          handler.removeCallbacks(showControls);
          handler.postDelayed(showControls, EXIT_HOLD_MS);
        } else {
          cancelExit(); // 3+ fingers
        }
        break;
      case MotionEvent.ACTION_MOVE:
        if (exitArmed) {
          for (int i = 0; i < 2; i++) {
            int idx = e.findPointerIndex(exitIds[i]);
            if (idx < 0 || Math.hypot(e.getX(idx) - exitX[i], e.getY(idx) - exitY[i]) > EXIT_SLOP_PX) {
              cancelExit();
              break;
            }
          }
        }
        break;
      case MotionEvent.ACTION_POINTER_UP:
      case MotionEvent.ACTION_UP:
      case MotionEvent.ACTION_CANCEL:
        cancelExit();
        break;
      default:
        break;
    }
    return super.dispatchTouchEvent(e);
  }

  private void cancelExit() {
    if (!exitArmed) return;
    exitArmed = false;
    handler.removeCallbacks(showControls);
  }

  /**
   * Ends any touch the page thinks is still down. On a PF1007L (2026-10-16) the WebView sometimes
   * kept one touch "down" for good after the two-finger controls opened (not every time), while
   * Android reported no touch at all. Every later tap then arrived as a second finger and the page
   * ignored it (no pointerdown). A cancel resets the page's touch state; with no touch active it
   * does nothing.
   */
  private void cancelPageTouches() {
    if (web == null) return;
    // The stuck touch was pointer id 1 (the second finger of the hold), so a single-pointer cancel
    // (id 0) left it in place. Name every id the panel can use; the page ignores ids it isn't holding.
    MotionEvent.PointerProperties[] props = new MotionEvent.PointerProperties[CANCEL_POINTER_IDS];
    MotionEvent.PointerCoords[] coords = new MotionEvent.PointerCoords[CANCEL_POINTER_IDS];
    for (int i = 0; i < CANCEL_POINTER_IDS; i++) {
      props[i] = new MotionEvent.PointerProperties();
      props[i].id = i;
      props[i].toolType = MotionEvent.TOOL_TYPE_FINGER;
      coords[i] = new MotionEvent.PointerCoords();
    }
    long now = SystemClock.uptimeMillis();
    MotionEvent cancel = MotionEvent.obtain(now, now, MotionEvent.ACTION_CANCEL, CANCEL_POINTER_IDS,
        props, coords, 0, 0, 1f, 1f, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0);
    web.dispatchTouchEvent(cancel);
    cancel.recycle();
  }

  @Override
  public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    if (hasFocus) hideSystemUi();
    else cancelPageTouches(); // a dialog or another app took over mid-touch
  }

  private void hideSystemUi() {
    getWindow().getDecorView().setSystemUiVisibility(
        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
  }

  @Override
  public void onBackPressed() {
    if (web.canGoBack()) web.goBack();
  }
}
