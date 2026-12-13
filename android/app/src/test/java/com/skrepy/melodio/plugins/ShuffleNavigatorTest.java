package com.skrepy.melodio.plugins;

import org.junit.Test;
import java.util.*;
import static org.junit.Assert.*;

public class ShuffleNavigatorTest {
    private final List<String> songs = Arrays.asList("a", "b", "c", "d");

    private ShuffleNavigator navigator() {
        ShuffleNavigator nav = new ShuffleNavigator(new Random(42));
        nav.reset(songs, 0);
        return nav;
    }

    @Test public void visitsEveryEntryOnceThenStops() {
        ShuffleNavigator nav = navigator();
        Set<Integer> seen = new HashSet<>();
        seen.add(0);
        for (int i = 0; i < 3; i++) assertTrue(seen.add(nav.next(false)));
        assertEquals(4, seen.size());
        assertEquals(-1, nav.next(false));
    }

    @Test public void newRoundsIncludeEveryEntryAndAvoidImmediateRepeats() {
        ShuffleNavigator nav = navigator();
        int previous = 0;
        for (int i = 0; i < 3; i++) previous = nav.next(true);
        for (int round = 0; round < 5; round++) {
            Set<Integer> seen = new HashSet<>();
            for (int i = 0; i < 4; i++) {
                int next = nav.next(true);
                assertNotEquals(previous, next);
                assertTrue(seen.add(next));
                previous = next;
            }
        }
    }

    @Test public void previousAndNextRetraceHistory() {
        ShuffleNavigator nav = navigator();
        int first = nav.next(false);
        int second = nav.next(false);
        assertEquals(first, nav.previous());
        assertEquals(0, nav.previous());
        assertEquals(-1, nav.previous());
        assertEquals(first, nav.next(false));
        assertEquals(second, nav.next(false));
    }

    @Test public void reorderAndMetadataRefreshPreserveHistoryAndRound() {
        ShuffleNavigator nav = navigator();
        int next = nav.next(false);
        String playing = songs.get(next);
        List<String> reordered = Arrays.asList("d", "c", "b", "a");
        nav.sync(reordered, reordered.indexOf(playing));
        nav.sync(reordered, reordered.indexOf(playing));
        assertEquals(3, nav.previous());
        assertEquals(reordered.indexOf(playing), nav.next(false));
        Set<String> seen = new HashSet<>(Arrays.asList("a", playing));
        assertTrue(seen.add(reordered.get(nav.next(false))));
        assertTrue(seen.add(reordered.get(nav.next(false))));
        assertEquals(-1, nav.next(false));
    }

    @Test public void explicitSelectionConsumesTrackAndTruncatesForwardHistory() {
        ShuffleNavigator nav = navigator();
        nav.next(false);
        nav.previous();
        nav.select(3);
        assertEquals(0, nav.previous());
        assertEquals(3, nav.next(false));
        int next;
        while ((next = nav.next(false)) >= 0) assertNotEquals(3, next);
    }

    @Test public void reconcilesRemovedAndAddedTracks() {
        ShuffleNavigator nav = navigator();
        nav.select(1);
        nav.sync(Arrays.asList("b", "e"), 0);
        assertEquals(-1, nav.previous());
        assertEquals(1, nav.next(false));
        assertEquals(-1, nav.next(false));
    }

    @Test public void handlesEmptyAndSingleEntryQueues() {
        ShuffleNavigator nav = new ShuffleNavigator(new Random(1));
        nav.reset(Collections.emptyList(), -1);
        assertEquals(-1, nav.next(true));
        assertEquals(-1, nav.previous());
        nav.reset(Collections.singletonList("a"), 0);
        assertEquals(-1, nav.next(false));
        assertEquals(0, nav.next(true));
    }
}
