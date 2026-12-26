package vn.utbridora.auth.modules.cooperation.application;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.cooperation.api.EkycView;
import vn.utbridora.auth.modules.cooperation.integration.CitizenCardQr;
import static org.junit.jupiter.api.Assertions.*;

class EkycServiceTest {
    static final Instant now = Instant.parse("2026-12-22T03:00:00Z");
    static final CitizenCardQr.Card card = CitizenCardQr.parse("079203012345|024123456|NGUYỄN VĂN AN|15032003|Nam|x|01052021");

    static EkycView check(CitizenCardQr.Card card, String contact, boolean blinked, boolean turned, boolean faceFound, Double distance) {
        var stored = EkycService.evaluate(card, true, contact, 1, new EkycService.Submission(true, blinked, turned, true, faceFound, distance), now);
        return EkycService.view("6f5865fd-0000-4000-8000-000000000020", stored);
    }
    static String state(EkycView view, String key) {
        return view.checks().stream().filter(c -> c.key().equals(key)).findFirst().orElseThrow().state();
    }

    @Test void theRightPersonPassesFiveChecksAndKeepsOnlyTheLastFourDigits() {
        var view = check(card, "Nguyễn Văn An", true, true, true, 0.35);
        assertEquals("VERIFIED", view.status());
        assertEquals("DEMO", view.mode());
        assertEquals(List.of("CARD_READ", "BACK_SIDE", "CARD_NUMBER", "NAME_MATCH", "LIVENESS", "FACE_MATCH"), view.checks().stream().map(EkycView.Check::key).toList());
        assertTrue(view.checks().stream().allMatch(EkycView.Check::passed));
        assertEquals("2345", view.cardLast4());
        assertEquals("2003-03-15", view.birthDate());
        assertEquals(65, view.faceSimilarity());
        assertEquals(1, view.reasons().size(), "only the DEMO note");
        assertTrue(view.reasons().getFirst().startsWith("Chế độ DEMO"));
    }
    @Test void anUnreadableCardLeavesTheCardChecksUnknown() {
        var view = check(null, "Nguyễn Văn An", true, true, true, 0.35);
        assertEquals("FAILED", view.status());
        assertEquals("FAIL", state(view, "CARD_READ"));
        assertEquals("UNKNOWN", state(view, "CARD_NUMBER"));
        assertEquals("UNKNOWN", state(view, "NAME_MATCH"));
        assertNull(view.fullName());
        assertTrue(view.reasons().getFirst().startsWith("Ảnh CCCD không đọc được mã QR"));
    }
    @Test void anotherPersonsCardIsCaughtByTheName() {
        var view = check(card, "Trần Thị Bình", true, true, true, 0.35);
        assertEquals("FAILED", view.status());
        assertEquals("FAIL", state(view, "NAME_MATCH"));
        assertEquals("Họ tên trên CCCD là NGUYỄN VĂN AN, khác người liên hệ đã khai trong hồ sơ.", view.reasons().getFirst());
    }
    @Test void livenessNeedsBothTheBlinkAndTheTurn() {
        assertEquals("FAIL", state(check(card, "Nguyễn Văn An", true, false, true, 0.35), "LIVENESS"));
        assertEquals("FAIL", state(check(card, "Nguyễn Văn An", false, true, true, 0.35), "LIVENESS"));
    }
    @Test void aDifferentFaceOrNoFaceOnTheCardFailsTheFaceCheck() {
        var different = check(card, "Nguyễn Văn An", true, true, true, 0.7);
        assertEquals("FAIL", state(different, "FACE_MATCH"));
        assertEquals("Điểm giống khuôn mặt là 30/100, thấp hơn mức đạt 50.", different.reasons().getFirst());
        // Another person's face against the card holder's portrait in a local test: under face-api's default 0.6, over 0.5.
        assertEquals("FAIL", state(check(card, "Nguyễn Văn An", true, true, true, 0.5554), "FACE_MATCH"));
        assertEquals("PASS", state(check(card, "Nguyễn Văn An", true, true, true, 0.4235), "FACE_MATCH"), "the card holder in the same test");
        assertEquals("PASS", state(check(card, "Nguyễn Văn An", true, true, true, 0.5), "FACE_MATCH"), "the limit itself passes");
        var missing = check(card, "Nguyễn Văn An", true, true, false, 0.2);
        assertEquals("Không tìm thấy khuôn mặt trên ảnh CCCD", missing.checks().getLast().label());
        assertNull(missing.faceSimilarity(), "a distance without a card face is ignored");
        var noLiveFace = check(card, "Nguyễn Văn An", true, true, true, null);
        assertEquals("Chưa chụp được khuôn mặt trước camera", noLiveFace.checks().getLast().label());
        assertTrue(noLiveFace.reasons().stream().noneMatch(reason -> reason.contains("null")));
    }
    @Test void aMissingBackSideAndAMissingNodBothFail() {
        var stored = EkycService.evaluate(card, false, "Nguyễn Văn An", 1, new EkycService.Submission(true, true, true, false, true, 0.3), now);
        var view = EkycService.view("6f5865fd-0000-4000-8000-000000000021", stored);
        assertEquals("FAILED", view.status());
        assertEquals("FAIL", state(view, "BACK_SIDE"));
        assertEquals("FAIL", state(view, "LIVENESS"));
        assertEquals("Thiếu ảnh mặt sau CCCD, hoặc ảnh mặt sau trùng ảnh mặt trước.", view.reasons().getFirst());
    }
    @Test void theQuickCardCheckSaysWhetherTheQrWasReadAndWhoseCardItIs() {
        var fields = new EkycService.CardFields("079203012345", "024123456", "NGUYỄN VĂN AN", "2003-03-15", "Nam", "x", "2021-05-01");
        assertEquals(new EkycService.CardCheck(true, "2345", true, true, fields), EkycService.cardCheck(card, "Nguyen Van An"));
        assertEquals(new EkycService.CardCheck(true, "2345", true, false, fields), EkycService.cardCheck(card, "Trần Thị Bình"));
        assertEquals(new EkycService.CardCheck(false, null, false, false, null), EkycService.cardCheck(null, "Nguyễn Văn An"));
    }
    @Test void aDisabledDemoAcceptsNothing() {
        var service = new EkycService(null, null, false, java.time.Clock.systemUTC());
        var failure = assertThrows(vn.utbridora.auth.operations.OperationFailure.class, () -> service.submit(null, "org", "id", new EkycService.Image(new byte[1], "image/jpeg"), null,
            new EkycService.Submission(true, true, true, true, true, 0.3)));
        assertEquals("RESOURCE_NOT_FOUND", failure.code);
        var quick = assertThrows(vn.utbridora.auth.operations.OperationFailure.class,
            () -> service.checkCard(null, "org", "id", new EkycService.Image(new byte[1], "image/jpeg"), true));
        assertEquals("RESOURCE_NOT_FOUND", quick.code);
    }
}
