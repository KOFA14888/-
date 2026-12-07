package com.kofa.aicamera;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Мост WebView -> Android: сохранение/шаринг фото, вибрация, тосты, инфо об устройстве.
 */
public class NativeBridge {

    private static final String TAG = "AICamera";
    private static final String ALBUM = "AI Камера";

    private final Activity activity;

    public NativeBridge(Activity activity) {
        this.activity = activity;
    }

    /** Сохраняет JPEG (base64 без префикса) в галерею. Возвращает строку с URI или путь. */
    @JavascriptInterface
    public String saveBase64(String base64, String displayName) {
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            return saveJpeg(data, displayName);
        } catch (Exception e) {
            Log.e(TAG, "saveBase64", e);
            return "error:" + e.getMessage();
        }
    }

    /** Сохраняет и открывает системное меню «Поделиться». */
    @JavascriptInterface
    public boolean shareBase64(String base64, String displayName) {
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            String uriStr = saveJpeg(data, displayName);
            Uri uri = uriStr.startsWith("content://") ? Uri.parse(uriStr) : null;
            if (uri == null) {
                uri = Uri.fromFile(new File(uriStr));
            }
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/jpeg");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(Intent.createChooser(send, "Поделиться фото"));
            return true;
        } catch (Exception e) {
            Log.e(TAG, "shareBase64", e);
            return false;
        }
    }

    @JavascriptInterface
    public void toast(final String message) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(activity, message, Toast.LENGTH_SHORT).show();
            }
        });
    }

    @JavascriptInterface
    public void vibrate(long millis) {
        Vibrator v = (Vibrator) activity.getSystemService(Context.VIBRATOR_SERVICE);
        if (v == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= 26) {
            v.vibrate(VibrationEffect.createOneShot(millis, VibrationEffect.DEFAULT_AMPLITUDE));
        } else {
            v.vibrate(millis);
        }
    }

    @JavascriptInterface
    public String deviceInfo() {
        try {
            JSONObject o = new JSONObject();
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("model", Build.MODEL);
            o.put("manufacturer", Build.MANUFACTURER);
            o.put("appVersion", activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0).versionName);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    /** HTTP POST для облачной дорисовки (в WebView file:// нет CORS-ограничений). */
    @JavascriptInterface
    public String httpPost(String url, String headersJson, String body) {
        return http("POST", url, headersJson, body);
    }

    @JavascriptInterface
    public String httpGet(String url, String headersJson) {
        return http("GET", url, headersJson, null);
    }

    private String http(String method, String url, String headersJson, String body) {
        java.net.HttpURLConnection c = null;
        try {
            java.net.URL u = new java.net.URL(url);
            c = (java.net.HttpURLConnection) u.openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(180000);
            c.setRequestMethod(method);
            JSONObject h = new JSONObject(headersJson == null || headersJson.isEmpty()
                    ? "{}" : headersJson);
            java.util.Iterator<String> keys = h.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                c.setRequestProperty(k, h.getString(k));
            }
            if (body != null) {
                c.setDoOutput(true);
                OutputStream os = c.getOutputStream();
                os.write(body.getBytes("UTF-8"));
                os.close();
            }
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            java.io.ByteArrayOutputStream buf = new java.io.ByteArrayOutputStream();
            byte[] chunk = new byte[32768];
            int n;
            if (in != null) {
                while ((n = in.read(chunk)) > 0) {
                    buf.write(chunk, 0, n);
                }
                in.close();
            }
            String text = new String(buf.toByteArray(), "UTF-8");
            if (code < 200 || code >= 300) {
                return "error:HTTP " + code + " "
                        + (text.length() > 400 ? text.substring(0, 400) : text);
            }
            return text;
        } catch (Exception e) {
            Log.w(TAG, "http " + method + " failed", e);
            return "error:" + e;
        } finally {
            if (c != null) {
                c.disconnect();
            }
        }
    }

    @JavascriptInterface
    public void exit() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.finish();
            }
        });
    }

    // ------------------------------------------------------------------

    private String saveJpeg(byte[] data, String displayName) throws Exception {
        if (displayName == null || displayName.isEmpty()) {
            displayName = defaultName();
        }
        if (!displayName.toLowerCase(Locale.US).endsWith(".jpg")) {
            displayName = displayName + ".jpg";
        }
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, displayName);
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
        values.put(MediaStore.Images.Media.DATE_TAKEN, System.currentTimeMillis());

        if (Build.VERSION.SDK_INT >= 29) {
            values.put(MediaStore.Images.Media.RELATIVE_PATH,
                    Environment.DIRECTORY_PICTURES + "/" + ALBUM);
            values.put(MediaStore.Images.Media.IS_PENDING, 1);
            Uri uri = activity.getContentResolver()
                    .insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                throw new Exception("MediaStore insert вернул null");
            }
            OutputStream out = activity.getContentResolver().openOutputStream(uri);
            out.write(data);
            out.flush();
            out.close();
            ContentValues done = new ContentValues();
            done.put(MediaStore.Images.Media.IS_PENDING, 0);
            activity.getContentResolver().update(uri, done, null, null);
            return uri.toString();
        }

        File dir = new File(Environment.getExternalStoragePublicDirectory(
                Environment.DIRECTORY_PICTURES), ALBUM);
        if (!dir.exists() && !dir.mkdirs()) {
            Log.w(TAG, "не удалось создать папку " + dir);
        }
        File file = uniqueFile(dir, displayName);
        FileOutputStream out = new FileOutputStream(file);
        out.write(data);
        out.flush();
        out.close();
        values.put(MediaStore.Images.Media.DATA, file.getAbsolutePath());
        Uri uri = null;
        try {
            uri = activity.getContentResolver()
                    .insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        } catch (Exception ignored) {
        }
        MediaScannerConnection.scanFile(activity, new String[]{file.getAbsolutePath()},
                new String[]{"image/jpeg"}, null);
        return uri != null ? uri.toString() : file.getAbsolutePath();
    }

    private static File uniqueFile(File dir, String name) {
        File f = new File(dir, name);
        if (!f.exists()) {
            return f;
        }
        int i = 2;
        String base = name.substring(0, name.length() - 4);
        while (i < 500) {
            f = new File(dir, base + "_" + i + ".jpg");
            if (!f.exists()) {
                return f;
            }
            i++;
        }
        return new File(dir, base + "_" + System.currentTimeMillis() + ".jpg");
    }

    private static String defaultName() {
        return "IMG_" + new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US)
                .format(new Date());
    }
}
