package vn.utbridora.auth.modules.internship.api;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class EvaluationCreateInputQaTest {

    private static final JsonMapper JSON =
            JsonMapper.builder().build();

    private static final UUID CASE_ID = UUID.fromString(
            "00000000-0000-4000-8000-000000000001");

    private static final UUID TEMPLATE_ID = UUID.fromString(
            "00000000-0000-4000-8000-000000000002");

    private static final long TEMPLATE_VERSION = 1L;
    private static final String EMOJI = "\uD83D\uDCC4";

    private static Map<String, Object> score(
            String code,
            String value,
            String comment,
            List<UUID> files) {

        var item = new LinkedHashMap<String, Object>();
        item.put("criterionCode", code);
        item.put("score", new BigDecimal(value));
        item.put("comment", comment);
        item.put("evidenceFileIds", files);
        return item;
    }

    private static Map<String, Object> request(
            List<Map<String, Object>> scores) {

        var fields = new LinkedHashMap<String, Object>();
        fields.put("caseId", CASE_ID.toString());
        fields.put("templateId", TEMPLATE_ID.toString());
        fields.put("templateVersion", TEMPLATE_VERSION);
        fields.put("scores", scores);
        return fields;
    }

    private static EvaluationDtos.EvaluationInput parse(
            List<Map<String, Object>> scores) {

        return EvaluationJson.create(
                JSON.writeValueAsString(request(scores)));
    }

    private static EvaluationDtos.Score acceptedScore(
            String code,
            String value,
            String comment,
            List<UUID> files) {

        var result = parse(
                List.of(score(code, value, comment, files)));

        assertAll(
                () -> assertEquals(CASE_ID, result.caseId()),
                () -> assertEquals(TEMPLATE_ID, result.templateId()),
                () -> assertEquals(
                        TEMPLATE_VERSION, result.templateVersion()),
                () -> assertEquals(1, result.scores().size())
        );

        var actual = result.scores().getFirst();

        assertAll(
                () -> assertEquals(code, actual.criterionCode()),
                () -> assertEquals(
                        new BigDecimal(value).setScale(2),
                        actual.score()),
                () -> assertEquals(comment, actual.comment()),
                () -> assertEquals(files, actual.evidenceFileIds())
        );

        return actual;
    }

    private static void assertRejected(
            List<Map<String, Object>> scores) {

        var error = assertThrows(
                OperationFailure.class,
                () -> parse(scores));

        assertAll(
                () -> assertEquals(400, error.status),
                () -> assertEquals(
                        "SCHEMA_VALIDATION", error.code)
        );
    }

    private static List<Map<String, Object>> scoreList(int count) {
        var scores = new ArrayList<Map<String, Object>>();

        for (int i = 1; i <= count; i++) {
            scores.add(score(
                    "C" + i, "3.25", null, List.of()));
        }

        return scores;
    }

    private static List<UUID> fileIds(int count) {
        return IntStream.rangeClosed(1, count)
                .mapToObj(i -> UUID.fromString(String.format(
                        "00000000-0000-4000-8000-%012d", i)))
                .toList();
    }

    // TC01
    @Test
    void acceptsMinimumScoreZero() {
        acceptedScore("A", "0", null, List.of());
    }

    // TC02
    @Test
    void acceptsMinimumPositiveScore() {
        acceptedScore("A", "0.01", null, List.of());
    }

    // TC03
    @Test
    void acceptsScoreJustBelowMaximum() {
        acceptedScore("A", "4.99", null, List.of());
    }

    // TC04
    @Test
    void acceptsMaximumScoreFive() {
        acceptedScore("A", "5", null, List.of());
    }

    // TC05
    @Test
    void normalizesTrailingDecimalZeroWithoutRounding() {
        var result = acceptedScore(
                "A", "1.230", null, List.of());

        assertEquals(new BigDecimal("1.23"), result.score());
        assertEquals(2, result.score().scale());
    }

    // TC06
    @Test
    void acceptsOneCharacterCriterionCode() {
        acceptedScore("A", "3.25", null, List.of());
    }

    // TC07
    @Test
    void accepts63CharacterCriterionCode() {
        acceptedScore(
                "A".repeat(63), "3.25", null, List.of());
    }

    // TC08
    @Test
    void accepts64CharacterCriterionCode() {
        acceptedScore(
                "A".repeat(64), "3.25", null, List.of());
    }

    // TC09
    @Test
    void rejects65CharacterCriterionCode() {
        assertRejected(List.of(score(
                "A".repeat(65), "3.25", null, List.of())));
    }

    // TC10
    @Test
    void accepts1999AsciiCommentCharacters() {
        acceptedScore(
                "A", "3.25", "A".repeat(1999), List.of());
    }

    // TC11
    @Test
    void accepts2000AsciiCommentCharacters() {
        acceptedScore(
                "A", "3.25", "A".repeat(2000), List.of());
    }

    // TC12
    @Test
    void rejects2001AsciiCommentCharacters() {
        assertRejected(List.of(score(
                "A", "3.25", "A".repeat(2001), List.of())));
    }

    // TC13
    @Test
    void accepts2000UnicodeCommentCodePoints() {
        var result = acceptedScore(
                "A", "3.25", EMOJI.repeat(2000), List.of());

        assertEquals(2000, result.comment().codePointCount(
                0, result.comment().length()));
    }

    // TC14
    @Test
    void rejects2001UnicodeCommentCodePoints() {
        assertRejected(List.of(score(
                "A", "3.25", EMOJI.repeat(2001), List.of())));
    }

    // TC15
    @Test
    void rejectsEmptyScores() {
        assertRejected(List.of());
    }

    // TC16
    @Test
    void accepts100ScoresAtParser() {
        var result = parse(scoreList(100));

        assertAll(
                () -> assertEquals(CASE_ID, result.caseId()),
                () -> assertEquals(TEMPLATE_ID, result.templateId()),
                () -> assertEquals(
                        TEMPLATE_VERSION, result.templateVersion()),
                () -> assertEquals(100, result.scores().size())
        );

        for (int i = 0; i < 100; i++) {
            var item = result.scores().get(i);
            assertEquals("C" + (i + 1), item.criterionCode());
            assertEquals(new BigDecimal("3.25"), item.score());
            assertNull(item.comment());
            assertTrue(item.evidenceFileIds().isEmpty());
        }
    }

    // TC17
    @Test
    void rejects101Scores() {
        assertRejected(scoreList(101));
    }

    // TC18
    @Test
    void accepts20DistinctEvidenceFileIds() {
        var files = fileIds(20);

        var result = acceptedScore(
                "A", "3.25", null, files);

        assertEquals(20, result.evidenceFileIds().size());
        assertEquals(files, result.evidenceFileIds());
    }

    // TC19
    @Test
    void rejects21EvidenceFileIds() {
        assertRejected(List.of(score(
                "A", "3.25", null, fileIds(21))));
    }

    // TC20
    @Test
    void rejectsDuplicateEvidenceFileIds() {
        UUID id = fileIds(1).getFirst();

        assertRejected(List.of(score(
                "A", "3.25", null, List.of(id, id))));
    }
}
