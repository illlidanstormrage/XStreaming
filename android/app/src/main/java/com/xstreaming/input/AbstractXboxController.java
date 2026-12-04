package com.xstreaming.input;

import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbEndpoint;
import android.hardware.usb.UsbInterface;
import android.os.SystemClock;
import android.util.Log;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

public abstract class AbstractXboxController extends AbstractController {
    protected final UsbDevice device;
    protected final UsbDeviceConnection connection;

    private Thread inputThread;
    private boolean stopped;
    private boolean closed;
    private boolean removedNotified;

    protected UsbEndpoint inEndpt, outEndpt;

    public AbstractXboxController(UsbDevice device, UsbDeviceConnection connection, int deviceId, UsbDriverListener listener) {
        super(deviceId, listener, device.getVendorId(), device.getProductId());
        this.device = device;
        this.connection = connection;
//        this.type = MoonBridgsANALOG_TRIGGERS | MoonBridge.LI_CCAP_RUMBLE;
        this.buttonFlags =
                ControllerPacket.A_FLAG | ControllerPacket.B_FLAG | ControllerPacket.X_FLAG | ControllerPacket.Y_FLAG |
                        ControllerPacket.UP_FLAG | ControllerPacket.DOWN_FLAG | ControllerPacket.LEFT_FLAG | ControllerPacket.RIGHT_FLAG |
                        ControllerPacket.LB_FLAG | ControllerPacket.RB_FLAG |
                        ControllerPacket.LS_CLK_FLAG | ControllerPacket.RS_CLK_FLAG |
                        ControllerPacket.BACK_FLAG | ControllerPacket.PLAY_FLAG | ControllerPacket.SPECIAL_BUTTON_FLAG;
    }

    public String getDeviceName() {
        return device.getDeviceName();
    }

    private Thread createInputThread() {
        return new Thread() {
            public void run() {
                try {
                    try {
                        Thread.sleep(1000);
                    } catch (InterruptedException e) {
                        return;
                    }

                    notifyDeviceAdded();

                    boolean initialized = false;

                    while (!isInterrupted() && !stopped) {
                        byte[] buffer = new byte[64];

                        int res;

                        do {
                            long lastMillis = SystemClock.uptimeMillis();
                            res = connection.bulkTransfer(inEndpt, buffer, buffer.length, 3000);

                            if (res == 0) {
                                res = -1;
                            }

                            if (res == -1 && SystemClock.uptimeMillis() - lastMillis < 1000) {
                                Log.d("UsbDriverService AbstractXboxController.java", "Detected device I/O error");
                                AbstractXboxController.this.stop();
                                break;
                            }
                        } while (res == -1 && !isInterrupted() && !stopped);

                        if (res == -1 || stopped) {
                            break;
                        }

                        if (!initialized) {
                            initialized = true;
                            if (deferInitUntilFirstReport()) {
                                UsbEventLog.append("first report len=" + res + " doInit begin");
                                doInit();
                                UsbEventLog.append("first report doInit done");
                            }
                        }

                        if (handleRead(ByteBuffer.wrap(buffer, 0, res).order(ByteOrder.LITTLE_ENDIAN))) {
                            reportInput();
                        }
                    }
                } finally {
                    closeConnectionOnce();
                    notifyRemovedOnce();
                }
            }
        };
    }

    public synchronized boolean isStopped() {
        return stopped;
    }

    private void closeConnectionOnce() {
        synchronized (this) {
            if (closed) {
                return;
            }
            closed = true;
        }

        try {
            connection.close();
        } catch (Exception e) {
            Log.d("UsbDriverService AbstractXboxController.java", "close failed: " + e);
        }
    }

    private void notifyRemovedOnce() {
        synchronized (this) {
            if (removedNotified) {
                return;
            }
            removedNotified = true;
        }

        notifyDeviceRemoved();
    }

    public boolean start() {
        UsbEventLog.append("start ifaces=" + device.getInterfaceCount());

        // Force claim all interfaces
        for (int i = 0; i < device.getInterfaceCount(); i++) {
            UsbInterface iface = device.getInterface(i);

            UsbEventLog.append("claim iface " + i + " class=" + iface.getInterfaceClass() + " begin");
            if (!connection.claimInterface(iface, true)) {
                UsbEventLog.append("claim iface " + i + " failed");
                Log.d("UsbDriverService AbstractXboxController.java", "Failed to claim interfaces");
                return false;
            }
            UsbEventLog.append("claim iface " + i + " ok");
        }

        // Find the endpoints
        UsbInterface iface = device.getInterface(0);
        for (int i = 0; i < iface.getEndpointCount(); i++) {
            UsbEndpoint endpt = iface.getEndpoint(i);
            if (endpt.getDirection() == UsbConstants.USB_DIR_IN) {
                if (inEndpt != null) {
                    Log.d("UsbDriverService AbstractXboxController.java", "Found duplicate IN endpoint");
                    return false;
                }
                inEndpt = endpt;
            }
            else if (endpt.getDirection() == UsbConstants.USB_DIR_OUT) {
                if (outEndpt != null) {
                    Log.d("UsbDriverService AbstractXboxController.java", "Found duplicate OUT endpoint");
                    return false;
                }
                outEndpt = endpt;
            }
        }

        // Make sure the required endpoints were present
        if (inEndpt == null || outEndpt == null) {
            Log.d("UsbDriverService AbstractXboxController.java", "Missing required endpoin");
            return false;
        }

        // Start listening for controller input. Controllers that don't need a
        // handshake run their init last-instant; the others are initialized from
        // the input thread once the device has actually delivered a report.
        if (!deferInitUntilFirstReport()) {
            UsbEventLog.append("doInit begin");
            if (!doInit()) {
                UsbEventLog.append("doInit failed");
                return false;
            }
            UsbEventLog.append("doInit done");
        }

        inputThread = createInputThread();
        inputThread.start();
        UsbEventLog.append("input thread started");

        return true;
    }

    public void stop() {
        stop(false);
    }

    public void stop(boolean deviceGone) {
        synchronized (this) {
            if (stopped) {
                return;
            }
            stopped = true;
        }

        if (!deviceGone) {
            rumble((short)0, (short)0);
        }

        Thread thread = inputThread;
        if (thread != null) {
            thread.interrupt();
            return;
        }

        closeConnectionOnce();
        notifyRemovedOnce();
    }

    protected abstract boolean handleRead(ByteBuffer buffer);
    protected abstract boolean doInit();

    protected boolean deferInitUntilFirstReport() {
        return false;
    }
}
