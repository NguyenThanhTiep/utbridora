package vn.utbridora.auth.modules.cooperation.integration;

import com.google.zxing.*;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;
import java.awt.Image;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.*;
import javax.imageio.ImageIO;

/**
 * Reads the QR printed on a chip-based Vietnamese citizen card: "number|old number|full name|ddMMyyyy|gender|address|ddMMyyyy".
 * The QR carries no signature, so it only repeats what is printed on the card; it never proves the card is genuine.
 */
public final class CitizenCardQr {
    /** oldNumber: the 9-digit identity card number it replaced, often empty; address: the permanent residence. */
    public record Card(String number, String oldNumber, String name, LocalDate birthDate, String gender, String address, LocalDate issuedOn) {}
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("ddMMuuuu").withResolverStyle(ResolverStyle.STRICT);
    private static final int MAX_PIXELS = 40_000_000, MAX_SIDE = 2400;
    private static final Map<DecodeHintType, Object> HINTS = Map.of(DecodeHintType.POSSIBLE_FORMATS, List.of(BarcodeFormat.QR_CODE),
        DecodeHintType.TRY_HARDER, Boolean.TRUE, DecodeHintType.CHARACTER_SET, "UTF-8");
    private CitizenCardQr() {}

    /** The QR text, or null when the image is unreadable, too large or holds no QR. */
    public static String read(byte[] image) {
        BufferedImage picture = load(image);
        if (picture == null) return null;
        // The QR sits in the card's top-right corner and is small in a phone photo: try the whole picture, then that corner.
        int w = picture.getWidth(), h = picture.getHeight();
        for (BufferedImage candidate : List.of(scaled(picture, MAX_SIDE), scaled(picture.getSubimage(w / 2, 0, w - w / 2, Math.max(1, h * 3 / 5)), MAX_SIDE))) {
            String text = decode(candidate);
            if (text != null) return text;
        }
        return null;
    }

    /** A readable picture of a sensible size, such as the back of the card. */
    public static boolean isImage(byte[] image) {
        var picture = image == null ? null : load(image);
        return picture != null && Math.min(picture.getWidth(), picture.getHeight()) >= 32;
    }

    private static BufferedImage load(byte[] image) {
        try (var in = ImageIO.createImageInputStream(new ByteArrayInputStream(image))) {
            var readers = in == null ? null : ImageIO.getImageReaders(in);
            if (readers == null || !readers.hasNext()) return null;
            var reader = readers.next();
            try {
                reader.setInput(in, true, true);
                // Size is read from the header first, so a decompression bomb is refused before any pixel is decoded.
                if ((long) reader.getWidth(0) * reader.getHeight(0) > MAX_PIXELS) return null;
                return reader.read(0);
            } finally { reader.dispose(); }
        } catch (IOException | RuntimeException unreadable) { return null; }
    }

    /** The card fields, or null when the text is not a citizen card QR. */
    public static Card parse(String text) {
        if (text == null) return null;
        String[] parts = text.strip().split("\\|", -1);
        if (parts.length < 6) return null;
        String number = parts[0].strip(), name = parts[2].strip().replaceAll("\\s+", " ");
        LocalDate birth = date(parts[3]);
        if (!number.matches("\\d{12}") || name.isEmpty() || birth == null) return null;
        return new Card(number, blankToNull(parts[1]), name, birth, parts[4].strip(), blankToNull(parts[5]), parts.length > 6 ? date(parts[6]) : null);
    }

    /**
     * The 12-digit number encodes the birth province (3 digits), the century and gender (1 digit: 0/1 for 1900-1999,
     * 2/3 for 2000-2099 and so on, even for male) and the last two digits of the birth year.
     */
    public static boolean numberMatches(Card card) {
        String number = card.number();
        int province = Integer.parseInt(number.substring(0, 3)), code = number.charAt(3) - '0', year = card.birthDate().getYear();
        if (province < 1 || province > 96 || code == 8 || code == 9) return false;
        if (1900 + 100 * (code / 2) != year / 100 * 100 || Integer.parseInt(number.substring(4, 6)) != year % 100) return false;
        String gender = fold(card.gender());
        return gender.equals("NAM") ? code % 2 == 0 : gender.equals("NU") ? code % 2 == 1 : false;
    }

    /** Same person's name: accents, case and spacing ignored. */
    public static boolean sameName(String a, String b) {
        return a != null && b != null && !fold(a).isEmpty() && fold(a).equals(fold(b));
    }

    static String fold(String value) {
        if (value == null) return "";
        String plain = Normalizer.normalize(value.replace('đ', 'd').replace('Đ', 'D'), Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return plain.toUpperCase(Locale.ROOT).strip().replaceAll("\\s+", " ");
    }

    private static String blankToNull(String value) {
        String text = value.strip().replaceAll("\\s+", " ");
        return text.isEmpty() ? null : text;
    }

    private static LocalDate date(String value) {
        try { return LocalDate.parse(value.strip(), DAY); } catch (RuntimeException invalid) { return null; }
    }

    private static String decode(BufferedImage image) {
        int w = image.getWidth(), h = image.getHeight();
        int[] pixels = image.getRGB(0, 0, w, h, null, 0, w);
        var source = new RGBLuminanceSource(w, h, pixels);
        for (Binarizer binarizer : List.of(new HybridBinarizer(source), new GlobalHistogramBinarizer(source))) {
            try { return new MultiFormatReader().decode(new BinaryBitmap(binarizer), HINTS).getText(); }
            catch (NotFoundException missing) { /* Try the next binarizer or crop. */ }
        }
        return null;
    }

    private static BufferedImage scaled(BufferedImage image, int maxSide) {
        int w = image.getWidth(), h = image.getHeight(), side = Math.max(w, h);
        // Small crops are enlarged so the QR modules span enough pixels; large photos are reduced to keep decoding fast.
        double factor = side > maxSide ? (double) maxSide / side : side < maxSide / 2 ? 2.0 : 1.0;
        if (factor == 1.0) return image;
        int sw = Math.max(1, (int) Math.round(w * factor)), sh = Math.max(1, (int) Math.round(h * factor));
        var out = new BufferedImage(sw, sh, BufferedImage.TYPE_INT_RGB);
        var graphics = out.createGraphics();
        try { graphics.drawImage(image.getScaledInstance(sw, sh, Image.SCALE_SMOOTH), 0, 0, null); } finally { graphics.dispose(); }
        return out;
    }
}
