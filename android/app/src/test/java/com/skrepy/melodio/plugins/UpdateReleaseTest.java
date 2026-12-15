package com.skrepy.melodio.plugins;

import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class UpdateReleaseTest {
    private JSONObject manifest() throws Exception {
        return new JSONObject().put("schemaVersion", 1).put("applicationId", "com.skrepy.melodio")
            .put("version", "0.1.4").put("versionCode", 3).put("minSdkVersion", 24)
            .put("apk", new JSONObject().put("fileName", "Melodio-0.1.4.apk")
                .put("size", 100).put("sha256", "a".repeat(64)));
    }
    private UpdateRelease parse(JSONObject value) throws Exception {
        return new UpdateRelease(value,
            "https://github.com/Skrepy0/Melodio/releases/download/v0.1.4/Melodio-0.1.4.apk",
            "## Added\n- updates", "https://github.com/Skrepy0/Melodio/releases/tag/v0.1.4");
    }
    @Test public void persistsAndRestoresManifestWithoutLosingIdentity() throws Exception {
        UpdateRelease release = parse(manifest());
        JSONObject saved = release.persist();
        UpdateRelease restored = new UpdateRelease(saved.getJSONObject("manifest"),
            saved.getString("url"), saved.getString("notes"), saved.getString("releaseUrl"));
        assertEquals(3, restored.code);
        assertEquals(100, restored.size);
        assertEquals(release.hash, restored.hash);
        assertEquals(release.notes, restored.summary().getString("notes"));
    }
    @Test public void rejectsTruncatedOrCoercedNumbers() throws Exception {
        assertThrows(Exception.class, () -> parse(manifest().put("versionCode", 3.5)));
        assertThrows(Exception.class, () -> parse(manifest().put("versionCode", "3")));
        assertThrows(Exception.class, () -> parse(manifest().put("minSdkVersion", 4294967320L)));
    }
    @Test public void rejectsWrongSchemaPackageOrMissingMetadata() throws Exception {
        assertThrows(Exception.class, () -> parse(manifest().put("schemaVersion", 2)));
        assertThrows(Exception.class, () -> parse(manifest().put("applicationId", "evil")));
        JSONObject missing = manifest();
        missing.remove("apk");
        assertThrows(Exception.class, () -> parse(missing));
    }
    @Test public void rejectsMismatchedNotesPageAndUnsafeDownload() throws Exception {
        assertThrows(Exception.class, () -> new UpdateRelease(manifest(),
            "https://evil.test/Melodio-0.1.4.apk", "", "https://github.com/Skrepy0/Melodio/releases/tag/v0.1.4"));
        assertThrows(Exception.class, () -> new UpdateRelease(manifest(),
            "https://github.com/Skrepy0/Melodio/releases/download/v0.1.4/Melodio-0.1.4.apk",
            "", "https://evil.test/v0.1.4"));
    }
}
