package com.skrepy.melodio.plugins;

import org.json.JSONObject;

final class UpdateRelease {
    final String version, name, hash, url, notes, releaseUrl;
    final long code, size;
    final int minSdk;

    UpdateRelease(JSONObject manifest, String url, String notes, String releaseUrl) throws Exception {
        if (integer(manifest, "schemaVersion") != 1 ||
            !"com.skrepy.melodio".equals(manifest.getString("applicationId"))) throw new Exception("INVALID_RELEASE");
        version = manifest.getString("version");
        code = integer(manifest, "versionCode");
        minSdk = Math.toIntExact(integer(manifest, "minSdkVersion"));
        JSONObject apk = manifest.getJSONObject("apk");
        name = apk.getString("fileName");
        hash = apk.getString("sha256");
        size = integer(apk, "size");
        if (!UpdatePolicy.validManifest(version, code, minSdk, name, size, hash) ||
            !UpdatePolicy.isAssetUrl(url) ||
            !url.endsWith("/" + name) ||
            !releaseUrl.equals("https://github.com/Skrepy0/Melodio/releases/tag/v" + version)) {
            throw new Exception("INVALID_RELEASE");
        }
        this.url = url;
        this.notes = notes == null ? "" : notes.substring(0, Math.min(notes.length(), 32768));
        this.releaseUrl = releaseUrl;
    }
    static long integer(JSONObject object, String key) throws Exception {
        Object value = object.get(key);
        if (!(value instanceof Integer) && !(value instanceof Long)) throw new Exception("INVALID_RELEASE");
        return ((Number) value).longValue();
    }
    JSONObject manifest() throws Exception {
        return new JSONObject().put("schemaVersion", 1).put("applicationId", "com.skrepy.melodio")
            .put("version", version).put("versionCode", code).put("minSdkVersion", minSdk)
            .put("apk", new JSONObject().put("fileName", name).put("size", size).put("sha256", hash));
    }
    JSONObject persist() throws Exception {
        return new JSONObject().put("manifest", manifest()).put("url", url).put("notes", notes).put("releaseUrl", releaseUrl);
    }
    JSONObject summary() throws Exception {
        return new JSONObject().put("version", version).put("versionCode", code)
            .put("notes", notes).put("size", size).put("releaseUrl", releaseUrl);
    }
}
