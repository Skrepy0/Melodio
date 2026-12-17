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

    @Test public void playNextTakesPriorityOverForwardHistoryAndIsConsumedOnce() {
        ShuffleNavigator nav = navigator();
        nav.next(false);
        nav.previous();
        List<String> queue = Arrays.asList("a", "insert", "b", "c", "d");
        nav.sync(queue, 0, Collections.singletonList("insert"));
        assertEquals(1, nav.next(false));
        assertEquals(0, nav.previous());
        assertEquals(1, nav.next(false));
        Set<Integer> seen = new HashSet<>(Arrays.asList(0, 1));
        int next;
        while ((next = nav.next(false)) >= 0) assertTrue(seen.add(next));
    }

    @Test public void latestPlayNextComesFirstAndMetadataRefreshDoesNotRescheduleIt() {
        ShuffleNavigator nav = navigator();
        List<String> queue = Arrays.asList("a", "second", "first", "b", "c", "d");
        List<String> priority = Arrays.asList("second", "first");
        nav.sync(queue, 0, priority);
        nav.sync(queue, 0, priority);
        assertEquals(1, nav.next(false));
        nav.sync(queue, 1, priority);
        assertEquals(2, nav.next(false));
        nav.sync(queue, 2, priority);
        Set<Integer> seen = new HashSet<>(Arrays.asList(0, 1, 2));
        int next;
        while ((next = nav.next(false)) >= 0) assertTrue(seen.add(next));
        assertEquals(queue.size(), seen.size());
    }

    @Test public void priorityFollowsReorderAndDropsRemovedEntries() {
        ShuffleNavigator nav = navigator();
        nav.sync(Arrays.asList("a", "first", "second", "b"), 0,
                Arrays.asList("first", "second"));
        nav.sync(Arrays.asList("b", "second", "a"), 2,
                Collections.singletonList("second"));
        assertEquals(1, nav.next(false));
        assertEquals(0, nav.next(false));
        assertEquals(-1, nav.next(false));
    }

    @Test public void manualSelectionConsumesPendingPriority() {
        ShuffleNavigator nav = navigator();
        List<String> queue = Arrays.asList("a", "insert", "b");
        nav.sync(queue, 0, Collections.singletonList("insert"));
        nav.select(1);
        assertEquals(2, nav.next(false));
        assertEquals(-1, nav.next(false));
    }

    @Test public void insertingDuplicateUrlPreservesExistingOccurrenceIdentities() {
        NativeAudioPlugin.SongItem a = new NativeAudioPlugin.SongItem();
        NativeAudioPlugin.SongItem b = new NativeAudioPlugin.SongItem();
        NativeAudioPlugin.SongItem insert = new NativeAudioPlugin.SongItem();
        a.url = b.url = insert.url = "same-url";
        insert.playNextId = "unique-request";
        List<String> before = NativeAudioPlugin.shuffleKeys(Arrays.asList(a, b));
        List<String> after = NativeAudioPlugin.shuffleKeys(Arrays.asList(a, insert, b));
        assertEquals(before.get(0), after.get(0));
        assertEquals(before.get(1), after.get(2));
        assertNotEquals(after.get(0), after.get(1));
        assertNotEquals(after.get(2), after.get(1));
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
