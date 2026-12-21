package vn.utbridora.auth.modules.cooperation.ai;

import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import static org.junit.jupiter.api.Assertions.*;

class DemandDraftFactsTest {
    static final String EXAMPLE="Công ty cần tuyển 20 sinh viên thực tập Backend Java trong 12 tuần tại TP.HCM, yêu cầu Spring Boot, MySQL, ưu tiên Docker, hỗ trợ 3 triệu đồng mỗi tháng.";
    static DemandDraftAccess.Snapshot catalog() {return new DemandDraftAccess.Snapshot("synthetic-user","context",List.of(
        new DemandDraftAccess.Choice("SPRING_BOOT","Spring Boot"),new DemandDraftAccess.Choice("MYSQL","MySQL"),new DemandDraftAccess.Choice("DOCKER","Docker")),List.of(new DemandDraftAccess.Choice("IT","Công nghệ thông tin")),true);}
    @Test void approvedExamplePreservesAllExplicitFactsWithoutInventingDatesOrCodes() {
        var r=DemandDraftFacts.extract(EXAMPLE,catalog());assertAll(()->assertEquals("20",r.fields().get("quantity")),
            ()->assertEquals(12,r.durationWeeks()),()->assertEquals(0,new BigDecimal("3000000").compareTo(r.supportVndPerMonth())),
            ()->assertEquals("TP.HCM",r.fields().get("location")),()->assertEquals(EXAMPLE,r.fields().get("description")),
            ()->assertTrue(r.fields().get("benefits").contains("3.000.000")),
            ()->assertEquals(List.of("SPRING_BOOT","MYSQL"),r.required().stream().map(x->x.skillCode()).toList()),
            ()->assertEquals(List.of("DOCKER"),r.preferred().stream().map(x->x.skillCode()).toList()),
            ()->assertEquals(List.of(),r.majorCodes()),()->assertFalse(r.fields().containsKey("startDate")),
            ()->assertFalse(r.fields().containsKey("endDate")),()->assertFalse(r.fields().containsKey("deadline")));
    }
    @ParameterizedTest @ValueSource(strings={"20 hoặc 30 sinh viên","20 sinh viên, hoặc 30 sinh viên","20-30 sinh viên"})
    void quantityConflictMustBeChosen(String input) {var r=DemandDraftFacts.extract(input,catalog());assertFalse(r.fields().containsKey("quantity"));assertFalse(r.conflicts().isEmpty());}
    @ParameterizedTest @ValueSource(strings={"3 triệu đồng mỗi tháng","3.000.000 VND/tháng","3000000 đồng/tháng","3000 nghìn mỗi tháng"})
    void equivalentMoneyIsExact(String input) {assertEquals(0,new BigDecimal("3000000").compareTo(DemandDraftFacts.extract(input,catalog()).supportVndPerMonth()));}
    @Test void missingFactsStayUnknown() {var r=DemandDraftFacts.extract("Cần tìm thực tập sinh",catalog());assertNull(r.durationWeeks());assertNull(r.supportVndPerMonth());assertFalse(r.fields().containsKey("quantity"));assertTrue(r.missing().contains("deadline"));}
    @Test void onlyExplicitValidDatesAreProposed() {var r=DemandDraftFacts.extract("bắt đầu 31/12/2026, kết thúc 01/02/2027",catalog());assertEquals("2026-12-31",r.fields().get("startDate"));assertEquals("2027-02-01",r.fields().get("endDate"));}
    @Test void invalidDatesAreFlagged() {var r=DemandDraftFacts.extract("bắt đầu 31/02/2027",catalog());assertFalse(r.fields().containsKey("startDate"));assertFalse(r.conflicts().isEmpty());}
    @Test void reverseDateRangeIsNeverApplied() {var r=DemandDraftFacts.extract("bắt đầu 10/02/2027, kết thúc 01/02/2027",catalog());assertFalse(r.fields().containsKey("startDate"));assertFalse(r.fields().containsKey("endDate"));}
    @Test void moneyConflictDoesNotChooseOne() {var r=DemandDraftFacts.extract("3 triệu mỗi tháng hoặc 5 triệu mỗi tháng",catalog());assertNull(r.supportVndPerMonth());assertFalse(r.fields().containsKey("benefits"));assertFalse(r.conflicts().isEmpty());}
    @Test void skillMentionedInBothGroupsNeedsChoice() {var r=DemandDraftFacts.extract("yêu cầu Docker, ưu tiên Docker",catalog());assertTrue(r.required().isEmpty());assertTrue(r.preferred().isEmpty());assertFalse(r.conflicts().isEmpty());}
    @Test void unknownSkillDoesNotInventCode() {var r=DemandDraftFacts.extract("yêu cầu Unknown Framework",catalog());assertTrue(r.required().isEmpty());assertTrue(r.preferred().isEmpty());}
    @Test void unknownMajorDoesNotInventCode() {assertTrue(DemandDraftFacts.extract("ngành Mã tự tạo XYZ",catalog()).majorCodes().isEmpty());}
    @Test void knownMajorUsesOwnerCode() {assertEquals(List.of("IT"),DemandDraftFacts.extract("ngành Công nghệ thông tin",catalog()).majorCodes());}
    @Test void partialCatalogIsExplicit() {var c=catalog();var r=DemandDraftFacts.extract(EXAMPLE,new DemandDraftAccess.Snapshot(c.actor(),c.contextVersion(),c.skills(),c.majors(),false));assertTrue(r.notices().stream().anyMatch(n->n.contains("1.000")));}
    @Test void contactDataIsNotInProviderExcerpt() {String redacted=DemandDraftFacts.redact("liên hệ: Synthetic Person, synthetic@example.test; 0901234567; https://example.test/private");assertFalse(redacted.contains("example.test"));assertFalse(redacted.contains("0901234567"));assertFalse(redacted.contains("Synthetic Person"));}
    // G3A.2 explicitly keeps source ranges as prose without selecting a fixed monthly amount.
    @Test void alternativeMoneyWithoutRepeatedUnitKeepsRangeAndNeedsReview(){var r=DemandDraftFacts.extract("hỗ trợ 3 hoặc 5 triệu đồng mỗi tháng",catalog());assertNull(r.supportVndPerMonth());assertTrue(r.fields().get("benefits").contains("3 hoặc 5 triệu"));assertFalse(r.conflicts().isEmpty());}
    @Test void alternativeSkillsMustNotBecomeTwoMandatoryRequirements(){var r=DemandDraftFacts.extract("yêu cầu Spring Boot hoặc MySQL",catalog());assertTrue(r.required().isEmpty());assertFalse(r.conflicts().isEmpty());}
    @Test void additionalBenefitsAreKeptInTheBenefitsField(){var r=DemandDraftFacts.extract("hỗ trợ 3 triệu đồng mỗi tháng và ăn trưa miễn phí",catalog());assertTrue(r.fields().get("benefits").contains("ăn trưa miễn phí"));}
    @Test void monetaryFormattingNeverRoundsAnExplicitFraction(){var r=DemandDraftFacts.extract("hỗ trợ 3,5 đồng mỗi tháng",catalog());assertTrue(r.fields().get("benefits").contains("3,5 VND/tháng"));assertEquals(0,new BigDecimal("3.5").compareTo(r.supportVndPerMonth()));}
}
