package com.skrepy.melodio.plugins;

import org.junit.Test;
import static org.junit.Assert.*;

public class AudioFocusStateTest {
    private AudioFocusState playing() {
        AudioFocusState state = new AudioFocusState();
        state.requestPlay();
        state.onRequestResult(true, false);
        return state;
    }

    @Test public void playbackRequiresBothIntentAndFocus() {
        AudioFocusState state = new AudioFocusState();
        assertFalse(state.canStart());
        state.requestPlay();
        assertTrue(state.needsFocusRequest());
        assertFalse(state.canStart());
        state.onRequestResult(true, false);
        assertTrue(state.canStart());
    }

    @Test public void permanentLossCancelsAutoplayEvenBeforePreparationCompletes() {
        AudioFocusState state = playing();
        state.loseFocus(false);
        assertFalse(state.canStart());
        assertFalse(state.needsFocusRequest());
        state.gainFocus();
        assertFalse(state.canStart());
    }

    @Test public void transientLossWaitsForGainWithoutStealingFocusDuringPreparation() {
        AudioFocusState state = playing();
        state.loseFocus(true);
        assertFalse(state.canStart());
        assertFalse(state.needsFocusRequest());
        state.loseFocus(true);
        assertTrue(state.wantsPlayback());
        state.gainFocus();
        assertTrue(state.canStart());
    }

    @Test public void gainBeforePreparationStillAllowsTheRequestedTrack() {
        AudioFocusState state = playing();
        state.loseFocus(true);
        state.gainFocus();
        assertTrue(state.canStart());
        assertFalse(state.needsFocusRequest());
    }

    @Test public void manualPauseCancelsResumeAfterTransientLoss() {
        AudioFocusState state = playing();
        state.loseFocus(true);
        state.pause();
        state.gainFocus();
        assertFalse(state.canStart());
    }

    @Test public void manualPauseCancelsPendingAsyncAutoplay() {
        AudioFocusState state = playing();
        state.pause();
        assertFalse(state.canStart());
        assertFalse(state.needsFocusRequest());
    }

    @Test public void delayedGrantDoesNotPlayOrRequestAgainUntilGain() {
        AudioFocusState state = new AudioFocusState();
        state.requestPlay();
        state.onRequestResult(false, true);
        assertFalse(state.canStart());
        assertFalse(state.needsFocusRequest());
        state.gainFocus();
        assertTrue(state.canStart());
    }

    @Test public void pauseCancelsDelayedPlayback() {
        AudioFocusState state = new AudioFocusState();
        state.requestPlay();
        state.onRequestResult(false, true);
        state.pause();
        state.gainFocus();
        assertFalse(state.canStart());
    }

    @Test public void deniedFocusDoesNotLeaveAnAutomaticResumeRequest() {
        AudioFocusState state = new AudioFocusState();
        state.requestPlay();
        state.onRequestResult(false, false);
        assertFalse(state.wantsPlayback());
        state.gainFocus();
        assertFalse(state.canStart());
        state.requestPlay();
        assertTrue(state.canStart());
    }

    @Test public void enablingAfterUnmanagedPlaybackRequiresAFreshGrant() {
        AudioFocusState state = playing();
        state.setEnabled(false);
        assertTrue(state.canStart());
        state.setEnabled(true);
        assertFalse(state.canStart());
        assertTrue(state.needsFocusRequest());
        state.onRequestResult(true, false);
        assertTrue(state.canStart());
    }

    @Test public void disabledFocusIgnoresOldLossAndGainCallbacks() {
        AudioFocusState state = playing();
        state.setEnabled(false);
        state.loseFocus(false);
        state.gainFocus();
        assertTrue(state.canStart());
        state.setEnabled(true);
        assertFalse(state.canStart());
    }

    @Test public void explicitPlayMayRequestFocusAgainAfterAnInterruption() {
        AudioFocusState state = playing();
        state.loseFocus(true);
        state.requestPlay();
        assertTrue(state.needsFocusRequest());
    }

    @Test public void unchangedSettingDoesNotInvalidateAnExistingGrant() {
        AudioFocusState state = playing();
        state.setEnabled(true);
        assertTrue(state.canStart());
    }

    @Test public void abandoningFocusNeverAuthorizesPlayback() {
        AudioFocusState state = playing();
        state.abandon();
        assertFalse(state.canStart());
        assertTrue(state.needsFocusRequest());
    }
}
