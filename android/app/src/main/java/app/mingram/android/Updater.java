package app.mingram.android;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * Checks the latest GitHub release once per launch. When a newer APK exists, asks the user, downloads it into the
 * app cache, checks its SHA-256 and opens the system installer. Android always asks the user to confirm the install
 */
final class Updater {
    private static final String LATEST_URL =
        "https://github.com/mingram-app/mingram-web/releases/latest/download/latest.json";
    private static final String ALLOWED_PREFIX = "https://github.com/mingram-app/mingram-web/releases/download/";
    private static final int TIMEOUT_MS = 20000;

    private final Activity activity;
    private final boolean isZh = Locale.getDefault().getLanguage().startsWith("zh");

    Updater(Activity activity) {
        this.activity = activity;
    }

    void checkInBackground() {
        check(false);
    }

    /** Manual check from the menu: also tells the user when there is nothing to update. */
    void checkNow() {
        check(true);
    }

    private void check(boolean isManual) {
        new Thread(() -> {
            try {
                JSONObject android = new JSONObject(new String(fetch(LATEST_URL), "UTF-8")).getJSONObject("android");
                int code = android.getInt("versionCode");
                String url = android.getString("url");
                if (code <= BuildConfig.VERSION_CODE || !url.startsWith(ALLOWED_PREFIX)) {
                    if (isManual) toast(isZh ? "已是最新版本 " + BuildConfig.VERSION_NAME : "You have the latest version " + BuildConfig.VERSION_NAME);
                    return;
                }
                String version = android.optString("version", "");
                String sha256 = android.optString("sha256", "");
                activity.runOnUiThread(() -> askToUpdate(version, url, sha256));
            } catch (Exception ignored) {
                // No network or no release info: try again on the next launch
                if (isManual) toast(isZh ? "检查更新失败，请检查网络后重试" : "Could not check for updates, please try again");
            }
        }).start();
    }

    private void toast(String text) {
        activity.runOnUiThread(() -> Toast.makeText(activity, text, Toast.LENGTH_LONG).show());
    }

    private void askToUpdate(String version, String url, String sha256) {
        if (activity.isFinishing()) return;
        new AlertDialog.Builder(activity)
            .setTitle(isZh ? "Mingram 有新版本 " + version : "Mingram " + version + " is available")
            .setMessage(isZh ? "点「立即更新」自动下载并安装，聊天记录和登录状态都会保留。"
                : "Tap Update to download and install it. Your chats and login stay as they are.")
            .setPositiveButton(isZh ? "立即更新" : "Update", (d, w) -> download(url, sha256))
            .setNegativeButton(isZh ? "稍后" : "Later", null)
            .show();
    }

    private void download(String url, String sha256) {
        AlertDialog progress = new AlertDialog.Builder(activity)
            .setMessage(isZh ? "正在下载新版本…" : "Downloading the update…")
            .setCancelable(false)
            .show();
        new Thread(() -> {
            File apk = null;
            try {
                byte[] data = fetch(url);
                if (!sha256.isEmpty() && !sha256.equalsIgnoreCase(hex(MessageDigest.getInstance("SHA-256").digest(data)))) {
                    throw new IllegalStateException("Checksum mismatch");
                }
                File dir = new File(activity.getCacheDir(), "updates");
                dir.mkdirs();
                apk = new File(dir, "Mingram.apk");
                try (FileOutputStream out = new FileOutputStream(apk)) {
                    out.write(data);
                }
            } catch (Exception e) {
                apk = null;
            }
            File result = apk;
            activity.runOnUiThread(() -> {
                progress.dismiss();
                if (result == null) {
                    new AlertDialog.Builder(activity)
                        .setMessage(isZh ? "下载失败，请稍后重试" : "Download failed, please try again later")
                        .setPositiveButton("OK", null)
                        .show();
                    return;
                }
                install(result);
            });
        }).start();
    }

    private void install(File apk) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.getPackageManager().canRequestPackageInstalls()) {
            new AlertDialog.Builder(activity)
                .setMessage(isZh ? "第一次更新需要允许 Mingram 安装应用。打开开关后返回，再点一次「立即更新」。"
                    : "Allow Mingram to install apps, then come back and tap Update again.")
                .setPositiveButton(isZh ? "去设置" : "Settings", (d, w) -> activity.startActivity(
                    new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName()))))
                .setNegativeButton(isZh ? "取消" : "Cancel", null)
                .show();
            return;
        }
        Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".updates", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        activity.startActivity(intent);
    }

    private static byte[] fetch(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(TIMEOUT_MS);
        connection.setReadTimeout(TIMEOUT_MS * 3);
        connection.setInstanceFollowRedirects(true);
        try (InputStream in = connection.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
            return out.toByteArray();
        } finally {
            connection.disconnect();
        }
    }

    private static String hex(byte[] bytes) {
        StringBuilder builder = new StringBuilder();
        for (byte b : bytes) builder.append(String.format("%02x", b));
        return builder.toString();
    }
}
