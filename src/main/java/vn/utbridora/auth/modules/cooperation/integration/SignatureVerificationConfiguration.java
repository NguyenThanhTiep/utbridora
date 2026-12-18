package vn.utbridora.auth.modules.cooperation.integration;

import java.io.*;
import java.nio.file.*;
import java.security.cert.*;
import java.util.*;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.*;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(SignatureVerificationProperties.class)
public class SignatureVerificationConfiguration {
    /** Trust anchors and the optional DEMO authority. Live roots are loaded once from PEM/DER files in trust-anchors-dir. */
    public record SignatureTrust(Set<TrustAnchor> anchors, DemoSignatureAuthority demo) {}

    @Bean SignatureTrust signatureTrust(SignatureVerificationProperties properties) {
        Set<TrustAnchor> anchors = new HashSet<>();
        DemoSignatureAuthority demo = null;
        if (properties.mock()) { demo = new DemoSignatureAuthority(); anchors.add(new TrustAnchor(demo.certificate(), null)); }
        if (properties.enabled() && !properties.trustAnchorsDir().isBlank()) {
            try (var files = Files.list(Path.of(properties.trustAnchorsDir()))) {
                var factory = CertificateFactory.getInstance("X.509");
                for (Path file : files.filter(Files::isRegularFile).sorted().toList()) {
                    try (InputStream in = new BufferedInputStream(Files.newInputStream(file))) {
                        for (Certificate certificate : factory.generateCertificates(in))
                            if (certificate instanceof java.security.cert.X509Certificate x509) anchors.add(new TrustAnchor(x509, null));
                    } catch (CertificateException | IOException unreadable) { /* A broken file never widens trust; it is skipped. */ }
                }
            } catch (IOException | CertificateException missing) { /* No readable directory: no live roots are trusted. */ }
        }
        return new SignatureTrust(Set.copyOf(anchors), demo);
    }
}
