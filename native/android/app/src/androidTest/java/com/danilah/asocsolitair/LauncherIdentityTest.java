package com.danilah.asocsolitair;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.AdaptiveIconDrawable;
import android.graphics.drawable.Drawable;
import android.os.Build;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import java.io.FileOutputStream;
import java.util.List;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public final class LauncherIdentityTest {
    private Bitmap capture(Context app, Drawable icon, String name) throws Exception {
        assertNotNull(name, icon);
        Bitmap bitmap = Bitmap.createBitmap(432, 432, Bitmap.Config.ARGB_8888);
        icon.setBounds(0, 0, 432, 432);
        icon.draw(new Canvas(bitmap));
        try (FileOutputStream output = new FileOutputStream(new File(app.getFilesDir(), name + ".png"))) {
            assertTrue(bitmap.compress(Bitmap.CompressFormat.PNG, 100, output));
        }
        return bitmap;
    }

    @Test public void installedLauncherResolvesNewDrawableAndSafeMask() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        PackageManager pm = app.getPackageManager();
        assertEquals("com.danilah.asocsolitair.debug.rc", app.getPackageName());
        assertEquals("Пасьянс: слова по смыслу", app.getString(R.string.app_name));
        assertEquals("Пасьянс: слова по смыслу", app.getString(R.string.title_activity_main));
        assertEquals("0.22.24", pm.getPackageInfo(app.getPackageName(), 0).versionName);
        assertEquals(104L, pm.getPackageInfo(app.getPackageName(), 0).getLongVersionCode());
        List<ResolveInfo> launchers = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER).setPackage(app.getPackageName()), 0);
        assertEquals(1, launchers.size());
        assertTrue(launchers.get(0).activityInfo.name.endsWith(".MainActivity"));
        assertEquals("Ассоциации · L1 RC", launchers.get(0).loadLabel(pm).toString());
        Bitmap actual = capture(app, launchers.get(0).loadIcon(pm), "qa-launcher-resolved");
        assertTrue((actual.getPixel(216,216) >>> 24) > 0);
        actual.recycle();
        assertTrue("API26+ native adaptive path", Build.VERSION.SDK_INT >= 26);
        for (int resource : new int[]{R.mipmap.ic_launcher, R.mipmap.ic_launcher_round}) {
            Drawable icon = app.getDrawable(resource);
            assertTrue(icon instanceof AdaptiveIconDrawable);
            Bitmap b = capture(app, icon, resource == R.mipmap.ic_launcher ? "qa-launcher-adaptive" : "qa-launcher-round");
            assertTrue((b.getPixel(216,216) >>> 24) > 0);
            b.recycle();
        }
        Bitmap foreground = capture(app, app.getDrawable(R.drawable.asoc_icon), "qa-launcher-foreground");
        double radius = 0; int painted = 0;
        for (int y=0;y<432;y++) for (int x=0;x<432;x++) if ((foreground.getPixel(x,y) >>> 24) != 0) {
            radius = Math.max(radius, Math.hypot(x+0.5-216,y+0.5-216)); painted++;
        }
        assertTrue("Nontrivial foreground art", painted > 15000 && radius > 120);
        assertTrue("All nontransparent pixels stay in 66dp safe circle: " + radius, radius <= 132.5);
        foreground.recycle();
        Bitmap square = capture(app, app.getDrawable(R.drawable.asoc_icon_legacy), "qa-launcher-legacy-square");
        assertEquals(255, square.getPixel(0,0) >>> 24); square.recycle();
        Bitmap round = capture(app, app.getDrawable(R.drawable.asoc_icon_round), "qa-launcher-legacy-circle");
        assertEquals(0, round.getPixel(0,0) >>> 24); round.recycle();
        Bitmap splash = capture(app, app.getDrawable(R.drawable.splash), "qa-launcher-splash-drawable");
        assertEquals(255, splash.getPixel(0,0) >>> 24); splash.recycle();
    }
}
