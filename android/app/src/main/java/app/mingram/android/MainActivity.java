package app.mingram.android;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/** Mingram for Android: a thin shell around the web client at web.mingram.app. */
public class MainActivity extends Activity {
    private static final String HOME_HOST = "web.mingram.app";
    private static final String HOME_URL = "https://" + HOME_HOST + "/";
    private static final int FILE_REQUEST = 1;
    private static final int PERMISSION_REQUEST = 2;
    private static final int STORAGE_REQUEST = 3;

    private WebView webView;
    private TextView offlineView;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingPermission;
    private Intent pendingChooserIntent;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        offlineView = new TextView(this);
        offlineView.setText(R.string.offline);
        offlineView.setGravity(Gravity.CENTER);
        offlineView.setPadding(48, 48, 48, 48);
        offlineView.setTextColor(Color.parseColor("#A8692E"));
        offlineView.setBackgroundColor(Color.WHITE);
        offlineView.setVisibility(View.GONE);
        offlineView.setOnClickListener(v -> {
            offlineView.setVisibility(View.GONE);
            webView.reload();
        });
        root.addView(offlineView, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " MingramAndroid/" + BuildConfig.VERSION_NAME);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl());
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) offlineView.setVisibility(View.VISIBLE);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    boolean isMultiple = params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
                    boolean isMedia = isMediaOnly(params.getAcceptTypes());
                    Intent intent;
                    if (isMedia && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        // The system photo picker needs no storage permission and always grants read access
                        intent = new Intent(MediaStore.ACTION_PICK_IMAGES);
                        if (isMultiple) {
                            intent.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, MediaStore.getPickImagesMaxLimit());
                        }
                    } else {
                        intent = params.createIntent();
                        if (isMultiple) intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    }
                    if (isMedia && Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                        && checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE)
                            != PackageManager.PERMISSION_GRANTED) {
                        // Some gallery apps return media URIs that only apps with storage access can read
                        pendingChooserIntent = intent;
                        requestPermissions(new String[] {Manifest.permission.READ_EXTERNAL_STORAGE}, STORAGE_REQUEST);
                        return true;
                    }
                    try {
                        startActivityForResult(intent, FILE_REQUEST);
                    } catch (ActivityNotFoundException e) {
                        if (!MediaStore.ACTION_PICK_IMAGES.equals(intent.getAction())) throw e;
                        // No photo picker on this device: use the regular file chooser
                        startActivityForResult(params.createIntent(), FILE_REQUEST);
                    }
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handlePermissionRequest(request));
            }
        });

        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, length) -> {
            if (url.startsWith("http")) openExternal(Uri.parse(url));
        });

        // Injected objects only appear in pages loaded after this call, so it has to come before `loadUrl`
        Updater updater = new Updater(this);
        webView.addJavascriptInterface(new NativeBridge(updater), "MingramNative");

        if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(resolveStartUrl(getIntent()));
        }

        if (savedInstanceState == null) updater.checkInBackground();
    }

    /** Lets the web menu trigger a manual update check */
    private static final class NativeBridge {
        private final Updater updater;

        NativeBridge(Updater updater) {
            this.updater = updater;
        }

        @JavascriptInterface
        public void checkUpdate() {
            updater.checkNow();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri data = intent.getData();
        if (data != null) webView.loadUrl(resolveStartUrl(intent));
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    // `tg://` links open inside the web client, which understands them through `#?tgaddr=`
    private String resolveStartUrl(Intent intent) {
        Uri data = intent != null ? intent.getData() : null;
        if (data != null && "tg".equals(data.getScheme())) {
            return HOME_URL + "#?tgaddr=" + Uri.encode(data.toString());
        }
        return HOME_URL;
    }

    private boolean handleUrl(Uri uri) {
        String scheme = uri.getScheme();
        if ("tg".equals(scheme)) {
            webView.loadUrl(HOME_URL + "#?tgaddr=" + Uri.encode(uri.toString()));
            return true;
        }
        if (HOME_HOST.equals(uri.getHost())) return false;
        openExternal(uri);
        return true;
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
            // No app can open this link
        }
    }

    // True when the page asks only for photos and videos
    private static boolean isMediaOnly(String[] acceptTypes) {
        boolean hasType = false;
        for (String type : acceptTypes) {
            if (type == null || type.trim().isEmpty()) continue;
            String trimmed = type.trim();
            if (!trimmed.startsWith("image/") && !trimmed.startsWith("video/")) return false;
            hasType = true;
        }
        return hasType;
    }

    private void handlePermissionRequest(PermissionRequest request) {
        // Only the Mingram web client may use the camera and microphone
        Uri origin = request.getOrigin();
        if (origin == null || !"https".equals(origin.getScheme()) || !HOME_HOST.equals(origin.getHost())) {
            request.deny();
            return;
        }
        List<String> needed = new ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)
                && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.CAMERA);
            }
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)
                && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.RECORD_AUDIO);
            }
        }
        if (needed.isEmpty()) {
            request.grant(request.getResources());
            return;
        }
        pendingPermission = request;
        requestPermissions(needed.toArray(new String[0]), PERMISSION_REQUEST);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == STORAGE_REQUEST) {
            // Open the chooser either way: without the permission the system picker may still grant access
            Intent intent = pendingChooserIntent;
            pendingChooserIntent = null;
            if (intent == null || fileCallback == null) return;
            try {
                startActivityForResult(intent, FILE_REQUEST);
            } catch (ActivityNotFoundException e) {
                fileCallback.onReceiveValue(null);
                fileCallback = null;
            }
            return;
        }
        if (requestCode != PERMISSION_REQUEST || pendingPermission == null) return;
        boolean isGranted = results.length > 0;
        for (int result : results) isGranted &= result == PackageManager.PERMISSION_GRANTED;
        if (isGranted) {
            pendingPermission.grant(pendingPermission.getResources());
        } else {
            pendingPermission.deny();
        }
        pendingPermission = null;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != FILE_REQUEST || fileCallback == null) return;
        fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data));
        fileCallback = null;
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            moveTaskToBack(true);
        }
    }
}
