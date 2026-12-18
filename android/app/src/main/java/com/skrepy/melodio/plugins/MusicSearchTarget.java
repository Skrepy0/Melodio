package com.skrepy.melodio.plugins;

import org.json.JSONObject;

import okhttp3.HttpUrl;

/** Resolves the selected remote backend without mixing credentials or protocols. */
final class MusicSearchTarget {
    static final String OFFICIAL_BASE_URL = "https://api-melodio.skrepy.dpdns.org";
    static final String SEARCH_PATH = "/api/v1/music/search_stream";
    static final String SOURCES_PATH = "/api/v1/music/sources";
    static final String CUSTOM_ADAPTER_ID = "melodio-v1";

    interface SecretReader {
        String read(String secretRef) throws Exception;
    }

    static final class Target {
        final HttpUrl endpoint;
        final String secret;

        Target(HttpUrl endpoint, String secret) {
            this.endpoint = endpoint;
            this.secret = secret;
        }
    }

    private MusicSearchTarget() {
    }

    static Target resolve(
            String mode,
            JSONObject customConfig,
            String officialSecret,
            SecretReader secretReader
    ) throws Exception {
        if (mode == null || mode.isEmpty() || "official".equals(mode)) {
            return new Target(HttpUrl.get(OFFICIAL_BASE_URL + SEARCH_PATH), officialSecret);
        }
        if (!"custom".equals(mode)) {
            throw new IllegalArgumentException("Unsupported search mode");
        }
        return resolveCustom(customConfig, secretReader, SEARCH_PATH);
    }

    static Target resolveSources(
            JSONObject customConfig,
            SecretReader secretReader
    ) throws Exception {
        return resolveCustom(customConfig, secretReader, SOURCES_PATH);
    }

    private static Target resolveCustom(
            JSONObject customConfig,
            SecretReader secretReader,
            String path
    ) throws Exception {
        if (customConfig == null) {
            throw new IllegalArgumentException("Custom search config is required");
        }

        String adapterId = customConfig.optString("adapterId", "");
        if (!CUSTOM_ADAPTER_ID.equals(adapterId)) {
            throw new IllegalArgumentException("Unsupported custom search adapter");
        }

        String baseUrlValue = customConfig.optString("baseUrl", "").trim();
        if (baseUrlValue.isEmpty()) {
            throw new IllegalArgumentException("Custom search base URL is required");
        }
        boolean allowInsecureHttp = customConfig.optBoolean("allowInsecureHttp", false);
        HttpUrl baseUrl;
        try {
            baseUrl = HttpUrl.get(baseUrlValue);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Invalid custom search base URL");
        }

        String scheme = baseUrl.scheme();
        if (!"https".equals(scheme) && !("http".equals(scheme) && allowInsecureHttp)) {
            throw new IllegalArgumentException("HTTPS is required for custom search");
        }
        if (!baseUrl.username().isEmpty() || !baseUrl.password().isEmpty()) {
            throw new IllegalArgumentException("Custom search base URL must not contain credentials");
        }
        if (baseUrl.query() != null || baseUrl.fragment() != null) {
            throw new IllegalArgumentException("Custom search base URL must not contain a query or fragment");
        }
        if (!"/".equals(baseUrl.encodedPath())) {
            throw new IllegalArgumentException("Custom search base URL must point to the server root");
        }

        String secretRef = customConfig.optString("secretRef", "").trim();
        if (secretRef.isEmpty()) {
            throw new IllegalArgumentException("Custom search secret reference is required");
        }
        String secret = secretReader.read(secretRef);
        if (secret == null || secret.trim().isEmpty()) {
            throw new IllegalArgumentException("Custom search credential is not configured");
        }

        return new Target(baseUrl.newBuilder().addPathSegments(path.substring(1)).build(), secret);
    }
}
