package app.nodra.workspace;

import android.content.Intent;
import android.os.Bundle;
import android.view.ActionMode;
import android.view.Menu;
import android.view.MenuItem;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NodraUpdatePlugin.class);
        registerPlugin(NodraSharePlugin.class);
        super.onCreate(savedInstanceState);
        // Kaltstart durch „Teilen“: nur beim ersten Start lesen, nicht nach einem Neuaufbau der Activity
        if (savedInstanceState == null) shared(getIntent());
        hideSystemSelectionMenu();
    }

    /** Das schwebende Auswahlmenü des Systems (Samsung: Ausschneiden, Übersetzen …) bleibt aus: die App zeigt ihr eigenes. Die Griffe zum Ziehen bleiben. */
    private void hideSystemSelectionMenu() {
        if (getBridge() == null) return;
        WebView web = getBridge().getWebView();
        if (web == null) return;
        ActionMode.Callback off = new ActionMode.Callback() {
            @Override
            public boolean onCreateActionMode(ActionMode mode, Menu menu) {
                return false;
            }

            @Override
            public boolean onPrepareActionMode(ActionMode mode, Menu menu) {
                return false;
            }

            @Override
            public boolean onActionItemClicked(ActionMode mode, MenuItem item) {
                return false;
            }

            @Override
            public void onDestroyActionMode(ActionMode mode) {}
        };
        web.setCustomSelectionActionModeCallback(off);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        shared(intent);
    }

    /** Teilen-Intent annehmen und der Seite melden, sobald die Dateien im Cache liegen */
    private void shared(Intent intent) {
        NodraSharePlugin.handle(
            getApplicationContext(),
            intent,
            () -> {
                if (getBridge() != null) getBridge().triggerWindowJSEvent("nodraShare");
            }
        );
    }
}
