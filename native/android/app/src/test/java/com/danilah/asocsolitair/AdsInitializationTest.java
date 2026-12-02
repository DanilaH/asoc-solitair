package com.danilah.asocsolitair;

import org.junit.Test;
import static org.junit.Assert.*;

public class AdsInitializationTest {
    @Test public void missingCallbackReleasesAttemptAndRetriesAfterBackoff() {
        AdsInitialization initialization = new AdsInitialization();
        long first = initialization.begin(0);
        assertEquals(0, initialization.begin(14_999));
        assertTrue(initialization.timeout(first, 15_000));
        assertFalse(initialization.timeout(first, 15_001));
        assertEquals(1, initialization.delay(44_999));
        assertEquals(0, initialization.begin(44_999));
        long retry = initialization.begin(45_000);
        assertNotEquals(first, retry);
        assertFalse(initialization.takeCallback(first));
        assertTrue(initialization.takeCallback(retry));
        assertFalse(initialization.takeCallback(retry));
        assertFalse(initialization.timeout(retry, 60_000));
    }

    @Test public void lateCallbackDuringBackoffCanCompleteOnce() {
        AdsInitialization initialization = new AdsInitialization();
        long first = initialization.begin(0);
        assertTrue(initialization.timeout(first, 15_000));
        assertTrue(initialization.takeCallback(first));
        assertFalse(initialization.takeCallback(first));
    }

    @Test public void exceptionInvalidatesOldCallbacks() {
        AdsInitialization initialization = new AdsInitialization();
        long first = initialization.begin(0);
        initialization.retryAfterFailure(1);
        assertFalse(initialization.takeCallback(first));
        assertFalse(initialization.timeout(first, 15_000));
        assertEquals(0, initialization.begin(30_000));
        assertTrue(initialization.takeCallback(initialization.begin(30_001)));
    }
}
