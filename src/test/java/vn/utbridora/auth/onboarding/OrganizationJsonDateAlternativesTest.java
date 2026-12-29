package vn.utbridora.auth.onboarding;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tools.jackson.databind.JsonNode;
import static org.junit.jupiter.api.Assertions.*;

class OrganizationJsonDateAlternativesTest {
    @ParameterizedTest
    @CsvSource({"oneOf,date", "anyOf,date-time", "oneOf,date-time"})
    void invalidDateCanFallThroughToTheValidConstantAlternative(String combination, String format) {
        assertDoesNotThrow(() -> OrganizationJson.validate(value("TBD"), alternative(combination, format)));
    }

    @ParameterizedTest
    @CsvSource({"anyOf,date,2024-02-29", "oneOf,date,2024-02-29",
        "anyOf,date-time,2026-06-01T12:30:00Z", "oneOf,date-time,2026-06-01T12:30:00Z"})
    void validDateAndDateTimeBranchesStillMatch(String combination, String format, String text) {
        assertDoesNotThrow(() -> OrganizationJson.validate(value(text), alternative(combination, format)));
    }

    @ParameterizedTest
    @CsvSource({"anyOf,date", "oneOf,date", "anyOf,date-time", "oneOf,date-time"})
    void rejectsWhenNeitherDateNorConstantMatches(String combination, String format) {
        assertThrowsExactly(IllegalArgumentException.class,
            () -> OrganizationJson.validate(value("not-a-date"), alternative(combination, format)));
    }

    @ParameterizedTest
    @CsvSource({"date,2025-02-29", "date-time,2026-06-01T25:30:00Z"})
    void directInvalidFormatsUseTheSchemaValidationFailureType(String format, String text) {
        var schema = OrganizationJson.JSON.readTree("{\"type\":\"string\",\"format\":\"" + format + "\"}");
        assertThrowsExactly(IllegalArgumentException.class, () -> OrganizationJson.validate(value(text), schema));
    }

    @Test void oneOfStillRejectsValuesMatchingTwoValidBranches() {
        var schema = OrganizationJson.JSON.readTree("""
            {"oneOf":[{"type":"string","format":"date"},{"type":"string"}]}
            """);
        assertThrowsExactly(IllegalArgumentException.class, () -> OrganizationJson.validate(value("2024-02-29"), schema));
    }

    private static JsonNode alternative(String combination, String format) {
        return OrganizationJson.JSON.readTree("""
            {"%s":[{"type":"string","format":"%s"},{"type":"string","const":"TBD"}]}
            """.formatted(combination, format));
    }

    private static JsonNode value(String text) { return OrganizationJson.JSON.getNodeFactory().stringNode(text); }
}
