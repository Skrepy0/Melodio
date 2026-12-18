package com.skrepy.melodio.plugins;

import android.util.Log;

import androidx.annotation.NonNull;

import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.skrepy.melodio.BuildConfig;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import okhttp3.OkHttpClient;
import okhttp3.Request;

@CapacitorPlugin(name = "MusicSigner")
public class MusicSignerPlugin extends Plugin {

    private static final String TAG = "MusicSignerPlugin";
    private static volatile boolean webViewDestroyed = false;
    private static volatile MusicSignerPlugin instance = null;
    private volatile okhttp3.Call currentCall = null;
    private volatile String currentRequestId = null;
    private volatile okhttp3.Call currentSourceDiscoveryCall = null;
    private volatile String currentSourceDiscoveryRequestId = null;
    private SearchCredentialStore credentialStore;
    private static final int MAX_SOURCE_DISCOVERY_RESPONSE_BYTES = 1024 * 1024;

    /**
     * Called from MainActivity.onRenderProcessGone to stop all native-to-JS
     * communication before the WebView is destroyed.
     */
    public static void onWebViewRendererDestroyed() {
        webViewDestroyed = true;
        if (instance != null) {
            instance.cancelCurrentCall();
        }
        Log.w(TAG, "WebView renderer destroyed - suppressing all native-to-JS events");
    }

    @Override
    public void load() {
        Log.d(TAG, "MusicSigner loaded");
        instance = this;
        webViewDestroyed = false;
        credentialStore = new SearchCredentialStore(getContext());
    }

    private void cancelCurrentCall() {
        if (currentCall != null) {
            currentCall.cancel();
            currentCall = null;
        }
        if (currentSourceDiscoveryCall != null) {
            currentSourceDiscoveryCall.cancel();
            currentSourceDiscoveryCall = null;
        }
    }

    @PluginMethod
    public void search(PluginCall pluginCall) {
        if (currentCall != null && !currentCall.isCanceled()) {
            currentCall.cancel();
            currentCall = null;
        }

        final String requestId = pluginCall.getString("requestId");
        if (requestId == null || requestId.isEmpty()) {
            pluginCall.reject("Missing requestId");
            return;
        }
        String keyword = pluginCall.getString("keyword");
        if (keyword == null || keyword.isEmpty()) {
            pluginCall.reject("Missing keyword");
            return;
        }
        int limit = Objects.requireNonNull(pluginCall.getInt("limit", 5));

        List<String> clients = new ArrayList<>();
        JSONArray clientsArray = pluginCall.getArray("clients");
        if (clientsArray != null) {
            for (int i = 0; i < clientsArray.length(); i++) {
                try {
                    clients.add(clientsArray.getString(i));
                } catch (JSONException e) {
                    pluginCall.reject("Invalid clients array");
                    return;
                }
            }
        }

        long timestamp = System.currentTimeMillis() / 1000;
        String nonce = "cap_" + System.currentTimeMillis() + "_" + (int) (Math.random() * 10000);
        String method = "GET";
        int totalTimeOut = Objects.requireNonNull(pluginCall.getInt("totalTimeOut", 30));
        MusicSearchQuery query = new MusicSearchQuery(keyword, limit, totalTimeOut, clients);
        MusicSearchTarget.Target target;
        try {
            String mode = pluginCall.getString("mode", "official");
            target = MusicSearchTarget.resolve(
                    mode,
                    pluginCall.getObject("custom"),
                    BuildConfig.API_SECRET,
                    credentialStore::readSecret
            );
        } catch (Exception error) {
            pluginCall.reject(error.getMessage() == null ? "Invalid search backend configuration" : error.getMessage());
            return;
        }
        String signStr = method + "&" + MusicSearchTarget.SEARCH_PATH + "&"
                + query.canonical() + "&" + timestamp + "&" + nonce;
        String signature = hmacSha256(target.secret, signStr);

        Request request = new Request.Builder()
                .url(query.url(target.endpoint.toString()))
                .addHeader("X-Timestamp", String.valueOf(timestamp))
                .addHeader("X-Nonce", nonce)
                .addHeader("X-Signature", signature)
                .build();
        int eachSongTimeOut = Objects.requireNonNull(pluginCall.getInt("eachSongTimeOut", 10));
        // Official searches may omit clients and leave the source choice to the backend.
        // Keep transport timeouts positive even when no source name is sent.
        int effectiveSourceCount = Math.max(1, clients.size());
        int timeOut = Math.min(eachSongTimeOut * effectiveSourceCount * limit, 300);
        OkHttpClient client = new OkHttpClient.Builder()
                .callTimeout(totalTimeOut, TimeUnit.SECONDS)
                .connectTimeout(timeOut, TimeUnit.SECONDS)
                .readTimeout(timeOut, TimeUnit.SECONDS)
                .writeTimeout(30, TimeUnit.SECONDS)
                .build();

        final okhttp3.Call call = client.newCall(request);
        currentCall = call;
        currentRequestId = requestId;
        final AtomicBoolean emitted = new AtomicBoolean(false);

        call.enqueue(new okhttp3.Callback() {
            @Override
            public void onFailure(@NonNull okhttp3.Call okCall, @NonNull IOException e) {
                if (okCall.isCanceled()) {
                    Log.d(TAG, "Search request cancelled");
                    resolveSearch(pluginCall, requestId, "cancelled");
                    return;
                }
                if (emitted.get() && isTimeoutFailure(e)) {
                    Log.d(TAG, "Search stopped at timeout after partial results");
                    resolveSearch(pluginCall, requestId, "stopped");
                    return;
                }
                Log.e(TAG, "SSE request failed", e);
                pluginCall.reject("Network error: " + e.getMessage());
            }

            @Override
            public void onResponse(@NonNull okhttp3.Call okCall, @NonNull okhttp3.Response response) {
                if (okCall.isCanceled()) {
                    Log.d(TAG, "Response ignored due to cancellation");
                    response.close();
                    resolveSearch(pluginCall, requestId, "cancelled");
                    return;
                }

                boolean resolved = false;

                try {
                    Log.d(TAG, "Response code: " + response.code());

                    if (!response.isSuccessful()) {
                        String errorBody = "";
                        try (okhttp3.ResponseBody body = response.body()) {
                            if (body != null) {
                                errorBody = body.string();
                            }
                        } catch (Exception e) {
                            errorBody = "Unable to read error body: " + e.getMessage();
                        }
                        String sanitizedError = sanitizeHttpError(response.code(), errorBody);
                        Log.e(TAG, sanitizedError);
                        pluginCall.reject(sanitizedError);
                        return;
                    }

                    try (okhttp3.ResponseBody body = response.body()) {
                        if (body == null) {
                            pluginCall.reject("Empty response");
                            return;
                        }

                        java.io.BufferedReader reader = new java.io.BufferedReader(
                                new java.io.InputStreamReader(body.byteStream(), StandardCharsets.UTF_8));
                        String line;
                        while ((line = reader.readLine()) != null) {
                            if (okCall.isCanceled()) {
                                resolveSearch(pluginCall, requestId, "cancelled");
                                resolved = true;
                                break;
                            }
                            if (line.startsWith("data: ")) {
                                String jsonData = line.substring(6).trim();
                                if (jsonData.isEmpty()) continue;
                                try {
                                    JSONObject eventJson = new JSONObject(jsonData);
                                    String status = eventJson.optString("status");
                                    if ("partial".equals(status)) {
                                        Bridge bridge = getBridge();
                                        if (webViewDestroyed || (bridge != null && bridge.isRendererDestroyed)) {
                                            Log.d(TAG, "WebView destroyed, ignoring partial result");
                                            continue;
                                        }
                                        JSObject partialResult = new JSObject();
                                        partialResult.put("requestId", requestId);
                                        partialResult.put("source", eventJson.getString("source"));
                                        JSONArray items = eventJson.getJSONArray("items");
                                        partialResult.put("items", items);
                                        notifyListeners("searchPartial", partialResult);
                                        if (items.length() > 0) emitted.set(true);
                                    } else if ("done".equals(status)) {
                                        resolveSearch(pluginCall, requestId, "done");
                                        resolved = true;
                                        break;
                                    }
                                } catch (JSONException e) {
                                    Log.w(TAG, "Failed to parse SSE event: " + jsonData, e);
                                }
                            }
                        }

                        if (!resolved) {
                            pluginCall.reject("Stream ended without a done event");
                            resolved = true;
                        }
                    } catch (Exception e) {
                        Log.e(TAG, "Error reading SSE stream", e);
                        if (!resolved) {
                            if (okCall.isCanceled()) resolveSearch(pluginCall, requestId, "cancelled");
                            else pluginCall.reject("Stream error: " + e.getMessage());
                            resolved = true;
                        }
                    }
                } catch (Exception e) {
                    if (!resolved) {
                        pluginCall.reject("Unexpected error: " + e.getMessage());
                    }
                } finally {
                    if (currentCall == okCall) {
                        currentCall = null;
                    }
                }
            }
        });
    }

    @PluginMethod
    public void cancelSearch(PluginCall pluginCall) {
        String requestId = pluginCall.getString("requestId");
        if (requestId != null && requestId.equals(currentRequestId)
                && currentCall != null && !currentCall.isCanceled()) {
            currentCall.cancel();
            currentCall = null;
            Log.d(TAG, "Search cancelled by user");
        }
        pluginCall.resolve();
    }

    @PluginMethod
    public void discoverSources(PluginCall pluginCall) {
        if (currentSourceDiscoveryCall != null && !currentSourceDiscoveryCall.isCanceled()) {
            currentSourceDiscoveryCall.cancel();
            currentSourceDiscoveryCall = null;
        }

        final String requestId = pluginCall.getString("requestId");
        if (requestId == null || requestId.isEmpty()) {
            pluginCall.reject("Missing requestId");
            return;
        }

        final JSONObject customConfig = pluginCall.getObject("custom");
        final MusicSearchTarget.Target target;
        try {
            target = MusicSearchTarget.resolveSources(customConfig, credentialStore::readSecret);
        } catch (Exception error) {
            pluginCall.reject(error.getMessage() == null
                    ? "Invalid source discovery configuration"
                    : error.getMessage());
            return;
        }

        long timestamp = System.currentTimeMillis() / 1000;
        String nonce = "cap_" + System.currentTimeMillis() + "_" + (int) (Math.random() * 10000);
        String signStr = sourceDiscoverySignatureInput(timestamp, nonce);
        String signature = hmacSha256(target.secret, signStr);

        Request request = new Request.Builder()
                .url(target.endpoint)
                .addHeader("X-Timestamp", String.valueOf(timestamp))
                .addHeader("X-Nonce", nonce)
                .addHeader("X-Signature", signature)
                .build();
        int totalTimeOut = Math.max(1, Objects.requireNonNull(pluginCall.getInt("totalTimeOut", 30)));
        OkHttpClient client = new OkHttpClient.Builder()
                .callTimeout(totalTimeOut, TimeUnit.SECONDS)
                .connectTimeout(totalTimeOut, TimeUnit.SECONDS)
                .readTimeout(totalTimeOut, TimeUnit.SECONDS)
                .writeTimeout(30, TimeUnit.SECONDS)
                .build();

        final okhttp3.Call call = client.newCall(request);
        currentSourceDiscoveryCall = call;
        currentSourceDiscoveryRequestId = requestId;

        call.enqueue(new okhttp3.Callback() {
            @Override
            public void onFailure(@NonNull okhttp3.Call okCall, @NonNull IOException error) {
                if (okCall.isCanceled()) {
                    resolveSourceDiscovery(pluginCall, requestId, "cancelled", new JSONArray());
                } else {
                    pluginCall.reject("Network error");
                }
                clearSourceDiscoveryCall(okCall);
            }

            @Override
            public void onResponse(@NonNull okhttp3.Call okCall, @NonNull okhttp3.Response response) {
                try {
                    if (okCall.isCanceled()) {
                        resolveSourceDiscovery(pluginCall, requestId, "cancelled", new JSONArray());
                        return;
                    }
                    if (response.code() == 404) {
                        resolveSourceDiscovery(pluginCall, requestId, "unsupported", new JSONArray());
                        return;
                    }
                    if (!response.isSuccessful()) {
                        String errorBody = readResponseBody(response.body());
                        pluginCall.reject(sanitizeHttpError(response.code(), errorBody));
                        return;
                    }

                    String responseBody = readResponseBody(response.body());
                    JSONObject payload = new JSONObject(responseBody);
                    JSONArray sources = payload.optJSONArray("sources");
                    if (sources == null) {
                        pluginCall.reject("Invalid source discovery response");
                        return;
                    }
                    resolveSourceDiscovery(pluginCall, requestId, "succeeded", sources);
                } catch (JSONException error) {
                    pluginCall.reject("Invalid source discovery response");
                } catch (IOException error) {
                    pluginCall.reject("Invalid source discovery response");
                } finally {
                    response.close();
                    clearSourceDiscoveryCall(okCall);
                }
            }
        });
    }

    @PluginMethod
    public void cancelSourceDiscovery(PluginCall pluginCall) {
        String requestId = pluginCall.getString("requestId");
        if (requestId != null && requestId.equals(currentSourceDiscoveryRequestId)
                && currentSourceDiscoveryCall != null && !currentSourceDiscoveryCall.isCanceled()) {
            currentSourceDiscoveryCall.cancel();
            currentSourceDiscoveryCall = null;
        }
        pluginCall.resolve();
    }

    private void clearSourceDiscoveryCall(okhttp3.Call call) {
        if (currentSourceDiscoveryCall == call) {
            currentSourceDiscoveryCall = null;
            currentSourceDiscoveryRequestId = null;
        }
    }

    private void resolveSourceDiscovery(
            PluginCall pluginCall,
            String requestId,
            String status,
            JSONArray sources
    ) {
        Bridge bridge = getBridge();
        if (webViewDestroyed || (bridge != null && bridge.isRendererDestroyed)) return;
        JSObject result = new JSObject();
        result.put("requestId", requestId);
        result.put("status", status);
        result.put("sources", sources);
        pluginCall.resolve(result);
    }

    private static String readResponseBody(okhttp3.ResponseBody body) throws IOException {
        if (body == null) {
            throw new IOException("Empty response");
        }
        if (body.contentLength() > MAX_SOURCE_DISCOVERY_RESPONSE_BYTES) {
            throw new IOException("Response too large");
        }
        try (InputStream input = body.byteStream();
             ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int total = 0;
            int read;
            while ((read = input.read(buffer)) != -1) {
                total += read;
                if (total > MAX_SOURCE_DISCOVERY_RESPONSE_BYTES) {
                    throw new IOException("Response too large");
                }
                output.write(buffer, 0, read);
            }
            return output.toString(StandardCharsets.UTF_8.name());
        }
    }

    private void resolveSearch(PluginCall pluginCall, String requestId, String status) {
        Bridge bridge = getBridge();
        if (webViewDestroyed || (bridge != null && bridge.isRendererDestroyed)) return;
        JSObject result = new JSObject();
        result.put("requestId", requestId);
        result.put("status", status);
        pluginCall.resolve(result);
    }

    @Override
    protected void handleOnDestroy() {
        Log.d(TAG, "MusicSigner destroyed");
        cancelCurrentCall();
        instance = null;
        credentialStore = null;
    }

    private String hmacSha256(String key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            SecretKeySpec secretKey = new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            mac.init(secretKey);
            byte[] bytes = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : bytes) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new RuntimeException("HMAC error", e);
        }
    }

    static String sanitizeHttpError(int statusCode, String responseBody) {
        StringBuilder message = new StringBuilder("Request failed with code: ")
                .append(statusCode);
        if (responseBody == null || responseBody.isEmpty()) {
            return message.toString();
        }

        try {
            JSONObject payload = new JSONObject(responseBody);
            if (payload.has("code") && !payload.isNull("code")) {
                Object code = payload.get("code");
                if (code instanceof Number) {
                    message.append("\nError code: ").append(((Number) code).intValue());
                }
            }
            if ("Invalid signature".equals(payload.optString("detail"))) {
                message.append("\nInvalid signature");
            }
        } catch (JSONException ignored) {
            // Keep only the HTTP status when the response is not a known JSON error.
        }
        return message.toString();
    }

    static boolean isTimeoutFailure(IOException error) {
        if (error == null) return false;
        if (error instanceof java.io.InterruptedIOException) return true;
        String message = error.getMessage();
        return message != null && message.toLowerCase(java.util.Locale.ROOT).contains("timeout");
    }

    static String sourceDiscoverySignatureInput(long timestamp, String nonce) {
        return "GET&" + MusicSearchTarget.SOURCES_PATH + "&&" + timestamp + "&" + nonce;
    }

}