package vn.utbridora.auth.modules.cooperation.integration;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.qrcode.QRCodeWriter;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.util.Map;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class CitizenCardQrTest {
    // Synthetic card data in the QR layout of a chip-based citizen card; not a real person.
    static final String MALE_2003 = "079203012345|024123456|NGUYỄN VĂN AN|15032003|Nam|12 Đường Mẫu, Phường 1, TP. Hồ Chí Minh|01052021";

    @Test void parsesTheCardFields() {
        var card = CitizenCardQr.parse(MALE_2003);
        assertEquals("079203012345", card.number());
        assertEquals("024123456", card.oldNumber());
        assertEquals("NGUYỄN VĂN AN", card.name());
        assertEquals(LocalDate.of(2003, 3, 15), card.birthDate());
        assertEquals("12 Đường Mẫu, Phường 1, TP. Hồ Chí Minh", card.address());
        assertEquals(LocalDate.of(2021, 5, 1), card.issuedOn());
        assertTrue(CitizenCardQr.numberMatches(card));
        assertNull(CitizenCardQr.parse("079203012345||NGUYỄN VĂN AN|15032003|Nam| |01052021").oldNumber(), "no old number");
    }
    @Test void theNumberMustAgreeWithBirthYearAndGender() {
        assertTrue(CitizenCardQr.numberMatches(CitizenCardQr.parse("079303012345||TRẦN THỊ BÌNH|15032003|Nữ|x|01052021")));
        assertTrue(CitizenCardQr.numberMatches(CitizenCardQr.parse("001085012345||LÊ VĂN CƯỜNG|02021985|Nam|x|01052021")));
        assertFalse(CitizenCardQr.numberMatches(CitizenCardQr.parse("079203012345||NGUYỄN VĂN AN|15031999|Nam|x|01052021")), "century digit says 2000s");
        assertFalse(CitizenCardQr.numberMatches(CitizenCardQr.parse("079203012345||NGUYỄN VĂN AN|15032004|Nam|x|01052021")), "year digits say 03");
        assertFalse(CitizenCardQr.numberMatches(CitizenCardQr.parse("079203012345||NGUYỄN THỊ AN|15032003|Nữ|x|01052021")), "even digit is male");
        assertFalse(CitizenCardQr.numberMatches(CitizenCardQr.parse("099203012345||NGUYỄN VĂN AN|15032003|Nam|x|01052021")), "no province 099");
    }
    @Test void rejectsTextThatIsNotACardQr() {
        assertNull(CitizenCardQr.parse(null));
        assertNull(CitizenCardQr.parse("https://example.test/khong-phai-cccd"));
        assertNull(CitizenCardQr.parse("07920301234|x|NGUYỄN VĂN AN|15032003|Nam|x|01052021"), "11 digits");
        assertNull(CitizenCardQr.parse("079203012345|x|NGUYỄN VĂN AN|31022003|Nam|x|01052021"), "no 31 February");
        assertNull(CitizenCardQr.parse("079203012345|x| |15032003|Nam|x|01052021"), "empty name");
    }
    @Test void namesMatchWithoutAccentsCaseOrExtraSpaces() {
        assertTrue(CitizenCardQr.sameName("NGUYỄN VĂN AN", "Nguyen  van an"));
        assertTrue(CitizenCardQr.sameName("ĐẶNG THỊ HOA", "Đặng Thị Hoa"));
        assertFalse(CitizenCardQr.sameName("NGUYỄN VĂN AN", "Nguyễn Văn Bình"));
        assertFalse(CitizenCardQr.sameName("NGUYỄN VĂN AN", null));
    }
    @Test void readsTheQrFromAPhotoOfTheCard() throws Exception {
        assertEquals(MALE_2003, CitizenCardQr.read(card(MALE_2003, 1600, 1000, 150)));
        assertEquals(MALE_2003, CitizenCardQr.read(card(MALE_2003, 3200, 2000, 220)), "large photo is reduced first");
    }
    @Test void anImageWithoutQrOrNotAnImageReadsNothing() throws Exception {
        var blank = new BufferedImage(800, 500, BufferedImage.TYPE_INT_RGB);
        var out = new ByteArrayOutputStream();
        ImageIO.write(blank, "png", out);
        assertNull(CitizenCardQr.read(out.toByteArray()));
        assertNull(CitizenCardQr.read("not an image".getBytes()));
        assertTrue(CitizenCardQr.isImage(out.toByteArray()), "a back side has no QR but is still a picture");
        assertFalse(CitizenCardQr.isImage("not an image".getBytes()));
        assertFalse(CitizenCardQr.isImage(null));
    }

    /** A light card with the QR in its top-right corner, as on the front of a chip-based citizen card. */
    static byte[] card(String text, int width, int height, int qrSide) throws Exception {
        var matrix = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, qrSide, qrSide, Map.of(EncodeHintType.CHARACTER_SET, "UTF-8", EncodeHintType.MARGIN, 1));
        var image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        var g = image.createGraphics();
        g.setColor(new Color(0xE9F2F7)); g.fillRect(0, 0, width, height);
        g.setColor(new Color(0x8AA6B8)); g.fillRect(width / 12, height / 4, width / 4, height / 2);
        g.dispose();
        int left = width - qrSide - width / 20, top = height / 12;
        for (int y = 0; y < matrix.getHeight(); y++) for (int x = 0; x < matrix.getWidth(); x++)
            image.setRGB(left + x, top + y, matrix.get(x, y) ? 0x000000 : 0xFFFFFF);
        var out = new ByteArrayOutputStream();
        ImageIO.write(image, "jpg", out);
        return out.toByteArray();
    }
}
