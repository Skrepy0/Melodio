package com.skrepy.melodio.plugins;

import org.junit.Test;
import java.io.IOException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import okhttp3.OkHttpClient;
import okhttp3.MediaType;
import okhttp3.Protocol;
import okhttp3.Response;
import okhttp3.ResponseBody;
import static org.junit.Assert.*;

public class UpdateHttpTest {
    private final AtomicLong now = new AtomicLong(1700000000000L);
    private final AtomicInteger requests = new AtomicInteger();
    private UpdateHttp http(int status, String... headers) {
        OkHttpClient client = new OkHttpClient.Builder().addInterceptor(chain -> {
            requests.incrementAndGet();
            Response.Builder response = new Response.Builder().request(chain.request())
                .protocol(Protocol.HTTP_1_1).code(status).message("fixture")
                .body(ResponseBody.create(MediaType.parse("application/json"), "{}"));
            for (int i = 0; i < headers.length; i += 2) response.header(headers[i], headers[i + 1]);
            return response.build();
        }).build();
        return new UpdateHttp(client, now::get);
    }
    @Test public void discoversLatestManifestWithoutGitHubApi() {
        assertEquals("https://github.com/Skrepy0/Melodio/releases/latest/download/update.json", UpdateHttp.LATEST);
    }
    @Test public void forbiddenWithoutRateLimitEvidenceIsNotReportedAsFrequent() {
        IOException error = assertThrows(IOException.class, () -> http(403).text(UpdateHttp.LATEST, 65536));
        assertEquals("NETWORK", error.getMessage());
    }
    @Test public void retryAfterSuppressesRequestsUntilTheServerDeadlineEvenAfterReset() {
        UpdateHttp http = http(429, "Retry-After", "120");
        assertThrows(IOException.class, () -> http.text(UpdateHttp.LATEST, 65536));
        http.reset();
        now.addAndGet(119999);
        assertThrows(IOException.class, () -> http.text(UpdateHttp.LATEST, 65536));
        assertEquals(1, requests.get());
        now.incrementAndGet();
        assertThrows(IOException.class, () -> http.text(UpdateHttp.LATEST, 65536));
        assertEquals(2, requests.get());
    }
    @Test public void retryAfterHttpDateIsHonoured() {
        UpdateHttp http = http(429, "Retry-After", "Tue, 14 Nov 2023 22:15:20 GMT");
        assertThrows(IOException.class, () -> http.text(UpdateHttp.LATEST, 65536));
        now.addAndGet(119999);
        assertThrows(IOException.class, () -> http.text(UpdateHttp.LATEST, 65536));
        assertEquals(1, requests.get());
        now.incrementAndGet();
        assertThrows(IOException.class, () -> http.text(UpdateHttp.LATEST, 65536));
        assertEquals(2, requests.get());
    }
    @Test public void rateLimitedForbiddenUsesResetHeader() {
        UpdateHttp http = http(403, "X-RateLimit-Remaining", "0", "X-RateLimit-Reset", "1700000120");
        assertEquals("RATE_LIMIT", assertThrows(IOException.class,
            () -> http.text(UpdateHttp.LATEST, 65536)).getMessage());
        now.addAndGet(119999);
        assertThrows(IOException.class, () -> http.text(UpdateHttp.LATEST, 65536));
        assertEquals(1, requests.get());
    }
    @Test public void ordinaryServerFailureDoesNotBlockAnImmediateManualRetry() {
        UpdateHttp http = http(500);
        for (int i = 0; i < 2; i++) assertEquals("NETWORK",
            assertThrows(IOException.class, () -> http.text(UpdateHttp.LATEST, 65536)).getMessage());
        assertEquals(2, requests.get());
    }
    @Test public void manifestRedirectCannotLeaveTrustedHosts() {
        UpdateHttp http = http(302, "Location", "https://example.org/update.json");
        assertEquals("INVALID_RELEASE", assertThrows(IOException.class,
            () -> http.text(UpdateHttp.LATEST, 65536)).getMessage());
        assertEquals(1, requests.get());
    }
}
