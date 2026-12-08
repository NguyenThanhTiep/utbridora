package vn.utbridora.auth.modules.cooperation.integration;

import java.io.*;
import java.text.Normalizer;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.apache.pdfbox.pdfwriter.compress.CompressParameters;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;

/**
 * One-page A4 attestation the enterprise signs with its own digital certificate. Text is Vietnamese with the embedded
 * Be Vietnam Pro font (SIL OFL). The attestation code is also written, uncompressed, into the document information
 * dictionary so a verifier can find it inside the signed byte range without extracting text.
 */
public final class AttestationPdf {
    public record Fields(String code, String enterpriseName, String taxCode, String schoolName, String verificationId,
                         String contactName, String contactEmail, Instant createdAt) {}
    /** Visible marker for MOCK signing; the real proof is always the embedded signature, never this box. */
    public record DemoStamp(Instant signedAt, String signerName, String taxCode) {}
    /** What the attestation is for; only the wording differs, the signed structure and checks are identical. */
    public enum Purpose {
        SCHOOL_VERIFICATION("Dùng cho hồ sơ xác minh doanh nghiệp theo trường trên nền tảng UT.Bridora",
            "Chỉ dùng cho hồ sơ xác minh này", "Không dùng lại cho hồ sơ hoặc trường khác", "Trường nhận hồ sơ", "Mã hồ sơ xác minh",
            "Công ty nêu trên xác nhận người làm hồ sơ được thay mặt công ty đăng ký và làm việc với nhà trường trên nền tảng "
                + "UT.Bridora, trong phạm vi hồ sơ xác minh có mã ở trên. Công ty chịu trách nhiệm về tính chính xác của thông tin đã khai."),
        ORGANIZATION_REGISTRATION("Dùng cho hồ sơ đăng ký tổ chức trên nền tảng UT.Bridora",
            "Chỉ dùng cho hồ sơ đăng ký này", "Không dùng lại cho hồ sơ khác", "Nơi nhận hồ sơ", "Mã hồ sơ đăng ký",
            "Công ty nêu trên xác nhận người làm hồ sơ được thay mặt công ty đăng ký tổ chức và làm đại diện của công ty trên nền tảng "
                + "UT.Bridora, trong phạm vi hồ sơ đăng ký có mã ở trên. Công ty chịu trách nhiệm về tính chính xác của thông tin đã khai.");
        private final String usage, scope, reuse, receiverLabel, idLabel, statement;
        Purpose(String usage, String scope, String reuse, String receiverLabel, String idLabel, String statement) {
            this.usage = usage; this.scope = scope; this.reuse = reuse; this.receiverLabel = receiverLabel; this.idLabel = idLabel;
            this.statement = statement;
        }
    }

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
    private static final float W = PDRectangle.A4.getWidth(), H = PDRectangle.A4.getHeight(), LEFT = 56, RIGHT = W - 56, WIDTH = RIGHT - LEFT;
    private static final float[] TEAL = {0.059f, 0.463f, 0.431f}, INK = {0.063f, 0.165f, 0.231f}, MUTED = {0.36f, 0.42f, 0.48f},
        RULE = {0.86f, 0.89f, 0.91f}, TINT = {0.902f, 0.957f, 0.945f}, RED = {0.70f, 0.16f, 0.12f}, RED_TINT = {0.996f, 0.945f, 0.937f}, WHITE = {1, 1, 1};
    private AttestationPdf() {}

    public static byte[] render(Fields f, DemoStamp demo) { return render(f, demo, Purpose.SCHOOL_VERIFICATION); }

    public static byte[] render(Fields f, DemoStamp demo, Purpose purpose) {
        try (var doc = new PDDocument(); var out = new ByteArrayOutputStream()) {
            var page = new PDPage(PDRectangle.A4); doc.addPage(page);
            PDType0Font regular = font(doc, "BeVietnamPro-Regular.ttf"), bold = font(doc, "BeVietnamPro-SemiBold.ttf");
            var info = new PDDocumentInformation();
            info.setTitle("Phiếu xác nhận đại diện doanh nghiệp - UT.Bridora"); info.setSubject(f.code());
            info.setKeywords("UTBridora-attestation " + f.code()); info.setCreator("UT.Bridora");
            info.setCustomMetadataValue("UTBridoraAttestationCode", f.code());
            info.setCreationDate(GregorianCalendar.from(f.createdAt().atZone(ZoneOffset.UTC)));
            doc.setDocumentInformation(info);
            try (var cs = new PDPageContentStream(doc, page)) {
                var p = new Painter(cs, regular, bold);
                p.fill(0, H - 72, W, 72, TEAL);
                p.text(bold, 20, LEFT, H - 44, "UT.Bridora", WHITE);
                p.textRight(regular, 9.5f, RIGHT, H - 41, "Nền tảng kết nối thực tập giữa nhà trường và doanh nghiệp", WHITE);
                float y = H - 72 - 44;
                p.text(bold, 17, LEFT, y, "PHIẾU XÁC NHẬN ĐẠI DIỆN DOANH NGHIỆP", INK);
                p.text(regular, 10, LEFT, y - 18, purpose.usage, MUTED);
                y -= 36;
                p.box(LEFT, y - 60, WIDTH, 60, TINT, TEAL, 1, false);
                p.text(bold, 8.5f, LEFT + 16, y - 20, "MÃ XÁC NHẬN", TEAL);
                p.text(bold, 21, LEFT + 16, y - 46, f.code(), INK);
                p.textRight(regular, 9, RIGHT - 16, y - 24, purpose.scope, MUTED);
                p.textRight(regular, 9, RIGHT - 16, y - 38, purpose.reuse, MUTED);
                y -= 88;
                p.text(bold, 9, LEFT, y, "THÔNG TIN DOANH NGHIỆP VÀ HỒ SƠ", TEAL);
                y -= 10;
                String[][] rows = {{"Doanh nghiệp", f.enterpriseName()}, {"Mã số thuế", f.taxCode()}, {purpose.receiverLabel, f.schoolName()},
                    {purpose.idLabel, f.verificationId()}, {"Người làm hồ sơ", f.contactName()}, {"Email liên hệ", f.contactEmail()},
                    {"Ngày tạo phiếu", TIME.format(f.createdAt()) + " (giờ Việt Nam)"}};
                for (int i = 0; i < rows.length; i++) {
                    boolean strong = i < 2;
                    List<String> lines = p.wrap(strong ? bold : regular, strong ? 11.5f : 10.5f, rows[i][1], WIDTH - 168);
                    float rowHeight = 12 + lines.size() * 15;
                    p.line(LEFT, y, RIGHT, y, RULE);
                    p.text(regular, 9.5f, LEFT, y - 17, rows[i][0], MUTED);
                    for (int k = 0; k < lines.size(); k++) p.text(strong ? bold : regular, strong ? 11.5f : 10.5f, LEFT + 168, y - 17 - k * 15, lines.get(k), INK);
                    y -= rowHeight;
                }
                p.line(LEFT, y, RIGHT, y, RULE);
                y -= 30;
                p.text(bold, 9, LEFT, y, "NỘI DUNG XÁC NHẬN", TEAL);
                y -= 18;
                for (String line : p.wrap(regular, 10.5f, purpose.statement, WIDTH)) { p.text(regular, 10.5f, LEFT, y, line, INK); y -= 15; }
                y -= 16;
                p.text(bold, 9, LEFT, y, "CHỮ KÝ SỐ CỦA DOANH NGHIỆP", TEAL);
                y -= 12;
                float boxHeight = 104, inner = LEFT + 16;
                if (demo == null) {
                    p.box(LEFT, y - boxHeight, WIDTH, boxHeight, null, MUTED, 0.8f, true);
                    float ty = y - 26;
                    for (String line : p.wrap(regular, 10, "Ký số vào tệp này bằng chứng thư số của doanh nghiệp (USB token hoặc ký số từ xa). "
                        + "Phiếu chỉ có giá trị khi chữ ký số hợp lệ và mã số thuế trong chứng thư trùng với mã số thuế ở trên.", WIDTH - 32)) {
                        p.text(regular, 10, inner, ty, line, MUTED); ty -= 15;
                    }
                    p.text(bold, 9.5f, inner, y - boxHeight + 16, "Hình đóng dấu trên trang không thay thế chữ ký số trong tệp.", MUTED);
                } else {
                    p.box(LEFT, y - boxHeight, WIDTH, boxHeight, RED_TINT, RED, 1.4f, false);
                    p.text(bold, 12.5f, inner, y - 26, "BẢN KÝ THỬ BẰNG CHỨNG THƯ DEMO", RED);
                    p.text(regular, 9.5f, inner, y - 44, "Không có giá trị pháp lý. Chỉ dùng để trình diễn khi không có USB token.", RED);
                    p.text(regular, 10, inner, y - 66, "Người ký: " + p.clip(regular, 10, demo.signerName() + " (DEMO)", WIDTH - 110), INK);
                    p.text(regular, 10, inner, y - 82, "Mã số thuế trong chứng thư: " + demo.taxCode() + "   ·   Ký lúc: " + TIME.format(demo.signedAt()), INK);
                }
                p.line(LEFT, 74, RIGHT, 74, RULE);
                p.textRight(bold, 8.5f, RIGHT, 30, "UT.Bridora · " + f.code(), TEAL);
            }
            doc.save(out, CompressParameters.NO_COMPRESSION);
            return out.toByteArray();
        } catch (IOException error) { throw new UncheckedIOException("Attestation rendering failed", error); }
    }

    private static PDType0Font font(PDDocument doc, String name) throws IOException {
        try (InputStream in = AttestationPdf.class.getResourceAsStream("/fonts/attestation/" + name)) {
            if (in == null) throw new IOException("Missing font " + name);
            return PDType0Font.load(doc, in, true);
        }
    }

    private record Painter(PDPageContentStream cs, PDType0Font regular, PDType0Font bold) {
        void text(PDType0Font font, float size, float x, float y, String value, float[] color) throws IOException {
            cs.beginText(); cs.setFont(font, size); cs.setNonStrokingColor(color[0], color[1], color[2]);
            cs.newLineAtOffset(x, y); cs.showText(safe(font, value)); cs.endText();
        }
        void textRight(PDType0Font font, float size, float right, float y, String value, float[] color) throws IOException {
            String s = safe(font, value); text(font, size, right - width(font, size, s), y, s, color);
        }
        void fill(float x, float y, float w, float h, float[] color) throws IOException {
            cs.setNonStrokingColor(color[0], color[1], color[2]); cs.addRect(x, y, w, h); cs.fill();
        }
        void box(float x, float y, float w, float h, float[] fill, float[] stroke, float lineWidth, boolean dashed) throws IOException {
            if (fill != null) fill(x, y, w, h, fill);
            cs.setStrokingColor(stroke[0], stroke[1], stroke[2]); cs.setLineWidth(lineWidth);
            cs.setLineDashPattern(dashed ? new float[] {4, 3} : new float[0], 0);
            cs.addRect(x, y, w, h); cs.stroke(); cs.setLineDashPattern(new float[0], 0);
        }
        void line(float x1, float y1, float x2, float y2, float[] color) throws IOException {
            cs.setStrokingColor(color[0], color[1], color[2]); cs.setLineWidth(0.7f); cs.moveTo(x1, y1); cs.lineTo(x2, y2); cs.stroke();
        }
        List<String> wrap(PDType0Font font, float size, String value, float max) throws IOException {
            List<String> lines = new ArrayList<>(); StringBuilder line = new StringBuilder();
            for (String word : safe(font, value).split("\\s+")) {
                String next = line.isEmpty() ? word : line + " " + word;
                if (width(font, size, next) <= max) { line.setLength(0); line.append(next); continue; }
                if (!line.isEmpty()) lines.add(line.toString());
                line.setLength(0); line.append(clip(font, size, word, max));
            }
            if (!line.isEmpty() || lines.isEmpty()) lines.add(line.toString());
            return lines;
        }
        String clip(PDType0Font font, float size, String value, float max) throws IOException {
            String s = safe(font, value);
            while (s.length() > 1 && width(font, size, s) > max) s = s.substring(0, s.length() - 1);
            return s;
        }
        static float width(PDType0Font font, float size, String value) throws IOException { return font.getStringWidth(value) / 1000 * size; }
        /** NFC text; characters the font cannot draw become '?' instead of failing the whole document. */
        static String safe(PDType0Font font, String value) {
            String text = Normalizer.normalize(value == null ? "" : value, Normalizer.Form.NFC).replaceAll("\\s+", " ").strip();
            StringBuilder out = new StringBuilder();
            text.codePoints().forEach(cp -> {
                String ch = new String(Character.toChars(cp));
                try { font.encode(ch); out.append(ch); } catch (IOException | IllegalArgumentException missing) { out.append('?'); }
            });
            return out.toString();
        }
    }
}
