package com.health365.app;

import com.getcapacitor.BridgeActivity;
import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;

public class MainActivity extends BridgeActivity implements ModifiedMainActivityForSocialLoginPlugin {
    private boolean backPending = false;

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {
        // Marker exigido pelo plugin para habilitar scopes customizados no Google Sign-In.
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(com.health365.app.watch.WatchBridgePlugin.class);
        registerPlugin(com.health365.app.activity.ActivityTrackingPlugin.class);
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (backPending || getBridge() == null) return;
                WebView view = getBridge().getWebView();
                if (view == null) return;
                backPending = true;
                boolean canGoBack = view.canGoBack();
                view.evaluateJavascript("(function(){if(window.Health365Navigation){window.Health365Navigation.back("
                    + canGoBack + ");return true;}return false;})()", result -> {
                    backPending = false;
                    // Fallback durante o carregamento. Na raiz, permanece aberto.
                    if (!"true".equals(result) && canGoBack) view.goBack();
                });
            }
        });
    }
}
