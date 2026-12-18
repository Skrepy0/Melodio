package com.skrepy.melodio.plugins;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

public final class EmbeddedSearchPayload {

    private EmbeddedSearchPayload() {
    }

    public static Map<String, JSONArray> groupItemsBySource(
            JSONArray items,
            List<String> allowedSources) {
        Map<String, JSONArray> grouped = new LinkedHashMap<>();
        if (items == null || allowedSources == null || allowedSources.isEmpty()) {
            return grouped;
        }
        Set<String> allowed = new HashSet<>(allowedSources);
        for (int index = 0; index < items.length(); index++) {
            JSONObject item = items.optJSONObject(index);
            if (item == null) continue;
            String source = item.optString("source", "");
            if (!allowed.contains(source)) continue;
            JSONArray batch = grouped.get(source);
            if (batch == null) {
                batch = new JSONArray();
                grouped.put(source, batch);
            }
            batch.put(item);
        }
        return grouped;
    }
}
