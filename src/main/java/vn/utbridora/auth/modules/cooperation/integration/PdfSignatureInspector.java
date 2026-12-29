package vn.utbridora.auth.modules.cooperation.integration;

import java.nio.charset.StandardCharsets;
import java.security.cert.*;
import java.time.*;
import java.util.*;
import java.util.regex.Pattern;
import org.bouncycastle.asn1.ASN1InputStream;
import org.bouncycastle.asn1.cms.*;
import org.bouncycastle.asn1.x500.*;
import org.bouncycastle.asn1.x500.style.*;
import org.bouncycastle.cert.X509CertificateHolder;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.cms.*;
import org.bouncycastle.cms.jcajce.JcaSimpleSignerInfoVerifierBuilder;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.util.Selector;
import vn.utbridora.auth.modules.cooperation.domain.TaxCodeValidator;

/**
 * Checks the last PDF signature (adbe.pkcs7.detached / ETSI.CAdES.detached): integrity over the whole file, a chain to a
 * configured trust anchor, certificate validity at the claimed signing time, the tax code in the certificate subject and the
 * one-time attestation code inside the signed bytes. Revocation (OCSP/CRL) is not checked in this version.
 */
public final class PdfSignatureInspector {
    public record Inspection(boolean signed, boolean intact, boolean trusted, boolean validAtSigning, boolean taxCodeMatches,
                             boolean codePresent, String signerName, String certificateTaxCode, String issuerName, String serialNumber,
                             Instant notBefore, Instant notAfter, Instant signedAt) {
        public boolean valid() { return signed && intact && trusted && validAtSigning && taxCodeMatches && codePresent; }
        static Inspection unsigned() { return new Inspection(false, false, false, false, false, false, null, null, null, null, null, null, null); }
    }
    private static final Pattern BYTE_RANGE = Pattern.compile("/ByteRange\\s*\\[\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)\\s*\\]");
    private static final Pattern TAX_CODE = Pattern.compile("(?i)MST\\s*[:=]?\\s*([0-9]{10}(?:-[0-9]{3})?)");
    private static final Duration CLOCK_SKEW = Duration.ofMinutes(5);
    private PdfSignatureInspector() {}

    public static Inspection inspect(byte[] pdf, Collection<TrustAnchor> anchors, String expectedCode, String declaredTaxCode, Instant now) {
        DemoSignatureAuthority.provider();
        String text = new String(pdf, StandardCharsets.ISO_8859_1);
        var matcher = BYTE_RANGE.matcher(text); long[] range = null;
        while (matcher.find()) {
            try {
                long r0=Long.parseLong(matcher.group(1)),r1=Long.parseLong(matcher.group(2)),r2=Long.parseLong(matcher.group(3)),r3=Long.parseLong(matcher.group(4));
                range = new long[]{r0,r1,r2,r3};
            } catch (NumberFormatException overflow) { return Inspection.unsigned(); }
        }
        if (range == null || range[0] != 0 || range[1] <= 0 || range[3] < 0
            || range[1] > Integer.MAX_VALUE || range[2] > Integer.MAX_VALUE || range[3] > Integer.MAX_VALUE
            || range[2] <= range[1] + 2
            || range[2] + range[3] > pdf.length
            || pdf[(int) range[1]] != '<' || pdf[(int) range[2] - 1] != '>') return Inspection.unsigned();
        int gapStart = (int) range[1], gapEnd = (int) range[2];
        boolean wholeFile = range[2] + range[3] == pdf.length;
        byte[] content = new byte[gapStart + (int) range[3]];
        System.arraycopy(pdf, 0, content, 0, gapStart);
        System.arraycopy(pdf, gapEnd, content, gapStart, (int) range[3]);
        try {
            String hex = text.substring(gapStart + 1, gapEnd - 1).replaceAll("[^0-9A-Fa-f]", "");
            if (hex.length() % 2 == 1) hex = hex + "0";
            ContentInfo info;
            try (var asn = new ASN1InputStream(HexFormat.of().parseHex(hex))) { info = ContentInfo.getInstance(asn.readObject()); }
            var cms = new CMSSignedData(new CMSProcessableByteArray(content), info);
            SignerInformation signer = cms.getSignerInfos().getSigners().iterator().next();
            @SuppressWarnings("unchecked") Selector<X509CertificateHolder> sid = (Selector<X509CertificateHolder>) (Selector<?>) signer.getSID();
            X509CertificateHolder holder = cms.getCertificates().getMatches(sid).iterator().next();
            var converter = new JcaX509CertificateConverter().setProvider(BouncyCastleProvider.PROVIDER_NAME);
            X509Certificate certificate = converter.getCertificate(holder);
            boolean intact;
            try { intact = wholeFile && signer.verify(new JcaSimpleSignerInfoVerifierBuilder().setProvider(BouncyCastleProvider.PROVIDER_NAME).build(certificate)); }
            catch (CMSException | RuntimeException broken) { intact = false; }
            Instant signedAt = signingTime(signer);
            Instant at = signedAt == null ? now : signedAt;
            boolean validAtSigning = !at.isAfter(now.plus(CLOCK_SKEW));
            try { certificate.checkValidity(Date.from(at)); } catch (CertificateException expired) { validAtSigning = false; }
            List<X509Certificate> bundled = new ArrayList<>();
            for (X509CertificateHolder h : cms.getCertificates().getMatches(null)) bundled.add(converter.getCertificate(h));
            String certificateTaxCode = taxCode(holder.getSubject());
            String declared = declaredTaxCode == null ? null : TaxCodeValidator.normalize(declaredTaxCode);
            return new Inspection(true, intact, trusted(certificate, bundled, anchors, at), validAtSigning,
                certificateTaxCode != null && certificateTaxCode.equals(declared), contains(content, expectedCode),
                attribute(holder.getSubject(), BCStyle.CN), certificateTaxCode, attribute(holder.getIssuer(), BCStyle.CN),
                certificate.getSerialNumber().toString(16).toUpperCase(Locale.ROOT), certificate.getNotBefore().toInstant(),
                certificate.getNotAfter().toInstant(), signedAt);
        } catch (Exception unreadable) {
            return new Inspection(true, false, false, false, false, contains(content, expectedCode), null, null, null, null, null, null, null);
        }
    }

    private static boolean trusted(X509Certificate certificate, List<X509Certificate> bundled, Collection<TrustAnchor> anchors, Instant at) {
        if (anchors == null || anchors.isEmpty()) return false;
        try {
            var target = new X509CertSelector(); target.setCertificate(certificate);
            var params = new PKIXBuilderParameters(new HashSet<>(anchors), target);
            params.setRevocationEnabled(false); params.setDate(Date.from(at));
            params.addCertStore(CertStore.getInstance("Collection", new CollectionCertStoreParameters(bundled)));
            CertPathBuilder.getInstance("PKIX", BouncyCastleProvider.PROVIDER_NAME).build(params);
            return true;
        } catch (Exception untrusted) { return false; }
    }
    private static Instant signingTime(SignerInformation signer) {
        var attributes = signer.getSignedAttributes();
        Attribute attribute = attributes == null ? null : attributes.get(CMSAttributes.signingTime);
        if (attribute == null || attribute.getAttrValues().size() == 0) return null;
        try { return Time.getInstance(attribute.getAttrValues().getObjectAt(0)).getDate().toInstant(); } catch (RuntimeException invalid) { return null; }
    }
    static String taxCode(X500Name subject) {
        for (RDN rdn : subject.getRDNs(BCStyle.UID)) {
            String val = IETFUtils.valueToString(rdn.getFirst().getValue());
            var match = TAX_CODE.matcher(val);
            if (match.find() && (match.end() >= val.length() || !Character.isDigit(val.charAt(match.end()))))
                return TaxCodeValidator.normalize(match.group(1));
        }
        String sub = subject.toString();
        var any = TAX_CODE.matcher(sub);
        if (any.find() && (any.end() >= sub.length() || !Character.isDigit(sub.charAt(any.end()))))
            return TaxCodeValidator.normalize(any.group(1));
        return null;
    }
    private static String attribute(X500Name name, org.bouncycastle.asn1.ASN1ObjectIdentifier type) {
        RDN[] values = name.getRDNs(type);
        return values.length == 0 ? name.toString() : IETFUtils.valueToString(values[0].getFirst().getValue());
    }
    private static boolean contains(byte[] haystack, String needle) {
        if (needle == null || needle.isBlank()) return false;
        byte[] n = needle.getBytes(StandardCharsets.US_ASCII);
        outer: for (int i = 0; i + n.length <= haystack.length; i++) {
            for (int j = 0; j < n.length; j++) if (haystack[i + j] != n[j]) continue outer;
            return true;
        }
        return false;
    }
}
