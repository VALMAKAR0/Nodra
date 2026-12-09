package app.nodra.workspace;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NodraUpdatePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
