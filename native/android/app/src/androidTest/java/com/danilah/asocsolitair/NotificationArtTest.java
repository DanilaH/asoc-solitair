package com.danilah.asocsolitair;

import android.content.Context;
import android.graphics.Bitmap;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public final class NotificationArtTest {
    @Test public void productionDecoderLoadsEveryAssetFromTheInstalledCandidate() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        JSONObject catalog;
        try (InputStream stream = app.getAssets().open("public/notifications/ru-v1.json")) {
            catalog = new JSONObject(new String(stream.readAllBytes(), StandardCharsets.UTF_8));
        }
        Method decode = SolitaireNotifications.class.getDeclaredMethod("art", Context.class, JSONObject.class, int.class);
        decode.setAccessible(true);
        Method expanded = SolitaireNotifications.class.getDeclaredMethod("expandedArt", Context.class, JSONObject.class);
        expanded.setAccessible(true);
        JSONObject creatives = catalog.getJSONObject("creatives");
        assertEquals(71, creatives.length());
        int parsed = 0;
        for (var ids = creatives.keys(); ids.hasNext();) {
            String id = ids.next();
            JSONObject creative = creatives.getJSONObject(id);
            if (creative.optBoolean("focusObject")) {
                Bitmap picture = (Bitmap) expanded.invoke(null, app, creative);
                assertNotNull(id, picture);
                try {
                    assertEquals(id, 640, picture.getWidth());
                    assertEquals(id, 320, picture.getHeight());
                } finally { picture.recycle(); }
            }
            for (String slot : new String[] {"largeIcon", "bigPicture"}) {
                JSONObject source = creative.optJSONObject(slot);
                if (source == null) continue;
                int width = slot.equals("largeIcon") ? 144 : 640;
                Bitmap bitmap = (Bitmap) decode.invoke(null, app, source, width);
                String path = source.getString("path");
                assertNotNull(id + " " + path, bitmap);
                try {
                    assertTrue(path, bitmap.getWidth() > 0 && bitmap.getHeight() > 0);
                    assertTrue(path, Math.max(bitmap.getWidth(), bitmap.getHeight()) <= 2 * width);
                    assertTrue(path, bitmap.getAllocationByteCount() <= 4 * (2 * width) * (2 * width));
                    if (path.startsWith("art/notifications276/")) {
                        assertTrue(path, bitmap.hasAlpha());
                        assertEquals(path, 0, bitmap.getPixel(0, 0) >>> 24);
                    }
                } finally { bitmap.recycle(); }
                parsed++;
            }
        }
        assertEquals(120, parsed);
    }
}
