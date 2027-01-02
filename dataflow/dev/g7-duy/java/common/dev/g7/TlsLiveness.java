package dev.g7;

import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.SSLSocket;

/** TLS liveness only; business readiness is verified separately through authenticated APIs. */
public final class TlsLiveness {
    public static void main(String[] args) throws Exception {
        String host = args[0];
        OwnedDataSource.configureTls(host);
        int port = Integer.parseInt(args[1]);
        try (var socket = (SSLSocket) SSLSocketFactory.getDefault().createSocket(host, port)) {
            socket.setSoTimeout(3000);
            var parameters = socket.getSSLParameters();
            parameters.setEndpointIdentificationAlgorithm("HTTPS");
            socket.setSSLParameters(parameters);
            socket.startHandshake();
        }
    }
}
