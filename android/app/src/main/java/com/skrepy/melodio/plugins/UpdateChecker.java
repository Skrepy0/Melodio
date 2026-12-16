package com.skrepy.melodio.plugins;

import java.util.function.LongSupplier;
import org.json.JSONObject;

/** Reads only public Release assets; no GitHub API or embedded access token. */
final class UpdateChecker {
    private final UpdateHttp http;
    private final LongSupplier clock;
    private UpdateRelease cached;
    private long checkedAt;

    UpdateChecker(UpdateHttp http) { this(http, System::currentTimeMillis); }
    UpdateChecker(UpdateHttp http, LongSupplier clock) { this.http = http; this.clock = clock; }

    UpdateRelease check() throws Exception {
        long now = clock.getAsLong();
        if (cached != null && now >= checkedAt && now - checkedAt < 300000) return cached;
        JSONObject manifest = new JSONObject(http.text(UpdateHttp.LATEST, 65536));
        if (manifest.has("notes") && !(manifest.get("notes") instanceof String)) throw new Exception("INVALID_RELEASE");
        String version = manifest.getString("version");
        String base = "https://github.com/Skrepy0/Melodio/releases/";
        UpdateRelease result = new UpdateRelease(manifest,
            base + "download/v" + version + "/" + manifest.getJSONObject("apk").getString("fileName"),
            manifest.optString("notes", ""), base + "tag/v" + version);
        cached = result;
        checkedAt = clock.getAsLong();
        return result;
    }
}
