package com.skrepy.melodio.plugins;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

import org.json.JSONObject;
import org.junit.Test;

public class MusicSearchTargetTest {
    @Test
    public void officialUsesBuiltInEndpointAndSecret() throws Exception {
        MusicSearchTarget.Target target = MusicSearchTarget.resolve(
                "official",
                null,
                "official-secret",
                secretRef -> "custom-secret"
        );

        assertEquals("https://api-melodio.skrepy.dpdns.org/api/v1/music/search_stream", target.endpoint.toString());
        assertEquals("official-secret", target.secret);
    }

    @Test
    public void customUsesConfiguredEndpointAndOwnSecret() throws Exception {
        MusicSearchTarget.Target target = MusicSearchTarget.resolve(
                "custom",
                new JSONObject()
                        .put("adapterId", "melodio-v1")
                        .put("baseUrl", "https://custom.example.test/")
                        .put("secretRef", "custom-search-secret-v1")
                        .put("allowInsecureHttp", false),
                "official-secret",
                secretRef -> {
                    assertEquals("custom-search-secret-v1", secretRef);
                    return "custom-secret";
                }
        );

        assertEquals("https://custom.example.test/api/v1/music/search_stream", target.endpoint.toString());
        assertEquals("custom-secret", target.secret);
    }

    @Test
    public void customRejectsInsecureHttpUnlessExplicitlyAllowed() throws Exception {
        JSONObject config = new JSONObject()
                .put("adapterId", "melodio-v1")
                .put("baseUrl", "http://192.168.1.20:8000")
                .put("secretRef", "custom-search-secret-v1")
                .put("allowInsecureHttp", false);

        assertThrows(IllegalArgumentException.class, () -> MusicSearchTarget.resolve(
                "custom", config, "official-secret", secretRef -> "custom-secret"
        ));
    }

    @Test
    public void customAllowsInsecureHttpWhenExplicitlyEnabled() throws Exception {
        JSONObject config = new JSONObject()
                .put("adapterId", "melodio-v1")
                .put("baseUrl", "http://192.168.1.20:8000/")
                .put("secretRef", "custom-search-secret-v1")
                .put("allowInsecureHttp", true);

        MusicSearchTarget.Target target = MusicSearchTarget.resolve(
                "custom", config, "official-secret", secretRef -> "custom-secret"
        );

        assertEquals("http://192.168.1.20:8000/api/v1/music/search_stream", target.endpoint.toString());
        assertEquals("custom-secret", target.secret);
    }

    @Test
    public void customSourceDiscoveryUsesTheSameCredentialBoundary() throws Exception {
        JSONObject config = new JSONObject()
                .put("adapterId", "melodio-v1")
                .put("baseUrl", "https://custom.example.test/")
                .put("secretRef", "custom-search-secret-v1")
                .put("allowInsecureHttp", false);

        MusicSearchTarget.Target target = MusicSearchTarget.resolveSources(
                config,
                secretRef -> {
                    assertEquals("custom-search-secret-v1", secretRef);
                    return "custom-secret";
                }
        );

        assertEquals("https://custom.example.test/api/v1/music/sources", target.endpoint.toString());
        assertEquals("custom-secret", target.secret);
    }

    @Test
    public void customRejectsUnknownAdapterAndNonRootUrl() throws Exception {
        JSONObject unknownAdapter = new JSONObject()
                .put("adapterId", "unknown")
                .put("baseUrl", "https://custom.example.test")
                .put("secretRef", "custom-search-secret-v1");
        assertThrows(IllegalArgumentException.class, () -> MusicSearchTarget.resolve(
                "custom", unknownAdapter, "official-secret", secretRef -> "custom-secret"
        ));

        JSONObject pathUrl = new JSONObject()
                .put("adapterId", "melodio-v1")
                .put("baseUrl", "https://custom.example.test/api")
                .put("secretRef", "custom-search-secret-v1");
        assertThrows(IllegalArgumentException.class, () -> MusicSearchTarget.resolve(
                "custom", pathUrl, "official-secret", secretRef -> "custom-secret"
        ));
    }
}
