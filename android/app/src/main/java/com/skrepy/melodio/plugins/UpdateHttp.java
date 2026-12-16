package com.skrepy.melodio.plugins;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.text.ParseException;
import java.util.HashMap;
import java.util.Map;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import java.util.function.LongSupplier;
import okhttp3.Call;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

/** Default TLS verification; redirects are followed only after checking their destination. */
final class UpdateHttp {
    static final String LATEST = "https://github.com/Skrepy0/Melodio/releases/latest/download/update.json";
    private final OkHttpClient client;
    private final LongSupplier clock;
    private final Map<String, Long> retryAt = new HashMap<>();
    UpdateHttp() { this(new OkHttpClient.Builder()
        .followRedirects(false).followSslRedirects(false)
        .connectTimeout(20, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS)
        .callTimeout(10, TimeUnit.MINUTES).build(), System::currentTimeMillis); }
    UpdateHttp(OkHttpClient client, LongSupplier clock) { this.client = client; this.clock = clock; }
    private volatile Call active;
    private volatile boolean cancelled;
    void reset() { cancelled = false; }
    void cancel() { cancelled = true; Call call = active; if (call != null) call.cancel(); }

    Response open(String url) throws IOException {
        if (!LATEST.equals(url) && !UpdatePolicy.isAssetUrl(url)) throw new IOException("INVALID_RELEASE");
        String originalUrl = url;
        if (cancelled) throw new IOException("CANCELLED");
        Long deadline = retryAt.get(originalUrl);
        if (deadline != null && clock.getAsLong() < deadline) throw new IOException("RATE_LIMIT");
        for (int redirect = 0; redirect <= 5; redirect++) {
            if (cancelled) throw new IOException("CANCELLED");
            Call call = client.newCall(new Request.Builder().url(url)
                .header("User-Agent", "Melodio-Updater").header("Accept", "*/*").build());
            active = call;
            if (cancelled) call.cancel();
            Response response = call.execute();
            if (response.code() >= 300 && response.code() < 400) {
                String location = response.header("Location");
                okhttp3.HttpUrl target = location == null ? null : response.request().url().resolve(location);
                response.close();
                if (target == null || !UpdatePolicy.isRedirectUrl(target.toString())) throw new IOException("INVALID_RELEASE");
                url = target.toString();
                continue;
            }
            if (!response.isSuccessful() || response.body() == null) {
                try {
                    int code = response.code();
                    long now = clock.getAsLong();
                    long retryAfter = retryAfter(response.header("Retry-After"), now);
                    boolean limited = code == 429 || (code == 403 &&
                        ("0".equals(response.header("X-RateLimit-Remaining")) || retryAfter >= 0 ||
                        (response.body() != null && response.peekBody(4096).string().toLowerCase(Locale.ROOT).contains("rate limit"))));
                    if (limited) {
                        long reset = -1;
                        try { reset = Math.multiplyExact(Long.parseLong(response.header("X-RateLimit-Reset", "")), 1000L); }
                        catch (NumberFormatException | ArithmeticException ignored) { /* Optional header. */ }
                        long until = retryAfter >= 0 ? retryAfter : reset > now ? reset : now + 60000;
                        retryAt.put(originalUrl, Math.max(now + 1000, until));
                    }
                    throw new IOException(code == 404 ? "NO_RELEASE" : limited ? "RATE_LIMIT" : "NETWORK");
                } finally { response.close(); }
            }
            return response;
        }
        throw new IOException("NETWORK");
    }
    private static long retryAfter(String value, long now) {
        if (value == null) return -1;
        try {
            long seconds = Long.parseLong(value.trim());
            if (seconds >= 0) return Math.addExact(now, Math.multiplyExact(seconds, 1000L));
        } catch (NumberFormatException | ArithmeticException ignored) { /* Try HTTP date below. */ }
        try {
            SimpleDateFormat format = new SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss zzz", Locale.US);
            format.setLenient(false);
            return format.parse(value).getTime();
        } catch (ParseException ignored) { return -1; }
    }
    String text(String url, int limit) throws IOException {
        try (Response response = open(url)) {
            if (response.body().contentLength() > limit) throw new IOException("INVALID_RELEASE");
            try (var input = response.body().byteStream(); var output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int length;
                while ((length = input.read(buffer)) != -1) {
                    if (output.size() + length > limit) throw new IOException("INVALID_RELEASE");
                    output.write(buffer, 0, length);
                }
                return output.toString(StandardCharsets.UTF_8.name());
            }
        }
    }
}
