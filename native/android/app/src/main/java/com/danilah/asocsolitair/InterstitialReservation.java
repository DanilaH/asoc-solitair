package com.danilah.asocsolitair;

import java.util.UUID;

/** Main-thread, one-use ownership of a particular loaded SDK object. No durable rights. */
final class InterstitialReservation<T> {
    static final long TTL_MS = 5000;
    final T ad;
    final String token = UUID.randomUUID().toString();
    final int generation;
    final String placement, attempt, dealId, mode;
    final long expiresAt;
    private boolean used;

    InterstitialReservation(T ad, int generation, String placement, String attempt, String dealId, String mode, long now) {
        this.ad = ad; this.generation = generation; this.placement = placement;
        this.attempt = attempt; this.dealId = dealId; this.mode = mode; expiresAt = now + TTL_MS;
    }
    boolean matches(String token, int generation, String placement, String attempt, String dealId, String mode, long now) {
        return !used && now < expiresAt && this.token.equals(token) && this.generation == generation &&
            this.placement.equals(placement) && this.attempt.equals(attempt) && this.dealId.equals(dealId) && this.mode.equals(mode);
    }
    T consume(String token, int generation, String placement, String attempt, String dealId, String mode, long now) {
        if (!matches(token, generation, placement, attempt, dealId, mode, now)) return null;
        used = true;
        return ad;
    }
    void cancel() { used = true; }
}
