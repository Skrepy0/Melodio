package com.skrepy.melodio.plugins;

import androidx.annotation.NonNull;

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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

@CapacitorPlugin(name = "EmbeddedPython")
public class EmbeddedPythonPlugin extends Plugin {

    private static final String SOURCE = EmbeddedSourceAvailability.MIGU_SOURCE;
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
            resolveCurrent("done");
            return;
        }
        List<String> sourceNames = readSourceNames(clients);

        int limit = call.getInt("limit", 5);
        int timeout = call.getInt("totalTimeOut", 30);
        currentTask = executor.submit(() -> {
            try {
                if (!isCurrent(requestId, call)) return;
                if (!Python.isStarted()) {
                    Python.start(new AndroidPlatform(getContext()));
                }
                String raw = Python.getInstance()
                        .getModule("embedded_search")
                        .callAttr("search", sourceNames, keyword, limit, (double) timeout)
                        .toString();
                if (!isCurrent(requestId, call)) return;
                JSONObject response = new JSONObject(raw);
                JSONArray items = response.optJSONArray("items");
                if (items == null) items = new JSONArray();
                if (items.length() > 0) {
                    JSObject partial = new JSObject();
                    partial.put("requestId", requestId);
                    partial.put("source", SOURCE);
                    partial.put("items", items);
                    notifyListeners("searchPartial", partial);
                }
                if (items.length() == 0 && hasFailedSource(response.optJSONArray("sources"))) {
                    call.reject("Embedded source failed");
                    clearCurrent(requestId, call);
                    return;
                }
                resolveCurrent("done");
            } catch (Exception error) {
                if (isCurrent(requestId, call)) {
                    call.reject("Embedded search failed: " + error.getMessage(), error);
                    clearCurrent(requestId, call);
                }
            }
        });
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
            resolveCurrent("cancelled");
        }
        if (currentTask != null) {
            currentTask.cancel(true);
            currentTask = null;
        }
    }

    private synchronized void resolveCurrent(String status) {
        if (currentCall == null || currentRequestId == null) return;
        PluginCall call = currentCall;
        String requestId = currentRequestId;
        clearCurrent(requestId, call);
        JSObject result = new JSObject();
        result.put("requestId", requestId);
        result.put("status", status);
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
            if (!name.isEmpty() && !names.contains(name)) names.add(name);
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
