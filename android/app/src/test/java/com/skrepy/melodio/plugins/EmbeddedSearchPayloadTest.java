package com.skrepy.melodio.plugins;

import static org.junit.Assert.assertEquals;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

public class EmbeddedSearchPayloadTest {

    @Test
    public void groupsItemsByAllowedSourceInArrivalOrder() throws Exception {
        JSONArray items = new JSONArray()
                .put(new JSONObject().put("source", "FiveSingMusicClient").put("identifier", "1"))
                .put(new JSONObject().put("source", "MiguMusicClient").put("identifier", "2"))
                .put(new JSONObject().put("source", "FiveSingMusicClient").put("identifier", "3"));

        Map<String, JSONArray> grouped = EmbeddedSearchPayload.groupItemsBySource(
                items,
                Arrays.asList("MiguMusicClient", "FiveSingMusicClient"));

        assertEquals(
                Arrays.asList("FiveSingMusicClient", "MiguMusicClient"),
                new ArrayList<>(grouped.keySet()));
        assertEquals(2, grouped.get("FiveSingMusicClient").length());
        assertEquals(
                "3",
                grouped.get("FiveSingMusicClient")
                        .getJSONObject(1)
                        .getString("identifier"));
        assertEquals(1, grouped.get("MiguMusicClient").length());
    }

    @Test
    public void dropsUnknownMissingAndMalformedItems() throws Exception {
        JSONArray items = new JSONArray()
                .put(new JSONObject().put("source", "KuwoMusicClient").put("identifier", "1"))
                .put(new JSONObject().put("identifier", "2"))
                .put("not an object")
                .put(new JSONObject().put("source", "MiguMusicClient").put("identifier", "3"));

        Map<String, JSONArray> grouped = EmbeddedSearchPayload.groupItemsBySource(
                items,
                Arrays.asList("MiguMusicClient"));

        assertEquals(1, grouped.size());
        assertEquals(1, grouped.get("MiguMusicClient").length());
        assertEquals(
                "3",
                grouped.get("MiguMusicClient")
                        .getJSONObject(0)
                        .getString("identifier"));
    }

    @Test
    public void nullOrEmptyInputYieldsNoBatches() {
        List<String> allowed = Arrays.asList("MiguMusicClient");

        assertEquals(0, EmbeddedSearchPayload.groupItemsBySource(null, allowed).size());
        assertEquals(0, EmbeddedSearchPayload.groupItemsBySource(new JSONArray(), allowed).size());
    }
}
