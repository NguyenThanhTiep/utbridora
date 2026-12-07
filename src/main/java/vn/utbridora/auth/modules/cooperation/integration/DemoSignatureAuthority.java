package vn.utbridora.auth.modules.cooperation.integration;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.X509Certificate;
import java.security.spec.ECGenParameterSpec;
import java.time.*;
import java.util.*;
import org.bouncycastle.asn1.x500.*;
import org.bouncycastle.asn1.x500.style.BCStyle;
import org.bouncycastle.asn1.x509.*;
import org.bouncycastle.cert.X509v3CertificateBuilder;
import org.bouncycastle.cert.jcajce.*;
import org.bouncycastle.cms.*;
import org.bouncycastle.cms.jcajce.JcaSimpleSignerInfoGeneratorBuilder;
import org.bouncycastle.jce.ECNamedCurveTable;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;

/**
 * MOCK-only issuing authority. Its key is derived from a fixed public seed, so it is NOT a secret and must never be trusted
 * outside mock mode. Signatures it produces stay verifiable across restarts because the anchor key is the same every time.
 */
public final class DemoSignatureAuthority {
    public static final String DEMO_LABEL = "DEMO - KHÔNG CÓ GIÁ TRỊ PHÁP LÝ";
    private static final String SEED = "UTBridora demo signature authority - not a real certification authority - v1";
    private final KeyPair caKeys;
    private final X509Certificate caCertificate;

    public DemoSignatureAuthority() {
        provider();
        try {
            var spec = ECNamedCurveTable.getParameterSpec("secp256r1");
            BigInteger d = new BigInteger(1, MessageDigest.getInstance("SHA-256").digest(SEED.getBytes(StandardCharsets.UTF_8)))
                .mod(spec.getN().subtract(BigInteger.ONE)).add(BigInteger.ONE);
            var factory = KeyFactory.getInstance("EC", BouncyCastleProvider.PROVIDER_NAME);
            caKeys = new KeyPair(factory.generatePublic(new org.bouncycastle.jce.spec.ECPublicKeySpec(spec.getG().multiply(d).normalize(), spec)),
                factory.generatePrivate(new org.bouncycastle.jce.spec.ECPrivateKeySpec(d, spec)));
            X500Name subject = new X500NameBuilder(BCStyle.INSTANCE).addRDN(BCStyle.C, "VN")
                .addRDN(BCStyle.O, "UTBridora " + DEMO_LABEL).addRDN(BCStyle.CN, "UTBridora Demo CA (KHÔNG PHẢI ĐƠN VỊ CẤP THẬT)").build();
            var builder = new JcaX509v3CertificateBuilder(subject, BigInteger.valueOf(0x5554422DL),
                Date.from(Instant.parse("2026-01-01T00:00:00Z")), Date.from(Instant.parse("2036-01-01T00:00:00Z")), subject, caKeys.getPublic());
            var ext = new JcaX509ExtensionUtils();
            builder.addExtension(Extension.basicConstraints, true, new BasicConstraints(true));
            builder.addExtension(Extension.keyUsage, true, new KeyUsage(KeyUsage.keyCertSign | KeyUsage.cRLSign));
            builder.addExtension(Extension.subjectKeyIdentifier, false, ext.createSubjectKeyIdentifier(caKeys.getPublic()));
            caCertificate = certificate(builder);
        } catch (GeneralSecurityException | org.bouncycastle.cert.CertIOException error) {
            throw new IllegalStateException("Demo signature authority unavailable", error);
        }
    }

    public X509Certificate certificate() { return caCertificate; }

    /**
     * Issues a short-lived DEMO certificate whose subject carries the declared tax code and adds an incremental
     * adbe.pkcs7.detached signature to the PDF, the same structure a real signing tool produces.
     */
    public byte[] signPdf(byte[] pdf, String enterpriseName, String taxCode, Instant now) {
        try (var document = org.apache.pdfbox.Loader.loadPDF(pdf); var out = new java.io.ByteArrayOutputStream();
             var options = new org.apache.pdfbox.pdmodel.interactive.digitalsignature.SignatureOptions()) {
            var generator = KeyPairGenerator.getInstance("EC", BouncyCastleProvider.PROVIDER_NAME);
            generator.initialize(new ECGenParameterSpec("secp256r1"), new SecureRandom());
            KeyPair keys = generator.generateKeyPair();
            X509Certificate leaf = issue(enterpriseName, taxCode, keys.getPublic(), now.minus(Duration.ofHours(1)), now.plus(Duration.ofDays(30)));
            var signature = new org.apache.pdfbox.pdmodel.interactive.digitalsignature.PDSignature();
            signature.setFilter(org.apache.pdfbox.pdmodel.interactive.digitalsignature.PDSignature.FILTER_ADOBE_PPKLITE);
            signature.setSubFilter(org.apache.pdfbox.pdmodel.interactive.digitalsignature.PDSignature.SUBFILTER_ADBE_PKCS7_DETACHED);
            signature.setName(clip(enterpriseName, 120) + " (DEMO)");
            signature.setReason("Ký thử bằng chứng thư DEMO - không có giá trị pháp lý");
            signature.setLocation("Việt Nam");
            signature.setSignDate(GregorianCalendar.from(now.atZone(ZoneOffset.UTC)));
            options.setPreferredSignatureSize(16384);
            document.addSignature(signature, options);
            var external = document.saveIncrementalForExternalSigning(out);
            byte[] content = external.getContent().readAllBytes();
            var cms = new CMSSignedDataGenerator();
            var signedAttributes = new org.bouncycastle.asn1.ASN1EncodableVector();
            signedAttributes.add(new org.bouncycastle.asn1.cms.Attribute(org.bouncycastle.asn1.cms.CMSAttributes.signingTime,
                new org.bouncycastle.asn1.DERSet(new org.bouncycastle.asn1.cms.Time(Date.from(now)))));
            cms.addSignerInfoGenerator(new JcaSimpleSignerInfoGeneratorBuilder().setProvider(BouncyCastleProvider.PROVIDER_NAME)
                .setSignedAttributeGenerator(new DefaultSignedAttributeTableGenerator(new org.bouncycastle.asn1.cms.AttributeTable(signedAttributes)))
                .build("SHA256withECDSA", keys.getPrivate(), leaf));
            cms.addCertificates(new JcaCertStore(List.of(leaf, caCertificate)));
            external.setSignature(cms.generate(new CMSProcessableByteArray(content), false).getEncoded("DER"));
            return out.toByteArray();
        } catch (GeneralSecurityException | CMSException | java.io.IOException | org.bouncycastle.operator.OperatorCreationException error) {
            throw new IllegalStateException("Demo signing failed", error);
        }
    }

    /** DEMO certificate for a key held elsewhere (for example a local .p12 that stands in for a USB token). */
    public X509Certificate issue(String enterpriseName, String taxCode, PublicKey key, Instant notBefore, Instant notAfter) {
        try {
            X500Name subject = new X500NameBuilder(BCStyle.INSTANCE).addRDN(BCStyle.C, "VN").addRDN(BCStyle.O, DEMO_LABEL)
                .addRDN(BCStyle.CN, clip(enterpriseName, 120) + " (DEMO)").addRDN(BCStyle.UID, "MST:" + taxCode).build();
            var builder = new JcaX509v3CertificateBuilder(caCertificate, new BigInteger(63, new SecureRandom()).add(BigInteger.ONE),
                Date.from(notBefore), Date.from(notAfter), subject, key);
            var ext = new JcaX509ExtensionUtils();
            builder.addExtension(Extension.basicConstraints, true, new BasicConstraints(false));
            builder.addExtension(Extension.keyUsage, true, new KeyUsage(KeyUsage.digitalSignature | KeyUsage.nonRepudiation));
            builder.addExtension(Extension.authorityKeyIdentifier, false, ext.createAuthorityKeyIdentifier(caCertificate));
            return certificate(builder);
        } catch (GeneralSecurityException | org.bouncycastle.cert.CertIOException error) {
            throw new IllegalStateException("Demo certificate issuing failed", error);
        }
    }

    private X509Certificate certificate(X509v3CertificateBuilder builder) throws GeneralSecurityException {
        try {
            var signer = new JcaContentSignerBuilder("SHA256withECDSA").setProvider(BouncyCastleProvider.PROVIDER_NAME).build(caKeys.getPrivate());
            return new JcaX509CertificateConverter().setProvider(BouncyCastleProvider.PROVIDER_NAME).getCertificate(builder.build(signer));
        } catch (org.bouncycastle.operator.OperatorCreationException error) { throw new GeneralSecurityException(error); }
    }
    private static String clip(String value, int max) { return value == null ? "" : value.length() <= max ? value : value.substring(0, max); }
    static void provider() { if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) Security.addProvider(new BouncyCastleProvider()); }
}
