package app.nodra.workspace;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NodraUpdatePlugin.class);
        registerPlugin(NodraSharePlugin.class);
        super.onCreate(savedInstanceState);
        // Kaltstart durch „Teilen“: nur beim ersten Start lesen, nicht nach einem Neuaufbau der Activity
        if (savedInstanceState == null) shared(getIntent());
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
