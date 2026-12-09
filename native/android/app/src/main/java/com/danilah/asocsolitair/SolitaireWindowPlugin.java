package com.danilah.asocsolitair;

import android.view.View;
import android.graphics.Color;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Window geometry and app-owned edges. SDK presentation has its own owner. */
@CapacitorPlugin(name = "SolitaireWindow")
public class SolitaireWindowPlugin extends Plugin {
    private View content;
    private View webView;
    private String previous = "";
    private final View.OnLayoutChangeListener geometry = (v,l,t,r,b,ol,ot,or,ob) -> publish();
    @Override public void load() {
        getActivity().runOnUiThread(() -> {
            content = getActivity().findViewById(android.R.id.content);
            webView = getBridge().getWebView();
            ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> { view.post(this::publish); return insets; });
            content.addOnLayoutChangeListener(geometry);
            webView.addOnLayoutChangeListener(geometry);
            ViewCompat.requestApplyInsets(content);
        });
    }
    private JSObject snapshot() {
        View web = getBridge().getWebView();
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(web);
        Insets safe = insets == null ? Insets.NONE : Insets.max(
            insets.getInsetsIgnoringVisibility(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()),
            insets.getInsets(WindowInsetsCompat.Type.mandatorySystemGestures()));
        int[] location = new int[2]; web.getLocationInWindow(location);
        JSObject result = new JSObject();
        result.put("left", safe.left); result.put("top", safe.top); result.put("right", safe.right); result.put("bottom", safe.bottom);
        result.put("webX", location[0]); result.put("webY", location[1]); result.put("webWidth", web.getWidth()); result.put("webHeight", web.getHeight());
        result.put("windowWidth", getActivity().getWindow().getDecorView().getWidth());
        result.put("windowHeight", getActivity().getWindow().getDecorView().getHeight());
        // A combined isVisible mask means ALL requested types are visible.
        // Immersive must instead detect ANY bar, including a transient single
        // status/navigation bar. Keep each actual observation in QA captures.
        boolean statusVisible = insets != null && insets.isVisible(WindowInsetsCompat.Type.statusBars());
        boolean navigationVisible = insets != null && insets.isVisible(WindowInsetsCompat.Type.navigationBars());
        boolean captionVisible = insets != null && insets.isVisible(WindowInsetsCompat.Type.captionBar());
        result.put("statusBarVisible", statusVisible);
        result.put("navigationBarVisible", navigationVisible);
        result.put("captionBarVisible", captionVisible);
        result.put("barsVisible", statusVisible || navigationVisible || captionVisible);
        result.put("imeVisible", insets != null && insets.isVisible(WindowInsetsCompat.Type.ime()));
        return result;
    }
    private void publish() {
        JSObject value = snapshot(); String key = value.toString();
        if (!key.equals(previous)) { previous = key; notifyListeners("insetsChanged", value); }
    }
    @PluginMethod public void insets(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            JSObject value = snapshot();
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getActivity().getWindow(), getActivity().getWindow().getDecorView());
            value.put("fontScale", getActivity().getResources().getConfiguration().fontScale);
            value.put("textZoom", getBridge().getWebView().getSettings().getTextZoom());
            value.put("darkStatusIcons", controller.isAppearanceLightStatusBars());
            value.put("darkNavigationIcons", controller.isAppearanceLightNavigationBars());
            call.resolve(value);
        });
    }
    @PluginMethod public void paintEdges(PluginCall call) {
        try {
            int top = opaqueColor(call.getString("top"));
            int bottom = opaqueColor(call.getString("bottom"));
            int side = opaqueColor(call.getString("side"));
            getActivity().runOnUiThread(() -> {
                ((MainActivity) getActivity()).paintEdges(top, bottom, side);
                call.resolve();
            });
        } catch (IllegalArgumentException error) {
            call.reject("Expected opaque edge colors");
        }
    }
    private static int opaqueColor(String value) {
        if (value == null || value.length() != 7 || value.charAt(0) != '#') throw new IllegalArgumentException();
        return Color.parseColor(value);
    }
    @Override protected void handleOnDestroy() {
        if (content != null) { content.removeOnLayoutChangeListener(geometry); ViewCompat.setOnApplyWindowInsetsListener(content, null); }
        if (webView != null) webView.removeOnLayoutChangeListener(geometry);
    }
}
