package app.nodra.workspace;

import android.content.Context;
import android.graphics.Rect;
import android.util.AttributeSet;
import android.view.ActionMode;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import com.getcapacitor.CapacitorWebView;

/**
 * WebView ohne das schwebende Auswahlmenü des Systems (Samsung: Ausschneiden, Übersetzen …).
 * Die Auswahl und ihre Griffe bleiben, nur die Menüeinträge werden geleert; die App zeigt ihr eigenes Menü.
 */
public class QuietWebView extends CapacitorWebView {

    public QuietWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    @Override
    public ActionMode startActionMode(ActionMode.Callback callback, int type) {
        if (type == ActionMode.TYPE_FLOATING && callback != null) {
            return super.startActionMode(new Quiet(callback), type);
        }
        return super.startActionMode(callback, type);
    }

    /** Meldet der Seite, dass das System seine Auswahlleiste neu aufbaut: nach Halten zum Markieren und nach dem Loslassen eines Griffs. */
    private void signalSelection() {
        post(() -> evaluateJavascript("window.dispatchEvent(new Event('nodraSelect'))", null));
    }

    private class Quiet extends ActionMode.Callback2 {

        private final ActionMode.Callback inner;

        Quiet(ActionMode.Callback inner) {
            this.inner = inner;
        }

        @Override
        public boolean onCreateActionMode(ActionMode mode, Menu menu) {
            boolean ok = inner.onCreateActionMode(mode, menu);
            menu.clear();
            signalSelection();
            return ok;
        }

        @Override
        public boolean onPrepareActionMode(ActionMode mode, Menu menu) {
            boolean ok = inner.onPrepareActionMode(mode, menu);
            menu.clear();
            signalSelection();
            return ok;
        }

        @Override
        public boolean onActionItemClicked(ActionMode mode, MenuItem item) {
            return inner.onActionItemClicked(mode, item);
        }

        @Override
        public void onDestroyActionMode(ActionMode mode) {
            inner.onDestroyActionMode(mode);
        }

        @Override
        public void onGetContentRect(ActionMode mode, View view, Rect outRect) {
            if (inner instanceof ActionMode.Callback2) {
                ((ActionMode.Callback2) inner).onGetContentRect(mode, view, outRect);
            } else {
                super.onGetContentRect(mode, view, outRect);
            }
        }
    }
}
