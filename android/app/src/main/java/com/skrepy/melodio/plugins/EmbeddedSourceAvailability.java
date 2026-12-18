package com.skrepy.melodio.plugins;

import org.json.JSONArray;
import org.json.JSONException;

public final class EmbeddedSourceAvailability {

    public static final String MIGU_SOURCE = "MiguMusicClient";

    private EmbeddedSourceAvailability() {
    }

    public static boolean hasExecutableSource(JSONArray clients) {
        if (clients == null || clients.length() == 0) {
            return false;
        }
        for (int index = 0; index < clients.length(); index++) {
            try {
                if (isExecutableSource(clients.getString(index))) {
                    return true;
                }
            } catch (JSONException ignored) {
                // Ignore malformed client entries and continue with valid ones.
            }
        }
        return false;
    }

    public static boolean isExecutableSource(String sourceName) {
        return MIGU_SOURCE.equals(sourceName);
    }
}
