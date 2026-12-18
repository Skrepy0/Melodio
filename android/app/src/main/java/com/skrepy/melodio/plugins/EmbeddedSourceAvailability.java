package com.skrepy.melodio.plugins;

import org.json.JSONArray;
import org.json.JSONException;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

public final class EmbeddedSourceAvailability {

    public static final String MIGU_SOURCE = "MiguMusicClient";
    public static final String FIVESING_SOURCE = "FiveSingMusicClient";
    private static final Set<String> EXECUTABLE_SOURCES = Collections.unmodifiableSet(
            new HashSet<>(Arrays.asList(
                    "BilibiliMusicClient",
                    "BodianMusicClient",
                    "KugouMusicClient",
                    "KuwoMusicClient",
                    MIGU_SOURCE,
                    FIVESING_SOURCE,
                    "NeteaseMusicClient",
                    "QQMusicClient",
                    "AppleMusicClient",
                    "JooxMusicClient",
                    "QobuzMusicClient",
                    "SunoMusicClient",
                    "MyFreeMP3MusicClient",
                    "TuneHubMusicClient",
                    "XiaoBaiMusicClient",
                    "FangpiMusicClient",
                    "GequbaoMusicClient",
                    "GequhaiMusicClient",
                    "MituMusicClient",
                    "TwoT58MusicClient",
                    "ZhuolinMusicClient"
            ))
    );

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
        return EXECUTABLE_SOURCES.contains(sourceName);
    }
}
