package com.danilah.asocsolitair;

import org.junit.Test;
import static org.junit.Assert.*;

public class InterstitialReservationTest {
    private InterstitialReservation<Object> lease() {
        return new InterstitialReservation<>(new Object(), 7, "ads-break", "attempt1", "deal1", "campaign", 100);
    }
    @Test public void ownsOneSpecificCreativeAndCannotBeReused() {
        InterstitialReservation<Object> r = lease();
        assertSame(r.ad, r.consume(r.token, 7, "ads-break", "attempt1", "deal1", "campaign", 1300));
        assertNull(r.consume(r.token, 7, "ads-break", "attempt1", "deal1", "campaign", 1301));
    }
    @Test public void rejectsEveryStaleOrCrossAttemptIdentityWithoutConsumingTheRightfulLease() {
        InterstitialReservation<Object> r = lease();
        assertNull(r.consume("old", 7, "ads-break", "attempt1", "deal1", "campaign", 1000));
        assertNull(r.consume(r.token, 8, "ads-break", "attempt1", "deal1", "campaign", 1000));
        assertNull(r.consume(r.token, 7, "level-end", "attempt1", "deal1", "campaign", 1000));
        assertNull(r.consume(r.token, 7, "ads-break", "attempt2", "deal1", "campaign", 1000));
        assertNull(r.consume(r.token, 7, "ads-break", "attempt1", "deal2", "campaign", 1000));
        assertNull(r.consume(r.token, 7, "ads-break", "attempt1", "deal1", "daily", 1000));
        assertSame(r.ad, r.consume(r.token, 7, "ads-break", "attempt1", "deal1", "campaign", 1000));
    }
    @Test public void expiresAtTheNativeDeadlineAndCancelCannotReturnTheCreative() {
        InterstitialReservation<Object> r = lease();
        assertNull(r.consume(r.token, 7, "ads-break", "attempt1", "deal1", "campaign", 5100));
        r = lease(); r.cancel();
        assertNull(r.consume(r.token, 7, "ads-break", "attempt1", "deal1", "campaign", 101));
        assertNotEquals(lease().token, lease().token);
    }
}
