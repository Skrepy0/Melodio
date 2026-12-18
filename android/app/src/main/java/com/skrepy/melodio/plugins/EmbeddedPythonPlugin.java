package com.skrepy.melodio.plugins;

import androidx.annotation.NonNull;

import android.util.Log;

import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(name = "EmbeddedPython")
public class EmbeddedPythonPlugin extends Plugin {

    private static final String TAG = "EmbeddedPython";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile Future<?> currentTask;
    private volatile PluginCall currentCall;
    private volatile String currentRequestId;

    @PluginMethod
    public void runtimeInfo(@NonNull PluginCall call) {
        try {
            if (!Python.isStarted()) {
                Python.start(new AndroidPlatform(getContext()));
            }
            PyObject result = Python.getInstance()
                    .getModule("embedded_probe")
                    .callAttr("runtime_info");
            JSObject response = new JSObject();
            response.put("value", result.toString());
            call.resolve(response);
        } catch (Exception error) {
            call.reject("Embedded Python unavailable", error);
        }
    }

    @PluginMethod
    public void search(@NonNull PluginCall call) {
        String requestId = call.getString("requestId");
        String keyword = call.getString("keyword");
        if (requestId == null || requestId.isEmpty()) {
            call.reject("Missing requestId");
            return;
        }
        if (keyword == null || keyword.trim().isEmpty()) {
            call.reject("Missing keyword");
            return;
        }

        cancelCurrentSearch();
        currentRequestId = requestId;
        currentCall = call;

        JSONArray clients = call.getArray("clients");
        if (!EmbeddedSourceAvailability.hasExecutableSource(clients)) {
            resolveCurrent("done", null);
            return;
        }
        List<String> sourceNames = readSourceNames(clients);

        int limit = call.getInt("limit", 5);
        int eachSongTimeOut = call.getInt("eachSongTimeOut", 10);
        int totalTimeOut = call.getInt("totalTimeOut", 30);
        SearchPartialListener listener = new SearchPartialListener(
                this, requestId, call, sourceNames);
        currentTask = executor.submit(() -> {
            try {
                if (!isCurrent(requestId, call)) return;
                if (!Python.isStarted()) {
                    Python.start(new AndroidPlatform(getContext()));
                }
                String raw = Python.getInstance()
                        .getModule("embedded_search")
                        // Chaquopy passes a Java List as an opaque object; String[]
                        // converts to a Python sequence for the source filter.
                        .callAttr(
                                "search_stream",
                                sourceNames.toArray(new String[0]),
                                keyword,
                                limit,
                                (double) eachSongTimeOut,
                                (double) totalTimeOut,
                                getContext().getFilesDir().getAbsolutePath(),
                                PyObject.fromJava(listener))
                        .toString();
                if (!isCurrent(requestId, call)) return;
                JSONObject response = new JSONObject(raw);
                JSONArray items = response.optJSONArray("items");
                if (items == null) items = new JSONArray();
                Map<String, JSONArray> batches = EmbeddedSearchPayload.groupItemsBySource(
                        items, sourceNames);
                // Normally every batch was already delivered while Python was
                // searching. Keep a fallback for a platform which cannot call
                // back into an embedded interpreter object.
                if (listener.emitted.get() == 0) {
                    emitBatches(requestId, batches);
                }
                if (items.length() == 0 && hasFailedSource(response.optJSONArray("sources"))) {
                    call.reject("Embedded source failed");
                    clearCurrent(requestId, call);
                    return;
                }
                resolveCurrent("done", response.optJSONArray("sources"));
            } catch (Exception error) {
                if (isCurrent(requestId, call)) {
                    call.reject("Embedded search failed: " + error.getMessage(), error);
                    clearCurrent(requestId, call);
                }
            }
        });
    }

    /**
     * Passed into Python so each normalized song can be forwarded immediately.
     * Python serializes calls; emitted counts reported items, not failures.
     */
    public static final class SearchPartialListener {
        private final EmbeddedPythonPlugin plugin;
        private final String requestId;
        private final PluginCall call;
        private final List<String> sourceNames;
        public final AtomicInteger emitted = new AtomicInteger();

        SearchPartialListener(
                EmbeddedPythonPlugin plugin,
                String requestId,
                PluginCall call,
                List<String> sourceNames) {
            this.plugin = plugin;
            this.requestId = requestId;
            this.call = call;
            this.sourceNames = new ArrayList<>(sourceNames);
        }

        public void onPartial(String source, String itemsJson) {
            if (!plugin.isCurrent(requestId, call)) return;
            try {
                JSONArray arrived = new JSONArray(itemsJson);
                Map<String, JSONArray> batches = EmbeddedSearchPayload.groupItemsBySource(
                        arrived, sourceNames);
                JSONArray batch = batches.get(source);
                if (batch == null || batch.length() == 0) return;
                if (!plugin.isCurrent(requestId, call)) return;
                JSObject partial = new JSObject();
                partial.put("requestId", requestId);
                partial.put("source", source);
                partial.put("items", batch);
                plugin.notifyListeners("searchPartial", partial);
                emitted.addAndGet(batch.length());
                Log.d(TAG, "stream partial source=" + source + " count=" + batch.length());
            } catch (Exception error) {
                Log.w(TAG, "Unable to forward embedded partial result", error);
            }
        }
    }

    private void emitBatches(String requestId, Map<String, JSONArray> batches) {
        if (!isCurrent(requestId, currentCall)) return;
        for (Map.Entry<String, JSONArray> entry : batches.entrySet()) {
            if (entry.getValue().length() == 0) continue;
            JSObject partial = new JSObject();
            partial.put("requestId", requestId);
            partial.put("source", entry.getKey());
            partial.put("items", entry.getValue());
            notifyListeners("searchPartial", partial);
        }
    }

    @PluginMethod
    public void cancelSearch(@NonNull PluginCall call) {
        String requestId = call.getString("requestId");
        if (requestId != null && requestId.equals(currentRequestId)) {
            cancelCurrentSearch();
        }
        call.resolve();
    }

    private synchronized void cancelCurrentSearch() {
        if (currentRequestId != null && currentCall != null) {
            resolveCurrent("cancelled", null);
        }
        if (currentTask != null) {
            currentTask.cancel(true);
            currentTask = null;
        }
    }

    private synchronized void resolveCurrent(String status, JSONArray sources) {
        if (currentCall == null || currentRequestId == null) return;
        PluginCall call = currentCall;
        String requestId = currentRequestId;
        clearCurrent(requestId, call);
        JSObject result = new JSObject();
        result.put("requestId", requestId);
        result.put("status", status);
        Log.d(TAG, "search terminal status=" + status);
        if (sources != null) {
            result.put("sources", sources);
        }
        call.resolve(result);
    }

    private synchronized void clearCurrent(String requestId, PluginCall call) {
        if (currentRequestId.equals(requestId) && currentCall == call) {
            currentRequestId = null;
            currentCall = null;
        }
    }

    private List<String> readSourceNames(JSONArray clients) {
        List<String> names = new ArrayList<>();
        if (clients == null) return names;
        for (int index = 0; index < clients.length(); index++) {
            String name = clients.optString(index, "").trim();
            if (EmbeddedSourceAvailability.isExecutableSource(name) && !names.contains(name)) {
                names.add(name);
            }
        }
        return names;
    }

    private boolean hasFailedSource(JSONArray sources) {
        if (sources == null) return false;
        for (int index = 0; index < sources.length(); index++) {
            JSONObject source = sources.optJSONObject(index);
            if (source != null && "failed".equals(source.optString("state"))) return true;
        }
        return false;
    }

    private boolean isCurrent(String requestId, PluginCall call) {
        return requestId.equals(currentRequestId) && currentCall == call;
    }

    @Override
    protected void handleOnDestroy() {
        cancelCurrentSearch();
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
