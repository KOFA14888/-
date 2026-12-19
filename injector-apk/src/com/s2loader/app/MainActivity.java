package com.s2loader.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.concurrent.TimeUnit;

/**
 * One-tap launcher for the internal payload:
 *   extract assets (libpayload.so + AndKittyInjector) -> ensure root ->
 *   find/start com.axlebolt.standoff2 -> run injector with --memfd --hide.
 * The payload itself (bypass/ESP/aim/tracers) activates on JNI_OnLoad;
 * its menu is toggled in-game.
 */
public class MainActivity extends Activity {
    private static final String GAME = "com.axlebolt.standoff2";

    private TextView logView;
    private Button injectBtn;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private volatile boolean busy = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(48, 48, 48, 48);

        TextView title = new TextView(this);
        title.setText("S2 Loader");
        title.setTextSize(26);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("нужен root (su). игра может быть запущена — сам стартану.");
        subtitle.setTextSize(12);
        subtitle.setGravity(Gravity.CENTER);
        root.addView(subtitle);

        injectBtn = new Button(this);
        injectBtn.setText("ЗАПУСТИТЬ ЧИТ");
        injectBtn.setTextSize(20);
        injectBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                startInject();
            }
        });
        root.addView(injectBtn);

        Button logBtn = new Button(this);
        logBtn.setText("лог payload (logcat)");
        logBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                showPayloadLog();
            }
        });
        root.addView(logBtn);

        ScrollView scroll = new ScrollView(this);
        logView = new TextView(this);
        logView.setTextSize(12);
        logView.setTypeface(Typeface.MONOSPACE);
        logView.setPadding(0, 24, 0, 0);
        scroll.addView(logView);
        root.addView(scroll, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);
        log("готово. жми кнопку.");
    }

    private void log(final String line) {
        ui.post(new Runnable() {
            @Override
            public void run() {
                logView.append(line + "\n");
            }
        });
    }

    private void toast(final String line) {
        ui.post(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, line, Toast.LENGTH_LONG).show();
            }
        });
    }

    /** Run a command through `su -c`. Returns null on timeout. */
    private static class Result {
        int code;
        String out;
    }

    private Result sh(String cmd) throws Exception {
        Process p = new ProcessBuilder("su", "-c", cmd)
                .redirectErrorStream(true)
                .start();
        StringBuilder sb = new StringBuilder();
        BufferedReader r = new BufferedReader(
                new InputStreamReader(p.getInputStream(), "UTF-8"));
        String line;
        while ((line = r.readLine()) != null) {
            sb.append(line).append('\n');
            if (sb.length() > 60000) {
                break;
            }
        }
        if (!p.waitFor(90, TimeUnit.SECONDS)) {
            p.destroy();
            return null;
        }
        Result res = new Result();
        res.code = p.exitValue();
        res.out = sb.toString();
        return res;
    }

    private void copyAsset(String asset, File dst) throws Exception {
        InputStream in = getAssets().open(asset);
        try {
            FileOutputStream out = new FileOutputStream(dst);
            try {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                }
            } finally {
                out.close();
            }
        } finally {
            in.close();
        }
        dst.setReadable(true, false);
        dst.setExecutable(true, false);
    }

    private String findPid() throws Exception {
        Result r = sh("pidof " + GAME);
        if (r != null && r.out != null) {
            String[] parts = r.out.trim().split("\\s+");
            if (parts.length > 0 && parts[0].matches("\\d+")) {
                return parts[0];
            }
        }
        r = sh("ps -A | grep " + GAME);
        if (r != null && r.out != null) {
            for (String l : r.out.split("\n")) {
                String[] p = l.trim().split("\\s+");
                if (p.length >= 2 && p[1].matches("\\d+")) {
                    return p[1];
                }
            }
        }
        return null;
    }

    private void startInject() {
        if (busy) {
            return;
        }
        busy = true;
        injectBtn.setEnabled(false);
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    log("--- старт ---");
                    File dir = getFilesDir();
                    File payload = new File(dir, "libpayload.so");
                    File injector = new File(dir, "AndKittyInjector");

                    log("извлекаю файлы...");
                    copyAsset("libpayload.so", payload);
                    copyAsset("AndKittyInjector", injector);

                    log("проверка root...");
                    Result id = sh("id");
                    if (id == null || id.out == null || !id.out.contains("uid=0")) {
                        log("FAIL: нет root (su)");
                        return;
                    }

                    String pid = findPid();
                    if (pid == null) {
                        log("игра не запущена — стартую...");
                        Intent intent = getPackageManager()
                                .getLaunchIntentForPackage(GAME);
                        if (intent == null) {
                            log("FAIL: пакет " + GAME + " не найден");
                            return;
                        }
                        startActivity(intent);
                        long deadline = System.currentTimeMillis() + 45000;
                        while (pid == null
                                && System.currentTimeMillis() < deadline) {
                            Thread.sleep(1000);
                            pid = findPid();
                        }
                    }
                    if (pid == null) {
                        log("FAIL: pid не найден за 45 c");
                        return;
                    }
                    log("pid=" + pid + " — инжект...");

                    String cmd = injector.getAbsolutePath()
                            + " --pid " + pid
                            + " --memfd --hide --libs "
                            + payload.getAbsolutePath();
                    Result r = sh(cmd);
                    if (r == null) {
                        log("FAIL: таймаут инжектора (90 c)");
                        return;
                    }
                    if (r.out != null && r.out.trim().length() > 0) {
                        log(r.out.trim());
                    }
                    if (r.code == 0) {
                        log("OK! Дальше — в игре, меню оверлея.");
                        toast("Инжект OK");
                    } else {
                        log("FAIL: exit=" + r.code);
                        toast("Инжект failed");
                    }
                } catch (Exception e) {
                    log("EXC: " + e);
                } finally {
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            busy = false;
                            injectBtn.setEnabled(true);
                        }
                    });
                }
            }
        }).start();
    }

    private void showPayloadLog() {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Result r = sh("logcat -d -s payload -t 300");
                    if (r == null || r.out == null) {
                        log("logcat fail");
                    } else if (r.out.trim().length() == 0) {
                        log("(logcat пуст — payload ещё не логировал)");
                    } else {
                        log(r.out);
                    }
                } catch (Exception e) {
                    log("EXC: " + e);
                }
            }
        }).start();
    }
}
