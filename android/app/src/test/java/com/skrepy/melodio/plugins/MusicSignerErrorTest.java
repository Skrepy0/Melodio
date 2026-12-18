package com.skrepy.melodio.plugins;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;

import org.junit.Test;

import java.io.IOException;
import java.net.SocketTimeoutException;

public class MusicSignerErrorTest {
    @Test
    public void exposesStableBusinessCodeWithoutResponseBody() {
        String message = MusicSignerPlugin.sanitizeHttpError(
                400,
                "{\"code\":1001,\"msg\":\"client error: Kugou\",\"secret\":\"do-not-leak\"}"
        );

        assertEquals("Request failed with code: 400\nError code: 1001", message);
        assertFalse(message.contains("Kugou"));
        assertFalse(message.contains("do-not-leak"));
    }

    @Test
    public void preservesInvalidSignatureClassificationWithoutResponseBody() {
        assertEquals(
                "Request failed with code: 401\nInvalid signature",
                MusicSignerPlugin.sanitizeHttpError(401, "{\"detail\":\"Invalid signature\"}")
        );
    }

    @Test
    public void dropsUnknownResponseBodyDetails() {
        assertEquals(
                "Request failed with code: 502",
                MusicSignerPlugin.sanitizeHttpError(502, "backend stack trace")
        );
    }

    @Test
    public void ignoresNonNumericBusinessCodeFields() {
        assertEquals(
                "Request failed with code: 400",
                MusicSignerPlugin.sanitizeHttpError(400, "{\"code\":\"secret-value\"}")
        );
    }

    @Test
    public void signsSourceDiscoveryWithAnEmptyCanonicalQuery() {
        assertEquals(
                "GET&/api/v1/music/sources&&1700000000&nonce-1",
                MusicSignerPlugin.sourceDiscoverySignatureInput(1700000000L, "nonce-1")
        );
    }

    @Test
    public void classifiesTransportTimeoutsSeparatelyFromOtherIoFailures() {
        org.junit.Assert.assertTrue(
                MusicSignerPlugin.isTimeoutFailure(new SocketTimeoutException("timeout"))
        );
        org.junit.Assert.assertTrue(MusicSignerPlugin.isTimeoutFailure(new IOException("timeout")));
        org.junit.Assert.assertFalse(
                MusicSignerPlugin.isTimeoutFailure(new IOException("connection reset"))
        );
    }
}
