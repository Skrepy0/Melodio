package com.skrepy.melodio.plugins;

import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Protocol;
import okhttp3.Response;
import okhttp3.ResponseBody;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class UpdateCheckerTest {
    private final AtomicLong now = new AtomicLong(1700000000000L);
    private final AtomicInteger requests = new AtomicInteger();
    private final AtomicReference<String> body = new AtomicReference<>(manifest().toString());
    public UpdateCheckerTest() throws Exception {}
    private static JSONObject manifest() throws Exception {
        return new JSONObject().put("schemaVersion", 1).put("applicationId", "com.skrepy.melodio")
            .put("version", "0.1.4").put("versionCode", 3).put("minSdkVersion", 24)
            .put("apk", new JSONObject().put("fileName", "Melodio-0.1.4.apk")
                .put("size", 100).put("sha256", "a".repeat(64)));
    }
    private UpdateChecker checker() {
        OkHttpClient client = new OkHttpClient.Builder().addInterceptor(chain -> {
            assertEquals("https://github.com/Skrepy0/Melodio/releases/latest/download/update.json",
                chain.request().url().toString());
            requests.incrementAndGet();
            return new Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1)
                .code(200).message("OK")
                .body(ResponseBody.create(MediaType.parse("application/json"), body.get())).build();
        }).build();
        return new UpdateChecker(new UpdateHttp(client, now::get), now::get);
    }
    @Test public void legacyManifestWithoutNotesStillDiscoversThePinnedApk() throws Exception {
        UpdateRelease result = checker().check();
        assertEquals(3, result.code);
        assertEquals("", result.notes);
        assertEquals("https://github.com/Skrepy0/Melodio/releases/download/v0.1.4/Melodio-0.1.4.apk", result.url);
        assertEquals("https://github.com/Skrepy0/Melodio/releases/tag/v0.1.4", result.releaseUrl);
    }
    @Test public void releaseNotesComeFromTheManifestAsPlainText() throws Exception {
        body.set(manifest().put("notes", "### Added\n- 中文更新 <script>").toString());
        assertEquals("### Added\n- 中文更新 <script>", checker().check().notes);
    }
    @Test public void repeatedChecksReuseValidatedMetadataForFiveMinutes() throws Exception {
        UpdateChecker checker = checker();
        assertEquals(3, checker.check().code);
        body.set(manifest().put("versionCode", 4).toString());
        now.addAndGet(299999);
        assertEquals(3, checker.check().code);
        assertEquals(1, requests.get());
        now.incrementAndGet();
        assertEquals(4, checker.check().code);
        assertEquals(2, requests.get());
    }
    @Test public void invalidMetadataIsNotCached() throws Exception {
        UpdateChecker checker = checker();
        body.set(manifest().put("applicationId", "other").toString());
        assertThrows(Exception.class, checker::check);
        body.set(manifest().toString());
        assertEquals(3, checker.check().code);
        assertEquals(2, requests.get());
    }
    @Test public void unsafeVersionsCannotConstructAnInstallSource() throws Exception {
        body.set(manifest().put("version", "../other").toString());
        assertThrows(Exception.class, () -> checker().check());
    }
    @Test public void structuredNotesAreRejected() throws Exception {
        body.set(manifest().put("notes", new JSONObject().put("unexpected", true)).toString());
        assertThrows(Exception.class, () -> checker().check());
    }
}
