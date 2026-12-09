package com.danilah.asocsolitair;

import static org.junit.Assert.assertEquals;

import org.junit.Test;
import ru.rustore.sdk.core.exception.RuStoreApplicationBannedException;
import ru.rustore.sdk.core.exception.RuStoreNotInstalledException;
import ru.rustore.sdk.core.exception.RuStoreOutdatedException;
import ru.rustore.sdk.core.exception.RuStoreUserBannedException;
import ru.rustore.sdk.core.exception.RuStoreUserUnauthorizedException;
import ru.rustore.sdk.review.errors.RuStoreInvalidReviewInfo;
import ru.rustore.sdk.review.errors.RuStoreRequestLimitReached;
import ru.rustore.sdk.review.errors.RuStoreReviewExists;

public class ReviewErrorsTest {
    @Test public void classifyRealSdkTypes() {
        assertEquals("app_banned", SolitaireEngagementPlugin.reviewError(new RuStoreApplicationBannedException()));
        assertEquals("not_installed", SolitaireEngagementPlugin.reviewError(new RuStoreNotInstalledException()));
        assertEquals("outdated", SolitaireEngagementPlugin.reviewError(new RuStoreOutdatedException()));
        assertEquals("user_banned", SolitaireEngagementPlugin.reviewError(new RuStoreUserBannedException()));
        assertEquals("unauthorized", SolitaireEngagementPlugin.reviewError(new RuStoreUserUnauthorizedException()));
        assertEquals("invalid_info", SolitaireEngagementPlugin.reviewError(new RuStoreInvalidReviewInfo()));
        assertEquals("rate_limited", SolitaireEngagementPlugin.reviewError(new RuStoreRequestLimitReached()));
        assertEquals("review_exists", SolitaireEngagementPlugin.reviewError(new RuStoreReviewExists()));
        assertEquals("sdk_error", SolitaireEngagementPlugin.reviewError(new RuntimeException("RuStoreReviewExists")));
    }
}
