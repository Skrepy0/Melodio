package com.skrepy.melodio.plugins;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import okhttp3.Call;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

/** Default TLS verification; redirects are followed only after checking their destination. */
final class UpdateHttp {
    static final String LATEST = "https://api.github.com/repos/Skrepy0/Melodio/releases/latest";
    private final OkHttpClient client = new OkHttpClient.Builder()
        .followRedirects(false).followSslRedirects(false)
        .connectTimeout(20, TimeUnit.SECONDS).readTimeout(30, TimeUnit.SECONDS)
        .callTimeout(10, TimeUnit.MINUTES).build();
    private volatile Call active;
    private volatile boolean cancelled;
    void reset() { cancelled = false; }
    void cancel() { cancelled = true; Call call = active; if (call != null) call.cancel(); }

    Response open(String url) throws IOException {
        if (!LATEST.equals(url) && !UpdatePolicy.isAssetUrl(url)) throw new IOException("INVALID_RELEASE");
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
                int code = response.code();
                response.close();
                throw new IOException(code == 404 ? "NO_RELEASE" : code == 403 || code == 429 ? "RATE_LIMIT" : "NETWORK");
            }
            return response;
        }
        throw new IOException("NETWORK");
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
