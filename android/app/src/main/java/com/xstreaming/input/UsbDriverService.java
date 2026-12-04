package com.xstreaming.input;

import android.annotation.SuppressLint;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbManager;
import android.os.Binder;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.SystemClock;
import android.util.Log;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.widget.Toast;

import com.xstreaming.UsbRumbleManager;

import java.io.File;
import java.util.ArrayList;
import java.util.Locale;

public class UsbDriverService extends Service implements UsbDriverListener {
    private static final String ACTION_USB_PERMISSION =
            "com.xstreaming.USB_PERMISSION";
    private static final long DETACH_SETTLE_MS = 4000;

    private UsbManager usbManager;
    private boolean started;
    private long lastDetachUptime;

    private final UsbEventReceiver receiver = new UsbEventReceiver();
    private final UsbDriverBinder binder = new UsbDriverBinder();

    private final ArrayList<AbstractController> controllers = new ArrayList<>();

    private UsbDriverListener listener;
    private UsbDriverStateListener stateListener;
    private int nextDeviceId;

    @Override
    public void reportControllerState(int controllerId, int buttonFlags, float leftStickX, float leftStickY,
                                      float rightStickX, float rightStickY, float leftTrigger, float rightTrigger) {
        // Call through to the client's listener
        if (listener != null) {
            listener.reportControllerState(controllerId, buttonFlags, leftStickX, leftStickY, rightStickX, rightStickY, leftTrigger, rightTrigger);
        }
    }

    @Override
    public void deviceRemoved(AbstractController controller) {
        Log.d("UsbDriverService", "deviceRemoved");
        UsbEventLog.append(this, "deviceRemoved id=" + controller.getControllerId());
        // Remove the the controller from our list (if not removed already)
        controllers.remove(controller);

        UsbRumbleManager.setHasValidUsbDevice(!controllers.isEmpty());

        // Call through to the client's listener
        if (listener != null) {
            listener.deviceRemoved(controller);
        }
    }

    @Override
    public void deviceAdded(AbstractController controller) {
        Log.d("UsbDriverService", "deviceAdded");
        UsbEventLog.append(this, "deviceAdded id=" + controller.getControllerId());
        UsbRumbleManager.setHasValidUsbDevice(true);

        // Call through to the client's listener
        if (listener != null) {
            listener.deviceAdded(controller);
        }
    }

    public class UsbEventReceiver extends BroadcastReceiver {
        @Override
        public void onReceive(Context context, Intent intent) {
            String action = intent.getAction();

            // Initial attachment broadcast
            if (action.equals(UsbManager.ACTION_USB_DEVICE_ATTACHED)) {
                final UsbDevice device = intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);

                // shouldClaimDevice() looks at the kernel's enumerated input
                // devices to make its decision about whether to prompt to take
                // control of the device. The kernel bringing up the input stack
                // may race with this callback and cause us to prompt when the
                // kernel is capable of running the device. Let's post a delayed
                // message to process this state change to allow the kernel
                // some time to bring up the stack.
                long elapsed = SystemClock.uptimeMillis() - lastDetachUptime;
                long delay = elapsed < DETACH_SETTLE_MS ? DETACH_SETTLE_MS - elapsed + 500 : 1000;
                UsbEventLog.append(UsbDriverService.this,
                        "ACTION_USB_DEVICE_ATTACHED delay=" + delay + " " + describe(device));

                new Handler().postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        // Continue the state machine
                        handleUsbDeviceState(device);
                    }
                }, delay);
            }
            // Device unplugged or re-enumerated (e.g. the controller switching
            // input mode). Release our claim right away instead of waiting for
            // the blocking read to time out.
            else if (action.equals(UsbManager.ACTION_USB_DEVICE_DETACHED)) {
                UsbDevice device = intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                lastDetachUptime = SystemClock.uptimeMillis();
                UsbEventLog.append(UsbDriverService.this, "ACTION_USB_DEVICE_DETACHED " + describe(device));
                stopControllerForDevice(device);
            }
            // Subsequent permission dialog completion intent
            else if (action.equals(ACTION_USB_PERMISSION)) {
                UsbDevice device = intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);

                // Permission dialog is now closed
                if (stateListener != null) {
                    stateListener.onUsbPermissionPromptCompleted();
                }

                // If we got this far, we've already found we're able to handle this device
                if (intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)) {
                    handleUsbDeviceState(device);
                }
            }
        }
    }

    public class UsbDriverBinder extends Binder {
        public void setListener(UsbDriverListener listener) {
            UsbDriverService.this.listener = listener;

            // Report all controllerMap that already exist
            if (listener != null) {
                for (AbstractController controller : controllers) {
                    listener.deviceAdded(controller);
                }
            }
        }

        public void setStateListener(UsbDriverStateListener stateListener) {
            UsbDriverService.this.stateListener = stateListener;
        }

        public void start() {
            UsbDriverService.this.start();
        }

        public void stop() {
            UsbDriverService.this.stop();
        }

        public void applyBindSetting() {
            boolean bind = UsbRumbleManager.getBindUsbDevice();
            UsbEventLog.append(UsbDriverService.this, "applyBindSetting bind=" + bind);
            if (bind) {
                UsbDriverService.this.rescan();
            } else {
                UsbDriverService.this.releaseAll();
                // Devices the kernel cannot drive still need us, even with the
                // override switched off. Give the released handles a moment to
                // close, then take back only what nothing else is handling.
                new Handler().postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        rescan();
                    }
                }, 1000);
                new Handler().postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        rescan();
                    }
                }, 3000);
            }
        }
    }

    private static String describe(UsbDevice device) {
        if (device == null) {
            return "null";
        }

        return String.format(Locale.US, "%04x:%04x %s", device.getVendorId(), device.getProductId(),
                device.getDeviceName());
    }

    private void stopControllerForDevice(UsbDevice device) {
        if (device == null) {
            return;
        }

        for (AbstractController controller : new ArrayList<>(controllers)) {
            if (!(controller instanceof AbstractXboxController)) {
                continue;
            }

            if (!device.getDeviceName().equals(((AbstractXboxController) controller).getDeviceName())) {
                continue;
            }

            UsbEventLog.append(this, "release claimed device " + describe(device));
            ((AbstractXboxController) controller).stop(true);
        }
    }

    private void handleUsbDeviceState(UsbDevice device) {
        // Are we able to operate it?

        // Open usb gamepad
        boolean bindAllUsb = UsbRumbleManager.getBindUsbDevice();

        Log.d("UsbDriverService", "shouldClaimDevice: " + shouldClaimDevice(device, bindAllUsb));
        if (shouldClaimDevice(device, bindAllUsb)) {
            if (isDeviceClaimed(device)) {
                UsbEventLog.append(this, "skip already claimed " + describe(device));
                return;
            }

            UsbEventLog.append(this, "claim begin " + describe(device));
            // Do we have permission yet?
            if (!usbManager.hasPermission(device)) {
                // Let's ask for permission
                try {
                    // Tell the state listener that we're about to display a permission dialog
                    if (stateListener != null) {
                        stateListener.onUsbPermissionPromptStarting();
                    }

                    int intentFlags = 0;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        // This PendingIntent must be mutable to allow the framework to populate EXTRA_DEVICE and EXTRA_PERMISSION_GRANTED.
                        intentFlags |= PendingIntent.FLAG_MUTABLE;
                    }

                    // This function is not documented as throwing any exceptions (denying access
                    // is indicated by calling the PendingIntent with a false result). However,
                    // Samsung Knox has some policies which block this request, but rather than
                    // just returning a false result or returning 0 enumerated devices,
                    // they throw an undocumented SecurityException from this call, crashing
                    // the whole app. :(

                    // Use an explicit intent to activate our unexported broadcast receiver, as required on Android 14+
                    Intent i = new Intent(ACTION_USB_PERMISSION);
                    i.setPackage(getPackageName());

                    usbManager.requestPermission(device, PendingIntent.getBroadcast(UsbDriverService.this, 0, i, intentFlags));
                } catch (SecurityException e) {
                    Log.d("UsbDriverService", "handleUsbDeviceState error：" + e);
                    if (stateListener != null) {
                        stateListener.onUsbPermissionPromptCompleted();
                    }
                }
                return;
            }

            // Open the device
            UsbDeviceConnection connection = usbManager.openDevice(device);
            if (connection == null) {
                UsbEventLog.append(UsbDriverService.this, "open failed " + describe(device));
                Log.d("UsbDriverService", "Unable to open USB device: "+device.getDeviceName());
                return;
            }


            AbstractController controller;

            if (XboxOneController.canClaimDevice(device)) {
                Log.d("UsbDriverService", "XboxOneController");
                UsbRumbleManager.setUsbController("XboxOneController");
                controller = new XboxOneController(device, connection, nextDeviceId++, this);
            }
            else if (Xbox360Controller.canClaimDevice(device)) {
                Log.d("UsbDriverService", "Xbox360Controller");
                UsbRumbleManager.setUsbController("Xbox360Controller");
                controller = new Xbox360Controller(device, connection, nextDeviceId++, this);
            }
            else if (Xbox360WirelessDongle.canClaimDevice(device)) {
                Log.d("UsbDriverService", "Xbox360WirelessDongle");
                UsbRumbleManager.setUsbController("Xbox360WirelessDongle");
                controller = new Xbox360WirelessDongle(device, connection, nextDeviceId++, this);
            }
            else {
                // Unreachable
                return;
            }

            // Start the controller
            UsbEventLog.append(UsbDriverService.this,
                    "start " + controller.getClass().getSimpleName() + " " + describe(device));
            if (!controller.start()) {
                UsbEventLog.append(UsbDriverService.this, "claim failed " + describe(device));
                connection.close();
                return;
            }

            // Add this controller to the list
            UsbEventLog.append(UsbDriverService.this,
                    "claim ok " + controller.getClass().getSimpleName() + " " + describe(device));
            UsbRumbleManager.setHasValidUsbDevice(true);
            controllers.add(controller);
        }
    }

    public static boolean isRecognizedInputDevice(UsbDevice device) {
        // Determine if this VID and PID combo matches an existing input device
        // and defer to the built-in controller support in that case.
        for (int id : InputDevice.getDeviceIds()) {
            InputDevice inputDev = InputDevice.getDevice(id);
            if (inputDev == null) {
                // Device was removed while looping
                continue;
            }

            if (inputDev.getVendorId() != device.getVendorId() ||
                    inputDev.getProductId() != device.getProductId()) {
                continue;
            }

            // A matching VID/PID is not enough: some controllers expose only their
            // keyboard or consumer-control interface to the kernel and never get a
            // gamepad node, which means the kernel cannot drive them.
            if ((inputDev.getSources() & (InputDevice.SOURCE_GAMEPAD | InputDevice.SOURCE_JOYSTICK)) == 0) {
                continue;
            }

            // The source flags alone can lie. Controllers faking XInput often only
            // hand the kernel a keyboard plus a consumer-control interface, and
            // Android still tags that node with JOYSTICK because of its keycodes.
            // Such a node carries no stick axes and no gamepad buttons at all, so
            // the kernel still cannot drive it. Only trust nodes with real input.
            if (!hasGamepadInput(inputDev)) {
                continue;
            }

            return true;
        }

        return false;
    }

    private static boolean hasGamepadInput(InputDevice inputDev) {
        boolean axisX = false;
        boolean axisY = false;
        boolean axisZ = false;
        boolean axisRz = false;

        for (InputDevice.MotionRange range : inputDev.getMotionRanges()) {
            switch (range.getAxis()) {
                case MotionEvent.AXIS_X:
                    axisX = true;
                    break;
                case MotionEvent.AXIS_Y:
                    axisY = true;
                    break;
                case MotionEvent.AXIS_Z:
                    axisZ = true;
                    break;
                case MotionEvent.AXIS_RZ:
                    axisRz = true;
                    break;
                case MotionEvent.AXIS_HAT_X:
                case MotionEvent.AXIS_HAT_Y:
                    return true;
                default:
                    break;
            }
        }

        if ((axisX && axisY) || (axisZ && axisRz)) {
            return true;
        }

        return inputDev.hasKeys(KeyEvent.KEYCODE_BUTTON_A)[0];
    }

    public static boolean kernelSupportsXboxOne() {
        String kernelVersion = System.getProperty("os.version");
        Log.d("UsbDriverService", "Kernel Version: " + kernelVersion);

        if (kernelVersion == null) {
            // We'll assume this is some newer version of Android
            // that doesn't let you read the kernel version this way.
            return true;
        }
        else if (kernelVersion.startsWith("2.") || kernelVersion.startsWith("3.")) {
            // These are old kernels that definitely don't support Xbox One controllers properly
            return false;
        }
        else if (kernelVersion.startsWith("4.4.") || kernelVersion.startsWith("4.9.")) {
            // These aren't guaranteed to have backported kernel patches for proper Xbox One
            // support (though some devices will).
            return false;
        }
        else {
            // The next AOSP common kernel is 4.14 which has working Xbox One controller support
            return true;
        }
    }

    public static boolean kernelSupportsXbox360W() {
        // Check if this kernel is 4.2+ to see if the xpad driver sets Xbox 360 wireless LEDs
        // https://github.com/torvalds/linux/commit/75b7f05d2798ee3a1cc5bbdd54acd0e318a80396
        String kernelVersion = System.getProperty("os.version");
        if (kernelVersion != null) {
            if (kernelVersion.startsWith("2.") || kernelVersion.startsWith("3.") ||
                    kernelVersion.startsWith("4.0.") || kernelVersion.startsWith("4.1.")) {
                // Even if LED devices are present, the driver won't set the initial LED state.
                return false;
            }
        }

        // We know we have a kernel that should set Xbox 360 wireless LEDs, but we still don't
        // know if CONFIG_JOYSTICK_XPAD_LEDS was enabled during the kernel build. Unfortunately
        // it's not possible to detect this reliably due to Android's app sandboxing. Reading
        // /proc/config.gz and enumerating /sys/class/leds are both blocked by SELinux on any
        // relatively modern device. We will assume that CONFIG_JOYSTICK_XPAD_LEDS=y on these
        // kernels and users can override by using the settings option to claim all devices.
        return true;
    }

    public static boolean shouldClaimDevice(UsbDevice device, boolean claimAllAvailable) {
        Log.d("UsbDriverService", "UsbDevice info: " + device.toString());
        return ((!kernelSupportsXboxOne() || !isRecognizedInputDevice(device) || claimAllAvailable) && XboxOneController.canClaimDevice(device)) ||
                ((!isRecognizedInputDevice(device) || claimAllAvailable) && Xbox360Controller.canClaimDevice(device)) ||
                // We must not call isRecognizedInputDevice() because wireless controllers don't share the same product ID as the dongle
                ((!kernelSupportsXbox360W() || claimAllAvailable) && Xbox360WirelessDongle.canClaimDevice(device));
    }

    @SuppressLint("UnspecifiedRegisterReceiverFlag")
    private void start() {
        if (started || usbManager == null) {
            return;
        }

        started = true;

        // Register for USB attach broadcasts and permission completions
        IntentFilter filter = new IntentFilter();
        filter.addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED);
        filter.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        filter.addAction(ACTION_USB_PERMISSION);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(receiver, filter, RECEIVER_NOT_EXPORTED);
        }
        else {
            registerReceiver(receiver, filter);
        }

        // Open usb gamepad
        boolean bindAllUsb = UsbRumbleManager.getBindUsbDevice();
        UsbEventLog.append(this, "service start bindAll=" + bindAllUsb);

        // Enumerate existing devices
        for (UsbDevice dev : usbManager.getDeviceList().values()) {
            Log.d("UsbDriverService", "shouldClaimDevice2: " + shouldClaimDevice(dev, bindAllUsb));
            if (shouldClaimDevice(dev, bindAllUsb)) {
                // Start the process of claiming this device
                handleUsbDeviceState(dev);
            }
        }
    }

    private void rescan() {
        if (!started || usbManager == null) {
            return;
        }

        boolean claimAllUsb = UsbRumbleManager.getBindUsbDevice();
        for (UsbDevice device : usbManager.getDeviceList().values()) {
            if (isDeviceClaimed(device)) {
                continue;
            }

            if (shouldClaimDevice(device, claimAllUsb)) {
                Log.d("UsbDriverService", "rescan claiming: " + device.getDeviceName());
                handleUsbDeviceState(device);
            }
        }
    }

    private void releaseAll() {
        while (controllers.size() > 0) {
            controllers.remove(0).stop();
        }

        UsbRumbleManager.setHasValidUsbDevice(false);
    }

    private boolean isDeviceClaimed(UsbDevice device) {
        for (AbstractController controller : controllers) {
            if (controller instanceof AbstractXboxController &&
                    device.getDeviceName().equals(((AbstractXboxController) controller).getDeviceName())) {
                return true;
            }
        }

        return false;
    }

    private void stop() {
        if (!started) {
            return;
        }

        started = false;

        UsbEventLog.append(this, "service stop");

        // Stop the attachment receiver
        unregisterReceiver(receiver);

        // Stop all controllers
        while (controllers.size() > 0) {
            // Stop and remove the controller
            controllers.remove(0).stop();
        }

        UsbRumbleManager.setHasValidUsbDevice(false);
    }

    @Override
    public void onCreate() {
        Log.d("UsbDriverService", "UsbDriverService onCreate");
        this.usbManager = (UsbManager) getSystemService(Context.USB_SERVICE);
        UsbEventLog.init(this);
//        this.prefConfig = PreferenceConfiguration.readPreferences(this);
    }

    @Override
    public void onDestroy() {
        stop();

        // Remove listeners
        listener = null;
        stateListener = null;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return binder;
    }

    public interface UsbDriverStateListener {
        void onUsbPermissionPromptStarting();
        void onUsbPermissionPromptCompleted();
    }
}