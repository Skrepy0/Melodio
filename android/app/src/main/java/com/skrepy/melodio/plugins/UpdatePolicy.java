package com.skrepy.melodio.plugins;

import java.net.URI;
import java.util.Arrays;
import java.util.List;

/** Pure policy, shared by metadata parsing, redirect handling and JVM tests. */
public final class UpdatePolicy {
    public static final long MAX_APK = 512L * 1024 * 1024;
    private static final List<String> REDIRECT_HOSTS = Arrays.asList(
        "github.com", "release-assets.githubusercontent.com",
        "objects.githubusercontent.com", "github-releases.githubusercontent.com");
    private UpdatePolicy() {}

    public static boolean isAssetUrl(String value) {
        try {
            URI uri = URI.create(value);
            return secure(uri) && "github.com".equals(uri.getHost()) &&
                uri.getRawPath().startsWith("/Skrepy0/Melodio/releases/download/") &&
                !uri.getRawPath().contains("..") && uri.getRawQuery() == null;
        } catch (Exception e) { return false; }
    }
    public static boolean isRedirectUrl(String value) {
        try {
            URI uri = URI.create(value);
            return secure(uri) && REDIRECT_HOSTS.contains(uri.getHost());
        } catch (Exception e) { return false; }
    }
    private static boolean secure(URI uri) {
        return "https".equals(uri.getScheme()) && uri.getUserInfo() == null &&
            (uri.getPort() == -1 || uri.getPort() == 443) && uri.getFragment() == null;
    }
    public static boolean validManifest(String version, long code, int sdk, String name, long size, String hash) {
        return version != null && version.matches("(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)") &&
            code > 0 && code <= 2100000000 && sdk >= 24 && sdk <= 100 &&
            ("Melodio-" + version + ".apk").equals(name) && size > 0 && size <= MAX_APK &&
            hash != null && hash.matches("[a-f0-9]{64}");
    }
}
