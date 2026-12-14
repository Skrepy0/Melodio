package com.skrepy.melodio.plugins;

/**
 * Playback intent survives preparation and temporary interruptions. A prepared
 * track alone is never permission to start audio.
 */
final class AudioFocusState {
    private boolean enabled = true;
    private boolean granted;
    private boolean requested;
    private boolean interrupted;
    private boolean delayed;

    boolean isEnabled() {
        return enabled;
    }

    boolean wantsPlayback() {
        return requested;
    }

    void setEnabled(boolean value) {
        if (enabled == value) return;
        enabled = value;
        granted = false;
        interrupted = false;
        delayed = false;
    }

    void requestPlay() {
        requested = true;
        interrupted = false;
        delayed = false;
    }

    void pause() {
        requested = false;
        interrupted = false;
        delayed = false;
    }

    void onRequestResult(boolean wasGranted, boolean wasDelayed) {
        granted = wasGranted;
        delayed = wasDelayed && requested;
        if (!wasGranted && !wasDelayed) requested = false;
    }

    void loseFocus(boolean temporary) {
        if (!enabled) return;
        granted = false;
        delayed = false;
        interrupted = temporary && requested;
        if (!temporary) requested = false;
    }

    void gainFocus() {
        if (!enabled) return;
        granted = true;
        interrupted = false;
        delayed = false;
    }

    void abandon() {
        granted = false;
        delayed = false;
    }

    boolean needsFocusRequest() {
        return enabled && requested && !granted && !interrupted && !delayed;
    }

    boolean canStart() {
        return requested && (!enabled || granted);
    }
}
