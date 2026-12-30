package vn.utbridora.dataflow;

import java.net.InetAddress;
import java.net.UnknownHostException;

public record DataflowSettings(String mode, Integer httpPort, String utbOrigin) {
    public DataflowSettings {
        if (!"local-demo".equals(mode)) {
            throw new IllegalArgumentException("DF_RUNTIME_MODE must be local-demo");
        }
        if (httpPort == null || (httpPort != 18089 && httpPort != 18099)) {
            throw new IllegalArgumentException("DF_HTTP_PORT must be 18089 or 18099");
        }
        if (!"http://127.0.0.1:18088".equals(utbOrigin)
                && !"http://127.0.0.1:18098".equals(utbOrigin)) {
            throw new IllegalArgumentException("UTB_DF_ORIGIN must be an isolated loopback demo origin");
        }
    }

    InetAddress httpAddress() {
        try {
            return InetAddress.getByAddress(new byte[] {127, 0, 0, 1});
        } catch (UnknownHostException impossible) {
            throw new IllegalStateException("The IPv4 loopback address is invalid", impossible);
        }
    }
}
