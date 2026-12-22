package app.nodra.workspace;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;

// „Teilen an Nodra“: nimmt Text, Links, Bilder und Dokumente aus anderen Apps an.
// Dateien werden in den Cache kopiert; die Seite holt das Ergebnis mit consume() ab.
@CapacitorPlugin(name = "NodraShare")
public class NodraSharePlugin extends Plugin {

    private static JSObject pending = null;

    @PluginMethod
    public void consume(PluginCall call) {
        JSObject out = new JSObject();
        synchronized (NodraSharePlugin.class) {
            if (pending != null) {
                out.put("has", true);
                out.put("data", pending);
                pending = null;
            } else {
                out.put("has", false);
            }
        }
        call.resolve(out);
    }

    /** Liest einen Teilen-Intent (im Hintergrund) und merkt das Ergebnis; true, wenn es einer war */
    static boolean handle(final Context ctx, final Intent intent, final Runnable done) {
        if (intent == null) return false;
        final String action = intent.getAction();
        final boolean one = Intent.ACTION_SEND.equals(action);
        final boolean many = Intent.ACTION_SEND_MULTIPLE.equals(action);
        if (!one && !many) return false;
        final String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        final String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        final ArrayList<Uri> uris = new ArrayList<>();
        if (one) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        } else {
            ArrayList<Uri> l = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) uris.addAll(l);
        }
        new Thread(
            () -> {
                JSObject data = new JSObject();
                if (text != null) data.put("text", text);
                if (subject != null) data.put("subject", subject);
                JSArray files = new JSArray();
                File dir = new File(ctx.getCacheDir(), "share");
                if (!dir.exists()) dir.mkdirs();
                ContentResolver cr = ctx.getContentResolver();
                int i = 0;
                for (Uri uri : uris) {
                    try {
                        String name = displayName(cr, uri);
                        String mime = cr.getType(uri);
                        File f = new File(dir, System.currentTimeMillis() + "-" + (i++) + ".bin");
                        try (InputStream in = cr.openInputStream(uri); OutputStream out = new FileOutputStream(f)) {
                            if (in == null) continue;
                            byte[] buf = new byte[65536];
                            int n;
                            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                        }
                        JSObject o = new JSObject();
                        o.put("path", f.getAbsolutePath());
                        o.put("name", name != null ? name : "Datei");
                        o.put("mime", mime != null ? mime : "application/octet-stream");
                        files.put(o);
                    } catch (Exception ignored) {
                        // eine Datei, die sich nicht lesen lässt, wird übersprungen
                    }
                }
                data.put("files", files);
                synchronized (NodraSharePlugin.class) {
                    pending = data;
                }
                if (done != null) done.run();
            }
        ).start();
        return true;
    }

    private static String displayName(ContentResolver cr, Uri uri) {
        try (Cursor c = cr.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) {
            // kein Name: der Aufrufer nimmt einen Standardnamen
        }
        return null;
    }
}
