package vn.utbridora.auth.modules.cooperation.integration;

import java.io.*;
import java.net.*;
import java.net.http.*;
import java.security.cert.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.bouncycastle.asn1.ASN1IA5String;
import org.bouncycastle.asn1.x509.*;
import org.bouncycastle.cert.X509CertificateHolder;
import org.bouncycastle.cert.jcajce.JcaX509CertificateHolder;
import org.bouncycastle.cert.ocsp.*;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.operator.jcajce.*;

/**
 * Asks the issuing authority whether a signer's certificate was revoked: OCSP from the certificate's AIA first, then its CRL
 * distribution points. An answer counts only when the issuer signed it (or an OCSP responder the issuer delegated), and only
 * locations inside a certificate that already chains to a trust anchor are fetched. No usable answer is UNKNOWN, never GOOD.
 */
public final class RevocationChecker {
    public enum Status { GOOD, REVOKED, UNKNOWN }
    /** revokedAt is set for REVOKED; source is OCSP, CRL or DEMO. */
    public record Result(Status status, Instant revokedAt, String source) {
        public static final Result UNKNOWN = new Result(Status.UNKNOWN, null, null);
    }
    /** Network access, replaced in tests. postBody null means GET. */
    public interface Fetcher { byte[] fetch(URI uri, byte[] postBody, int maxBytes) throws IOException; }

    private record Cached<T>(T value, Instant expires) {}
    private static final Duration SKEW = Duration.ofMinutes(5), MAX_OCSP_AGE = Duration.ofDays(7), MAX_CRL_TTL = Duration.ofHours(6);
    private static final Duration GOOD_TTL = Duration.ofHours(1), REVOKED_TTL = Duration.ofHours(24), UNKNOWN_TTL = Duration.ofMinutes(1);
    private static final int MAX_OCSP_BYTES = 1 << 20, MAX_CRL_BYTES = 20 << 20, MAX_LOCATIONS = 2, MAX_ANSWERS = 2_000, MAX_CRLS = 16;
    private final Fetcher fetcher;
    private final Clock clock;
    private final X509Certificate demoIssuer;
    private final long budgetNanos;
    private final Map<String, Cached<Result>> answers = new ConcurrentHashMap<>();
    private final Map<String, Cached<X509CRL>> crls = new ConcurrentHashMap<>();

    /** fetcher null switches network lookups off; demoIssuer is the MOCK authority, which never revokes. */
    public RevocationChecker(Fetcher fetcher, Clock clock, X509Certificate demoIssuer, Duration budget) {
        this.fetcher = fetcher; this.clock = clock; this.demoIssuer = demoIssuer; this.budgetNanos = budget.toNanos();
        DemoSignatureAuthority.provider();
    }

    public Result check(X509Certificate certificate, X509Certificate issuer) {
        if (certificate == null || issuer == null) return Result.UNKNOWN;
        if (issuer.equals(demoIssuer)) return new Result(Status.GOOD, null, "DEMO");
        if (fetcher == null) return Result.UNKNOWN;
        Instant now = clock.instant();
        String key = issuer.getSubjectX500Principal().getName() + '|' + certificate.getSerialNumber().toString(16);
        var cached = answers.get(key);
        if (cached != null && now.isBefore(cached.expires())) return cached.value();
        long deadline = System.nanoTime() + budgetNanos;
        Result result = ocsp(certificate, issuer, now, deadline);
        if (result.status() == Status.UNKNOWN) result = crl(certificate, issuer, now, deadline);
        if (answers.size() >= MAX_ANSWERS) answers.values().removeIf(entry -> !now.isBefore(entry.expires()));
        if (answers.size() < MAX_ANSWERS) answers.put(key, new Cached<>(result, now.plus(switch (result.status()) {
            case GOOD -> GOOD_TTL; case REVOKED -> REVOKED_TTL; case UNKNOWN -> UNKNOWN_TTL; })));
        return result;
    }

    private Result ocsp(X509Certificate certificate, X509Certificate issuer, Instant now, long deadline) {
        for (URI location : locations(certificate, true)) {
            if (System.nanoTime() > deadline) break;
            try {
                var digests = new JcaDigestCalculatorProviderBuilder().build();
                var issuerHolder = new JcaX509CertificateHolder(issuer);
                var id = new CertificateID(digests.get(CertificateID.HASH_SHA1), issuerHolder, certificate.getSerialNumber());
                var response = new OCSPResp(fetcher.fetch(location, new OCSPReqBuilder().addRequest(id).build().getEncoded(), MAX_OCSP_BYTES));
                if (response.getStatus() != OCSPResp.SUCCESSFUL || !(response.getResponseObject() instanceof BasicOCSPResp basic)
                    || !signedForIssuer(basic, issuer, now)) continue;
                for (SingleResp single : basic.getResponses()) {
                    if (!single.getCertID().getSerialNumber().equals(certificate.getSerialNumber())
                        || !single.getCertID().matchesIssuer(issuerHolder, digests) || !fresh(single, now)) continue;
                    if (single.getCertStatus() == CertificateStatus.GOOD) return new Result(Status.GOOD, null, "OCSP");
                    if (single.getCertStatus() instanceof RevokedStatus revoked)
                        return new Result(Status.REVOKED, revoked.getRevocationTime().toInstant(), "OCSP");
                }
            } catch (Exception unavailable) { /* Try the next location, then the CRL. */ }
        }
        return Result.UNKNOWN;
    }

    private static boolean fresh(SingleResp single, Instant now) {
        Instant thisUpdate = single.getThisUpdate().toInstant();
        if (thisUpdate.isAfter(now.plus(SKEW))) return false;
        return single.getNextUpdate() != null ? !single.getNextUpdate().toInstant().isBefore(now.minus(SKEW))
            : !thisUpdate.isBefore(now.minus(MAX_OCSP_AGE));
    }

    /** Signed by the issuer itself, or by a responder certificate the issuer signed for OCSP signing only. */
    private static boolean signedForIssuer(BasicOCSPResp basic, X509Certificate issuer, Instant now) throws Exception {
        var verifiers = new JcaContentVerifierProviderBuilder().setProvider(BouncyCastleProvider.PROVIDER_NAME);
        try { if (basic.isSignatureValid(verifiers.build(issuer.getPublicKey()))) return true; } catch (OCSPException other) { /* Delegated responder. */ }
        for (X509CertificateHolder responder : basic.getCerts()) {
            try {
                var usage = responder.getExtensions() == null ? null : ExtendedKeyUsage.fromExtensions(responder.getExtensions());
                if (usage != null && usage.hasKeyPurposeId(KeyPurposeId.id_kp_OCSPSigning) && responder.isValidOn(Date.from(now))
                    && responder.isSignatureValid(verifiers.build(issuer.getPublicKey())) && basic.isSignatureValid(verifiers.build(responder))) return true;
            } catch (Exception invalid) { /* Not a responder of this issuer. */ }
        }
        return false;
    }

    private Result crl(X509Certificate certificate, X509Certificate issuer, Instant now, long deadline) {
        for (URI location : locations(certificate, false)) {
            if (System.nanoTime() > deadline) break;
            try {
                X509CRL crl = crl(location, issuer, now);
                if (crl == null) continue;
                X509CRLEntry entry = crl.getRevokedCertificate(certificate.getSerialNumber());
                if (entry == null || entry.getRevocationReason() == java.security.cert.CRLReason.REMOVE_FROM_CRL) return new Result(Status.GOOD, null, "CRL");
                return new Result(Status.REVOKED, entry.getRevocationDate().toInstant(), "CRL");
            } catch (Exception unavailable) { /* Try the next location. */ }
        }
        return Result.UNKNOWN;
    }

    private X509CRL crl(URI location, X509Certificate issuer, Instant now) throws Exception {
        var cached = crls.get(location.toString());
        if (cached != null && now.isBefore(cached.expires())) return cached.value();
        var crl = (X509CRL) CertificateFactory.getInstance("X.509").generateCRL(new ByteArrayInputStream(fetcher.fetch(location, null, MAX_CRL_BYTES)));
        if (!crl.getIssuerX500Principal().equals(issuer.getSubjectX500Principal())) return null;
        crl.verify(issuer.getPublicKey(), BouncyCastleProvider.PROVIDER_NAME);
        Instant next = crl.getNextUpdate() == null ? null : crl.getNextUpdate().toInstant();
        if (crl.getThisUpdate().toInstant().isAfter(now.plus(SKEW)) || next != null && next.isBefore(now.minus(SKEW))) return null;
        if (crls.size() >= MAX_CRLS) crls.clear();
        crls.put(location.toString(), new Cached<>(crl, next == null || next.isAfter(now.plus(MAX_CRL_TTL)) ? now.plus(MAX_CRL_TTL) : next));
        return crl;
    }

    static List<URI> locations(X509Certificate certificate, boolean ocsp) {
        List<URI> found = new ArrayList<>();
        try {
            var extensions = new JcaX509CertificateHolder(certificate).getExtensions();
            if (extensions == null) return List.of();
            if (ocsp) {
                var access = AuthorityInformationAccess.fromExtensions(extensions);
                if (access != null) for (AccessDescription description : access.getAccessDescriptions())
                    if (description.getAccessMethod().equals(AccessDescription.id_ad_ocsp)) uri(description.getAccessLocation(), found);
            } else {
                var points = CRLDistPoint.fromExtensions(extensions);
                if (points != null) for (DistributionPoint point : points.getDistributionPoints())
                    if (point.getDistributionPoint() != null && point.getDistributionPoint().getType() == DistributionPointName.FULL_NAME)
                        for (GeneralName name : GeneralNames.getInstance(point.getDistributionPoint().getName()).getNames()) uri(name, found);
            }
        } catch (CertificateEncodingException | RuntimeException unreadable) { return List.of(); }
        return found.stream().distinct().limit(MAX_LOCATIONS).toList();
    }

    private static void uri(GeneralName name, List<URI> found) {
        if (name.getTagNo() != GeneralName.uniformResourceIdentifier) return;
        try {
            URI uri = new URI(ASN1IA5String.getInstance(name.getName()).getString().strip());
            if ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme())) found.add(uri);
        } catch (URISyntaxException | RuntimeException malformed) { /* Skipped. */ }
    }

    /** Fetches only http(s) locations whose host resolves to public addresses, without redirects and with a size cap. */
    public static final class HttpFetcher implements Fetcher {
        private final HttpClient client;
        private final Duration timeout;

        public HttpFetcher(Duration timeout) {
            this.timeout = timeout;
            client = HttpClient.newBuilder().connectTimeout(timeout).followRedirects(HttpClient.Redirect.NEVER).build();
        }

        @Override public byte[] fetch(URI uri, byte[] postBody, int maxBytes) throws IOException {
            if (!permitted(uri)) throw new IOException("Revocation location is not a public http(s) address");
            var request = HttpRequest.newBuilder(uri).timeout(timeout);
            if (postBody == null) request.header("Accept", "application/pkix-crl").GET();
            else request.header("Content-Type", "application/ocsp-request").header("Accept", "application/ocsp-response")
                .POST(HttpRequest.BodyPublishers.ofByteArray(postBody));
            try {
                var response = client.send(request.build(), HttpResponse.BodyHandlers.ofInputStream());
                try (InputStream body = response.body()) {
                    if (response.statusCode() != 200) throw new IOException("Revocation location answered HTTP " + response.statusCode());
                    byte[] data = body.readNBytes(maxBytes + 1);
                    if (data.length > maxBytes) throw new IOException("Revocation answer is too large");
                    return data;
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw new InterruptedIOException("Revocation lookup interrupted");
            }
        }

        static boolean permitted(URI uri) {
            String scheme = uri.getScheme(), host = uri.getHost();
            if (host == null || uri.getUserInfo() != null || !("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme))) return false;
            try {
                for (InetAddress address : InetAddress.getAllByName(host)) {
                    byte[] raw = address.getAddress();
                    boolean uniqueLocal = address instanceof Inet6Address && (raw[0] & 0xfe) == 0xfc;
                    if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress() || address.isSiteLocalAddress()
                        || address.isMulticastAddress() || uniqueLocal) return false;
                }
                return true;
            } catch (UnknownHostException unknown) { return false; }
        }
    }
}
