package com.skrepy.melodio.plugins;

import org.junit.Test;
import static org.junit.Assert.*;

public class UpdatePolicyTest {
    @Test public void restrictsOriginsAndRepository() {
        assertTrue(UpdatePolicy.isAssetUrl("https://github.com/Skrepy0/Melodio/releases/download/v0.1.4/Melodio-0.1.4.apk"));
        assertFalse(UpdatePolicy.isAssetUrl("https://github.com/attacker/other/releases/download/v1/x.apk"));
        assertFalse(UpdatePolicy.isAssetUrl("http://github.com/Skrepy0/Melodio/releases/download/v1/x.apk"));
        assertFalse(UpdatePolicy.isAssetUrl("https://github.com.evil.test/Skrepy0/Melodio/releases/download/v1/x.apk"));
        assertFalse(UpdatePolicy.isRedirectUrl("https://localhost/x"));
        assertFalse(UpdatePolicy.isRedirectUrl("https://github.com@evil.test/x"));
        assertFalse(UpdatePolicy.isRedirectUrl("https://release-assets.githubusercontent.com:8443/x"));
        assertTrue(UpdatePolicy.isRedirectUrl("https://release-assets.githubusercontent.com/github-production-release-asset/x"));
    }
    @Test public void requiresHigherCodeBoundedSizeAndCanonicalHash() {
        assertTrue(UpdatePolicy.validManifest("0.1.4", 3, 24, "Melodio-0.1.4.apk", 100, "a".repeat(64)));
        assertFalse(UpdatePolicy.validManifest("0.1.4", 0, 24, "Melodio-0.1.4.apk", 100, "a".repeat(64)));
        assertFalse(UpdatePolicy.validManifest("0.1.4", 3, 24, "../x.apk", 100, "a".repeat(64)));
        assertFalse(UpdatePolicy.validManifest("0.1.4-beta", 3, 24, "x.apk", 100, "a".repeat(64)));
        assertFalse(UpdatePolicy.validManifest("0.1.4", 3, 24, "Melodio-0.1.4.apk", UpdatePolicy.MAX_APK + 1, "a".repeat(64)));
        assertFalse(UpdatePolicy.validManifest("0.1.4", 3, 24, "Melodio-0.1.4.apk", 100, "bad"));
    }
}
