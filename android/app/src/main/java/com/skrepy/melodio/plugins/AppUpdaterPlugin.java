package com.skrepy.melodio.plugins;

import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;
import okhttp3.Response;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy = new AtomicBoolean();
    private final AtomicBoolean cancelled = new AtomicBoolean();
    private final UpdateHttp http = new UpdateHttp();
    private UpdateRelease release;
    private SharedPreferences prefs;
    private File directory, apk, partial;
    private String status = "idle", errorCode;
    private long downloaded;
    private volatile boolean destroyed;

    @Override public void load() {
        prefs = getContext().getSharedPreferences("app-updater", 0);
        directory = new File(getContext().getFilesDir(), "app-updates");
        apk = new File(directory, "update.apk");
        partial = new File(directory, "update.part");
        worker.execute(this::restore);
    }

    private void restore() {
        try {
            String saved = prefs.getString("candidate", null);
            if (saved == null) {
                apk.delete();
                partial.delete();
                return;
            }
            JSONObject value = new JSONObject(saved);
            release = new UpdateRelease(value.getJSONObject("manifest"), value.getString("url"),
                value.optString("notes"), value.getString("releaseUrl"));
            if (release.code <= UpdateApk.code(UpdateApk.installed(getContext()))) {
                clearCandidate();
                status = "current";
            } else if ("ready".equals(prefs.getString("status", ""))) {
                status = "verifying";
                UpdateApk.verify(getContext(), apk, release);
                downloaded = release.size;
                status = "ready";
            } else {
                partial.delete();
                status = "available".equals(prefs.getString("status", "")) ? "available" : "interrupted";
            }
        } catch (Exception e) {
            apk.delete();
            partial.delete();
            release = null;
            prefs.edit().clear().apply();
            status = "error";
            errorCode = "INTERRUPTED";
        }
    }

    private void clearCandidate() {
        release = null;
        downloaded = 0;
        apk.delete();
        partial.delete();
        prefs.edit().clear().apply();
    }

    private JSObject snapshot() throws Exception {
        var current = UpdateApk.installed(getContext());
        JSObject result = new JSObject();
        result.put("status", status);
        result.put("currentVersion", current.versionName);
        result.put("currentVersionCode", UpdateApk.code(current));
        result.put("downloadedBytes", downloaded);
        result.put("totalBytes", release == null ? 0 : release.size);
        if (release != null) result.put("release", release.summary());
        if (errorCode != null) result.put("errorCode", errorCode);
        return result;
    }
    private void emit() {
        if (destroyed) return;
        try { notifyListeners("updateStatus", snapshot()); } catch (Exception ignored) { /* bridge gone */ }
    }
    private void persist() throws Exception {
        if (release != null) prefs.edit().putString("candidate", release.persist().toString()).putString("status", status).commit();
    }
    private static String code(Exception error) {
        String value = error.getMessage();
        return value != null && value.matches("[A-Z_]{3,40}") ? value : "NETWORK";
    }
    private void failed(PluginCall call, Exception error) {
        errorCode = code(error);
        status = "error";
        emit();
        call.reject(errorCode, errorCode, error);
    }
    private interface Operation { void run() throws Exception; }
    private void run(PluginCall call, Operation operation) {
        if (!busy.compareAndSet(false, true)) { call.reject("BUSY", "BUSY"); return; }
        worker.execute(() -> {
            try { errorCode = null; operation.run(); }
            catch (Exception e) { failed(call, e); }
            finally { busy.set(false); }
        });
    }

    @PluginMethod public void getStatus(PluginCall call) {
        worker.execute(() -> {
            try {
                if ("ready".equals(status)) {
                    UpdateApk.verify(getContext(), apk, release);
                }
                call.resolve(snapshot());
            } catch (Exception e) {
                apk.delete();
                failed(call, e);
            }
        });
    }

    @PluginMethod public void checkForUpdate(PluginCall call) {
        run(call, () -> {
            http.reset();
            status = "checking";
            emit();
            JSONObject latest = new JSONObject(http.text(UpdateHttp.LATEST, 262144));
            if (latest.optBoolean("draft", true) || latest.optBoolean("prerelease", true)) throw new Exception("INVALID_RELEASE");
            String tag = latest.getString("tag_name");
            if (!tag.matches("v(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)")) throw new Exception("INVALID_RELEASE");
            JSONArray assets = latest.getJSONArray("assets");
            JSONObject metadata = asset(assets, "update.json");
            if (UpdateRelease.integer(metadata, "size") > 65536) throw new Exception("INVALID_RELEASE");
            String metadataUrl = metadata.getString("browser_download_url");
            if (!metadataUrl.equals("https://github.com/Skrepy0/Melodio/releases/download/" + tag + "/update.json")) throw new Exception("INVALID_RELEASE");
            JSONObject manifest = new JSONObject(http.text(metadataUrl, 65536));
            String name = manifest.getJSONObject("apk").getString("fileName");
            JSONObject binary = asset(assets, name);
            UpdateRelease candidate = new UpdateRelease(manifest, binary.getString("browser_download_url"),
                latest.optString("body", ""), latest.getString("html_url"));
            if (!("v" + candidate.version).equals(tag) || candidate.size != UpdateRelease.integer(binary, "size") ||
                !candidate.url.equals("https://github.com/Skrepy0/Melodio/releases/download/" + tag + "/" + name)) throw new Exception("INVALID_RELEASE");
            if (candidate.minSdk > Build.VERSION.SDK_INT) throw new Exception("UNSUPPORTED_ANDROID");
            clearCandidate();
            if (candidate.code <= UpdateApk.code(UpdateApk.installed(getContext()))) {
                status = "current";
            } else {
                release = candidate;
                status = "available";
                persist();
            }
            emit();
            call.resolve(snapshot());
        });
    }
    private static JSONObject asset(JSONArray assets, String name) throws Exception {
        JSONObject found = null;
        for (int i = 0; i < assets.length(); i++) {
            JSONObject item = assets.getJSONObject(i);
            if (name.equals(item.optString("name"))) {
                if (found != null || !"uploaded".equals(item.optString("state"))) throw new Exception("INVALID_RELEASE");
                found = item;
            }
        }
        if (found == null) throw new Exception("MISSING_ASSET");
        return found;
    }

    @PluginMethod public void downloadUpdate(PluginCall call) {
        // Claim busy before enqueueing; only the worker ever mutates candidate/status/files.
        if (!busy.compareAndSet(false, true)) { call.reject("BUSY", "BUSY"); return; }
        cancelled.set(false);
        http.reset();
        worker.execute(() -> {
            try {
                errorCode = null;
                if (release == null) throw new Exception("NO_CANDIDATE");
                if (!directory.isDirectory() && !directory.mkdirs()) throw new Exception("STORAGE");
                if (directory.getUsableSpace() < release.size + 10485760) throw new Exception("NO_SPACE");
                status = "downloading";
                downloaded = 0;
                apk.delete();
                persist();
                emit();
                long lastEmit = 0;
                try (Response response = http.open(release.url);
                     var input = response.body().byteStream();
                     var output = new FileOutputStream(partial)) {
                    long length = response.body().contentLength();
                    if (length != -1 && length != release.size) throw new Exception("CHECKSUM_MISMATCH");
                    byte[] buffer = new byte[65536];
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        if (cancelled.get() || destroyed) throw new Exception("CANCELLED");
                        downloaded += count;
                        if (downloaded > release.size) throw new Exception("CHECKSUM_MISMATCH");
                        output.write(buffer, 0, count);
                        long now = android.os.SystemClock.elapsedRealtime();
                        if (now - lastEmit >= 250) { emit(); lastEmit = now; }
                    }
                    output.getFD().sync();
                }
                if (cancelled.get()) throw new Exception("CANCELLED");
                status = "verifying";
                emit();
                UpdateApk.verify(getContext(), partial, release);
                if (cancelled.get()) throw new Exception("CANCELLED");
                if (!partial.renameTo(apk)) throw new Exception("STORAGE");
                status = "ready";
                persist();
                emit();
                call.resolve(snapshot());
            } catch (Exception e) {
                partial.delete();
                apk.delete();
                if (cancelled.get()) {
                    status = "available"; downloaded = 0; errorCode = null;
                    try { persist(); emit(); call.resolve(snapshot()); } catch (Exception nested) { failed(call, nested); }
                } else {
                    failed(call, e);
                }
            } finally { busy.set(false); }
        });
    }
    @PluginMethod public void cancelDownload(PluginCall call) {
        cancelled.set(true);
        http.cancel();
        worker.execute(() -> {
            try { call.resolve(snapshot()); } catch (Exception e) { failed(call, e); }
        });
    }
    @PluginMethod public void installUpdate(PluginCall call) {
        run(call, () -> {
            if (!"ready".equals(status) || release == null) throw new Exception("NO_CANDIDATE");
            UpdateApk.verify(getContext(), apk, release);
            JSObject result = new JSObject();
            if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
                result.put("status", "permissionRequired");
                call.resolve(result);
                return;
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".updates", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.setClipData(ClipData.newRawUri("Melodio update", uri));
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startActivity(intent);
                    result.put("status", "installerOpened");
                    call.resolve(result);
                } catch (Exception e) { call.reject("INSTALL_UNAVAILABLE", "INSTALL_UNAVAILABLE", e); }
            });
        });
    }
    @PluginMethod public void openInstallSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT < 26) { call.resolve(); return; }
        getActivity().runOnUiThread(() -> {
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())));
                call.resolve();
            } catch (Exception e) { call.reject("INSTALL_UNAVAILABLE", "INSTALL_UNAVAILABLE", e); }
        });
    }
    @Override protected void handleOnDestroy() {
        destroyed = true;
        cancelled.set(true);
        http.cancel();
        worker.shutdown();
    }
}
