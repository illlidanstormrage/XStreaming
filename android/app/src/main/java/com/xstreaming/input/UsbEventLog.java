package com.xstreaming.input;

import android.content.Context;
import android.os.SystemClock;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

final class UsbEventLog {
    private static final String TAG = "UsbEventLog";
    private static final String FILE_NAME = "usb_events.log";
    private static final long MAX_BYTES = 64 * 1024;

    private static Context appContext;

    private UsbEventLog() {
    }

    static void init(Context context) {
        if (context != null) {
            appContext = context.getApplicationContext();
        }
    }

    static void append(String message) {
        append(appContext, message);
    }

    static synchronized void append(Context context, String message) {
        Log.d(TAG, message);
        if (context == null) {
            return;
        }

        File file = new File(context.getFilesDir(), FILE_NAME);
        if (file.length() > MAX_BYTES) {
            file.delete();
        }

        String line = new SimpleDateFormat("MM-dd HH:mm:ss.SSS", Locale.US).format(new Date())
                + " up=" + (SystemClock.elapsedRealtime() / 1000) + "s " + message + "\n";

        try {
            FileOutputStream out = new FileOutputStream(file, true);
            try {
                out.write(line.getBytes("UTF-8"));
                out.flush();
                out.getFD().sync();
            } finally {
                out.close();
            }
        } catch (Exception e) {
            Log.d(TAG, "append failed: " + e);
        }
    }
}
