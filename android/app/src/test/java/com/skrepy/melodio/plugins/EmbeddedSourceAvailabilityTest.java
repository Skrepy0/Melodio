package com.skrepy.melodio.plugins;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.junit.Test;

public class EmbeddedSourceAvailabilityTest {

    @Test
    public void onlyKnownExecutableSourcesAreAccepted() {
        assertTrue(EmbeddedSourceAvailability.hasExecutableSource(
                new JSONArray().put("MiguMusicClient")));
        assertTrue(EmbeddedSourceAvailability.hasExecutableSource(
                new JSONArray().put("FiveSingMusicClient")));
        assertTrue(EmbeddedSourceAvailability.hasExecutableSource(
                new JSONArray().put("KuwoMusicClient")));
        assertTrue(EmbeddedSourceAvailability.isExecutableSource("BilibiliMusicClient"));
        assertTrue(EmbeddedSourceAvailability.isExecutableSource("ZhuolinMusicClient"));
        assertFalse(EmbeddedSourceAvailability.isExecutableSource("UnknownMusicClient"));
    }

    @Test
    public void missingOrEmptyClientListsDoNotEnableAnImplicitSource() {
        assertFalse(EmbeddedSourceAvailability.hasExecutableSource(null));
        assertFalse(EmbeddedSourceAvailability.hasExecutableSource(new JSONArray()));
    }

    @Test
    public void malformedEntriesDoNotHideAValidExecutableSource() {
        assertTrue(EmbeddedSourceAvailability.hasExecutableSource(
                new JSONArray().put(42).put("MiguMusicClient")));
        assertFalse(EmbeddedSourceAvailability.hasExecutableSource(
                new JSONArray().put(42).put(new JSONArray())));
    }
}
