package com.danilah.qa.sdkprobe;
import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.yandex.mobile.ads.common.*;
import com.yandex.mobile.ads.interstitial.*;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

/** Disposable official-sample style test: one load and one actual user show only. */
public final class MainActivity extends Activity {
    private final static String TAG = "QAAdsProbe";
    private InterstitialAdLoader loader;
    private InterstitialAd ad;
    private Button show;
    private TextView status;
    private boolean attempted, destroyed;
    private void mark(String s) { Log.i(TAG, s); status.setText(s); }
    @Override public void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout layout=new LinearLayout(this); layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(40,80,40,40);
        status=new TextView(this); show=new Button(this); show.setText("Show demo interstitial"); show.setEnabled(false);
        layout.addView(status); layout.addView(show); setContentView(layout);
        show.setOnClickListener(v->display());
        YandexAds.setLocationTracking(false);
        YandexAds.initialize(getApplicationContext(),()->runOnUiThread(()->{
            if(destroyed)return;loader=new InterstitialAdLoader(this);mark("init");
            Log.i(TAG, "sdk_version "+YandexAds.getLibraryVersion());
            loader.loadAd(new AdRequest.Builder("demo-interstitial-yandex").build(),new InterstitialAdLoadListener(){
              @Override public void onAdLoaded(@NonNull InterstitialAd value){ if(destroyed)return;ad=value;mark("loaded");show.setEnabled(true); }
              @Override public void onAdFailedToLoad(@NonNull AdRequestError error){mark("load_error");Log.i(TAG,"load_error_code "+error.getCode());}
            });
        }));
    }
    private void display(){
      if(attempted||ad==null||!hasWindowFocus())return;attempted=true;show.setEnabled(false);
      ad.setAdEventListener(new InterstitialAdEventListener(){
        @Override public void onAdShown(){mark("show");}
        @Override public void onAdFailedToShow(@NonNull AdError error){mark("show_error");clear();}
        @Override public void onAdDismissed(){mark("dismiss");clear();}
        @Override public void onAdClicked(){mark("clicked");}
        @Override public void onAdImpression(@Nullable ImpressionData data){mark("impression");}
      });
      Log.i(TAG,"show_call"); // QA evidence: exactly one app-side call, independent of SDK callbacks.
      ad.show(this);
    }
    private void clear(){if(ad!=null){ad.setAdEventListener(null);ad=null;}}
    @Override protected void onDestroy(){destroyed=true;clear();loader=null;super.onDestroy();}
    @Override protected void onPause(){super.onPause();Log.i(TAG,"pause");}
    @Override protected void onResume(){super.onResume();Log.i(TAG,"resume");}
    @Override public void onWindowFocusChanged(boolean focused){super.onWindowFocusChanged(focused);Log.i(TAG,"focus "+focused);}
}
