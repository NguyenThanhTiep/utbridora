package vn.utbridora.auth.modules.cooperation.integration;

import java.io.IOException;
import java.math.BigInteger;
import java.net.URI;
import java.security.*;
import java.security.cert.X509Certificate;
import java.security.spec.ECGenParameterSpec;
import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.asn1.x509.*;
import org.bouncycastle.cert.X509CertificateHolder;
import org.bouncycastle.cert.X509v2CRLBuilder;
import org.bouncycastle.cert.jcajce.*;
import org.bouncycastle.cert.ocsp.*;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.operator.jcajce.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class RevocationCheckerTest {
    static final Instant now = Instant.parse("2026-12-22T03:00:00Z");
    static final URI OCSP = URI.create("http://ocsp.ca.test/"), CRL = URI.create("http://crl.ca.test/ca.crl");
    static final KeyPair caKeys = keys(), leafKeys = keys(), otherKeys = keys(), responderKeys = keys();
    static final X509Certificate ca = certificate("CN=Test CA", "CN=Test CA", caKeys.getPublic(), caKeys.getPrivate(), BigInteger.ONE, true, null);
    static final X509Certificate leaf = certificate("CN=Test CA", "CN=Cong ty Test, UID=MST:0300000025", leafKeys.getPublic(), caKeys.getPrivate(),
        BigInteger.valueOf(4242), false, null);
    static final X509Certificate responder = certificate("CN=Test CA", "CN=Test OCSP", responderKeys.getPublic(), caKeys.getPrivate(),
        BigInteger.valueOf(7), false, KeyPurposeId.id_kp_OCSPSigning);
    static final X509Certificate plainResponder = certificate("CN=Test CA", "CN=Test plain", responderKeys.getPublic(), caKeys.getPrivate(),
        BigInteger.valueOf(8), false, null);

    record Network(Map<URI, byte[]> answers, AtomicInteger calls) implements RevocationChecker.Fetcher {
        Network(Map<URI, byte[]> answers) { this(answers, new AtomicInteger()); }
        @Override public byte[] fetch(URI uri, byte[] postBody, int maxBytes) throws IOException {
            calls.incrementAndGet();
            assertEquals(uri.equals(OCSP), postBody != null);
            byte[] answer = answers.get(uri);
            if (answer == null) throw new IOException("unreachable " + uri);
            return answer;
        }
    }
    static RevocationChecker checker(RevocationChecker.Fetcher fetcher) {
        return new RevocationChecker(fetcher, Clock.fixed(now, ZoneOffset.UTC), null, Duration.ofSeconds(8));
    }

    @Test void goodOcspAnswerFromTheIssuerIsEnough() {
        var network = new Network(Map.of(OCSP, ocsp(CertificateStatus.GOOD, caKeys.getPrivate(), now.plus(Duration.ofDays(1)))));
        assertEquals(new RevocationChecker.Result(RevocationChecker.Status.GOOD, null, "OCSP"), checker(network).check(leaf, ca));
        assertEquals(1, network.calls().get());
    }
    @Test void revokedOcspAnswerCarriesTheRevocationTime() {
        Instant revokedAt = Instant.parse("2026-12-20T00:00:00Z");
        var result = checker(new Network(Map.of(OCSP, ocsp(new RevokedStatus(Date.from(revokedAt), CRLReason.keyCompromise),
            caKeys.getPrivate(), now.plus(Duration.ofDays(1)))))).check(leaf, ca);
        assertEquals(RevocationChecker.Status.REVOKED, result.status());
        assertEquals(revokedAt, result.revokedAt());
    }
    @Test void anOcspAnswerSignedByAnotherKeyIsIgnoredAndTheCrlDecides() {
        var result = checker(new Network(Map.of(OCSP, ocsp(CertificateStatus.GOOD, otherKeys.getPrivate(), now.plus(Duration.ofDays(1))),
            CRL, crl(caKeys.getPrivate(), null)))).check(leaf, ca);
        assertEquals(new RevocationChecker.Result(RevocationChecker.Status.GOOD, null, "CRL"), result);
    }
    @Test void delegatedResponderNeedsTheOcspSigningPurpose() {
        var delegated = checker(new Network(Map.of(OCSP, ocsp(CertificateStatus.GOOD, responderKeys.getPrivate(), now.plus(Duration.ofDays(1)), responder))));
        assertEquals(RevocationChecker.Status.GOOD, delegated.check(leaf, ca).status());
        var plain = checker(new Network(Map.of(OCSP, ocsp(CertificateStatus.GOOD, responderKeys.getPrivate(), now.plus(Duration.ofDays(1)), plainResponder))));
        assertEquals(RevocationChecker.Status.UNKNOWN, plain.check(leaf, ca).status());
    }
    @Test void staleOcspAnswerIsIgnoredAndTheCrlCanStillRevoke() {
        Instant revokedAt = Instant.parse("2026-12-01T00:00:00Z");
        var result = checker(new Network(Map.of(OCSP, ocsp(CertificateStatus.GOOD, caKeys.getPrivate(), now.minus(Duration.ofDays(1))),
            CRL, crl(caKeys.getPrivate(), revokedAt)))).check(leaf, ca);
        assertEquals(new RevocationChecker.Result(RevocationChecker.Status.REVOKED, revokedAt, "CRL"), result);
    }
    @Test void aCrlSignedByAnotherKeyIsNotAnAnswer() {
        assertEquals(RevocationChecker.Result.UNKNOWN, checker(new Network(Map.of(CRL, crl(otherKeys.getPrivate(), null)))).check(leaf, ca));
    }
    @Test void noAnswerIsUnknownAndIsAskedAgainOnlyAfterAMinute() {
        var network = new Network(Map.of());
        var checker = checker(network);
        assertEquals(RevocationChecker.Result.UNKNOWN, checker.check(leaf, ca));
        assertEquals(RevocationChecker.Result.UNKNOWN, checker.check(leaf, ca));
        assertEquals(2, network.calls().get());
    }
    @Test void theDemoAuthorityAndADisabledCheckerNeverUseTheNetwork() {
        var demo = new DemoSignatureAuthority();
        RevocationChecker.Fetcher forbidden = (uri, body, max) -> fail("no network expected");
        var checker = new RevocationChecker(forbidden, Clock.fixed(now, ZoneOffset.UTC), demo.certificate(), Duration.ofSeconds(8));
        assertEquals(new RevocationChecker.Result(RevocationChecker.Status.GOOD, null, "DEMO"), checker.check(leaf, demo.certificate()));
        assertEquals(RevocationChecker.Result.UNKNOWN, new RevocationChecker(null, Clock.systemUTC(), null, Duration.ZERO).check(leaf, ca));
        assertEquals(RevocationChecker.Result.UNKNOWN, checker.check(leaf, null));
    }
    @Test void locationsComeFromTheCertificateAndOnlyHttp() {
        assertEquals(List.of(OCSP), RevocationChecker.locations(leaf, true));
        assertEquals(List.of(CRL), RevocationChecker.locations(leaf, false));
        assertEquals(List.of(), RevocationChecker.locations(ca, true));
    }
    @Test void onlyPublicHttpAddressesAreFetched() {
        assertTrue(RevocationChecker.HttpFetcher.permitted(URI.create("http://1.1.1.1/ocsp")));
        for (String blocked : List.of("http://127.0.0.1/", "http://localhost/", "http://10.0.0.5/crl", "http://192.168.1.1/", "http://172.16.0.1/",
                "http://169.254.169.254/latest", "http://[::1]/", "http://[fd00::1]/", "ftp://1.1.1.1/a.crl", "http://user@1.1.1.1/", "file:///etc/passwd"))
            assertFalse(RevocationChecker.HttpFetcher.permitted(URI.create(blocked)), blocked);
    }

    static byte[] ocsp(CertificateStatus status, PrivateKey signer, Instant nextUpdate, X509Certificate... chain) {
        try {
            var id = new CertificateID(new JcaDigestCalculatorProviderBuilder().build().get(CertificateID.HASH_SHA1), new JcaX509CertificateHolder(ca), leaf.getSerialNumber());
            var builder = new BasicOCSPRespBuilder(new RespID(new X500Name(chain.length == 0 ? "CN=Test CA" : chain[0].getSubjectX500Principal().getName())));
            builder.addResponse(id, status, Date.from(now.minus(Duration.ofHours(1))), Date.from(nextUpdate), null);
            var holders = new X509CertificateHolder[chain.length];
            for (int i = 0; i < chain.length; i++) holders[i] = new JcaX509CertificateHolder(chain[i]);
            var basic = builder.build(new JcaContentSignerBuilder("SHA256withECDSA").setProvider(BouncyCastleProvider.PROVIDER_NAME).build(signer), holders, Date.from(now));
            return new OCSPRespBuilder().build(OCSPRespBuilder.SUCCESSFUL, basic).getEncoded();
        } catch (Exception error) { throw new IllegalStateException(error); }
    }
    static byte[] crl(PrivateKey signer, Instant revokedAt) {
        try {
            var builder = new X509v2CRLBuilder(new X500Name("CN=Test CA"), Date.from(now.minus(Duration.ofHours(2))));
            builder.setNextUpdate(Date.from(now.plus(Duration.ofDays(7))));
            builder.addCRLEntry(BigInteger.valueOf(9999), Date.from(now.minus(Duration.ofDays(30))), CRLReason.superseded);
            if (revokedAt != null) builder.addCRLEntry(leaf.getSerialNumber(), Date.from(revokedAt), CRLReason.keyCompromise);
            return builder.build(new JcaContentSignerBuilder("SHA256withECDSA").setProvider(BouncyCastleProvider.PROVIDER_NAME).build(signer)).getEncoded();
        } catch (Exception error) { throw new IllegalStateException(error); }
    }
    static KeyPair keys() {
        DemoSignatureAuthority.provider();
        try {
            var generator = KeyPairGenerator.getInstance("EC", BouncyCastleProvider.PROVIDER_NAME);
            generator.initialize(new ECGenParameterSpec("secp256r1"), new SecureRandom());
            return generator.generateKeyPair();
        } catch (GeneralSecurityException error) { throw new IllegalStateException(error); }
    }
    static X509Certificate certificate(String issuer, String subject, PublicKey key, PrivateKey signer, BigInteger serial, boolean authority, KeyPurposeId purpose) {
        try {
            var builder = new JcaX509v3CertificateBuilder(new X500Name(issuer), serial, Date.from(now.minus(Duration.ofDays(30))),
                Date.from(now.plus(Duration.ofDays(365))), new X500Name(subject), key);
            builder.addExtension(Extension.basicConstraints, true, new BasicConstraints(authority));
            if (purpose != null) builder.addExtension(Extension.extendedKeyUsage, false, new ExtendedKeyUsage(purpose));
            if (!authority && purpose == null && serial.intValue() != 8) {
                builder.addExtension(Extension.authorityInfoAccess, false, new AuthorityInformationAccess(new AccessDescription(AccessDescription.id_ad_ocsp,
                    new GeneralName(GeneralName.uniformResourceIdentifier, OCSP.toString()))));
                builder.addExtension(Extension.cRLDistributionPoints, false, new CRLDistPoint(new DistributionPoint[] {
                    new DistributionPoint(new DistributionPointName(new GeneralNames(new GeneralName(GeneralName.uniformResourceIdentifier, "ldap://crl.ca.test/cn=Test"))), null, null),
                    new DistributionPoint(new DistributionPointName(new GeneralNames(new GeneralName(GeneralName.uniformResourceIdentifier, CRL.toString()))), null, null)}));
            }
            var signerBuilder = new JcaContentSignerBuilder("SHA256withECDSA").setProvider(BouncyCastleProvider.PROVIDER_NAME);
            return new JcaX509CertificateConverter().setProvider(BouncyCastleProvider.PROVIDER_NAME).getCertificate(builder.build(signerBuilder.build(signer)));
        } catch (Exception error) { throw new IllegalStateException(error); }
    }
}
