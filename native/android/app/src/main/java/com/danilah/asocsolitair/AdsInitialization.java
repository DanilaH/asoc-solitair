package com.danilah.asocsolitair;

/** Tracks one SDK initialization attempt on the Android main thread. */
final class AdsInitialization {
    private static final long RETRY_MS = 30_000;
    private long nextToken, callbackToken, retryAt;
    private boolean waiting;

    long begin(long now) {
        if (waiting || delay(now) > 0) return 0;
        waiting = true;
        return callbackToken = ++nextToken;
    }

    long delay(long now) { return Math.max(0, retryAt - now); }

    boolean timeout(long token, long now) {
        if (!waiting || callbackToken != token) return false;
        // The callback can still complete during backoff, until a new attempt starts.
        waiting = false;
        retryAt = now + RETRY_MS;
        return true;
    }

    boolean takeCallback(long token) {
        if (token == 0 || callbackToken != token) return false;
        waiting = false;
        callbackToken = 0;
        return true;
    }

    void retryAfterFailure(long now) {
        waiting = false;
        callbackToken = 0;
        retryAt = now + RETRY_MS;
    }
}
