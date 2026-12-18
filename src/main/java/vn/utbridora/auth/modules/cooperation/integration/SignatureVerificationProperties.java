package vn.utbridora.auth.modules.cooperation.integration;

import java.util.Set;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** Digital-signature attestation for enterprise verification. mock trusts only the DEMO authority; live trusts configured roots. */
@ConfigurationProperties("app.cooperation.signature-verification")
public record SignatureVerificationProperties(String mode, String attestationSecret, String trustAnchorsDir) {
    public SignatureVerificationProperties {
        mode = mode == null || mode.isBlank() ? "mock" : mode.strip();
        if (!Set.of("mock", "live", "off").contains(mode)) throw new IllegalArgumentException("Unsupported signature verification mode");
        attestationSecret = attestationSecret == null ? "" : attestationSecret;
        trustAnchorsDir = trustAnchorsDir == null ? "" : trustAnchorsDir.strip();
    }
    public boolean mock() { return mode.equals("mock"); }
    public boolean enabled() { return !mode.equals("off"); }
    @Override public String toString() { return "SignatureVerificationProperties[mode=" + mode + "]"; }
}
