package com.skrepy.melodio.plugins;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;

/** Shuffle traversal independent of queue display order and Android lifecycle. */
final class ShuffleNavigator {
    private final Random random;
    private List<String> entries = new ArrayList<>();
    private final Set<String> played = new HashSet<>();
    private final List<String> history = new ArrayList<>();
    private final List<String> pending = new ArrayList<>();
    private int cursor = -1;

    ShuffleNavigator(Random random) {
        this.random = random;
    }

    void reset(List<String> keys, int currentIndex) {
        entries = new ArrayList<>(keys);
        played.clear();
        history.clear();
        pending.clear();
        cursor = -1;
        select(currentIndex);
    }

    /** Keep history across reorder/artwork refresh and remove vanished entries. */
    void sync(List<String> keys, int currentIndex) {
        entries = new ArrayList<>(keys);
        played.retainAll(keys);
        pending.retainAll(keys);
        int retainedCursor = -1;
        List<String> retained = new ArrayList<>();
        for (int i = 0; i < history.size(); i++) {
            if (keys.contains(history.get(i))) {
                retained.add(history.get(i));
                if (i <= cursor) retainedCursor = retained.size() - 1;
            }
        }
        history.clear();
        history.addAll(retained);
        cursor = retainedCursor;
        select(currentIndex);
    }

    /** Only newly inserted requests gain priority; metadata updates cannot replay them. */
    void sync(List<String> keys, int currentIndex, List<String> playNextKeys) {
        List<String> added = new ArrayList<>();
        for (String key : playNextKeys) if (!entries.contains(key)) added.add(key);
        sync(keys, currentIndex);
        // Display order already puts the latest request first.
        for (int i = added.size() - 1; i >= 0; i--) {
            String key = added.get(i);
            if (keys.contains(key) && !played.contains(key)) pending.add(0, key);
        }
    }

    void select(int index) {
        if (index < 0 || index >= entries.size()) return;
        String key = entries.get(index);
        pending.remove(key);
        if (cursor >= 0 && history.get(cursor).equals(key)) return;
        while (history.size() > cursor + 1) history.remove(history.size() - 1);
        history.add(key);
        cursor++;
        played.add(key);
    }

    int next(boolean repeat) {
        if (entries.isEmpty()) return -1;
        if (!pending.isEmpty()) {
            int index = entries.indexOf(pending.remove(0));
            select(index);
            return index;
        }
        if (cursor + 1 < history.size()) return entries.indexOf(history.get(++cursor));
        List<String> candidates = new ArrayList<>();
        for (String key : entries) if (!played.contains(key)) candidates.add(key);
        if (candidates.isEmpty()) {
            if (!repeat) return -1;
            played.clear();
            candidates.addAll(entries);
            if (entries.size() > 1 && cursor >= 0) candidates.remove(history.get(cursor));
        }
        String key = candidates.get(random.nextInt(candidates.size()));
        int index = entries.indexOf(key);
        // A single-entry repeating queue still consumes its new round.
        played.add(key);
        select(index);
        return index;
    }

    int previous() {
        if (cursor <= 0) return -1;
        return entries.indexOf(history.get(--cursor));
    }
}
