package vn.utbridora.auth.modules.internship.api;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.util.LinkedMultiValueMap;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class Week3RequestValuesQaTest {

    private static final String VALID_UUID = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

    @Test
    void identifierAndKeyParseValidUuidAndDifferentiateErrorCodesOnInvalidInput() {
        assertEquals(UUID.fromString(VALID_UUID), Week3RequestValues.identifier(VALID_UUID));
        assertEquals(UUID.fromString(VALID_UUID), Week3RequestValues.key(VALID_UUID));

        OperationFailure idErr = assertThrows(OperationFailure.class, () -> Week3RequestValues.identifier("not-a-uuid"));
        assertEquals(400, idErr.status);
        assertEquals("SCHEMA_VALIDATION", idErr.code);

        OperationFailure nullIdErr = assertThrows(OperationFailure.class, () -> Week3RequestValues.identifier(null));
        assertEquals(400, nullIdErr.status);
        assertEquals("SCHEMA_VALIDATION", nullIdErr.code);

        OperationFailure keyErr = assertThrows(OperationFailure.class, () -> Week3RequestValues.key("not-a-uuid"));
        assertEquals(400, keyErr.status);
        assertEquals("INVALID_REQUEST", keyErr.code);

        OperationFailure nullKeyErr = assertThrows(OperationFailure.class, () -> Week3RequestValues.key(null));
        assertEquals(400, nullKeyErr.status);
        assertEquals("INVALID_REQUEST", nullKeyErr.code);
    }

    @Test
    void uniqueReturnsImmutableMapForSingleNonNullQueryValues() {
        var query = new LinkedMultiValueMap<String, String>();
        query.add("page", "0");
        query.add("size", "25");
        query.add("filter", "");

        Map<String, String> unique = Week3RequestValues.unique(query);
        assertEquals(Map.of("page", "0", "size", "25", "filter", ""), unique);
        assertThrows(UnsupportedOperationException.class, () -> unique.put("extra", "1"));
    }

    @Test
    void uniqueRejectsDuplicateEmptyNullListAndNullElementParameters() {
        var duplicate = new LinkedMultiValueMap<String, String>();
        duplicate.add("page", "0");
        duplicate.add("page", "1");
        OperationFailure dupErr = assertThrows(OperationFailure.class, () -> Week3RequestValues.unique(duplicate));
        assertEquals(400, dupErr.status);
        assertEquals("SCHEMA_VALIDATION", dupErr.code);

        var emptyList = new LinkedMultiValueMap<String, String>();
        emptyList.put("page", List.of());
        OperationFailure emptyErr = assertThrows(OperationFailure.class, () -> Week3RequestValues.unique(emptyList));
        assertEquals(400, emptyErr.status);
        assertEquals("SCHEMA_VALIDATION", emptyErr.code);

        var nullList = new LinkedMultiValueMap<String, String>();
        nullList.put("page", null);
        OperationFailure nullListErr = assertThrows(OperationFailure.class, () -> Week3RequestValues.unique(nullList));
        assertEquals(400, nullListErr.status);
        assertEquals("SCHEMA_VALIDATION", nullListErr.code);

        var nullElem = new LinkedMultiValueMap<String, String>();
        nullElem.put("page", Collections.singletonList(null));
        OperationFailure nullElemErr = assertThrows(OperationFailure.class, () -> Week3RequestValues.unique(nullElem));
        assertEquals(400, nullElemErr.status);
        assertEquals("SCHEMA_VALIDATION", nullElemErr.code);
    }

    @Test
    void integerReturnsFallbackWhenAbsentAndParsesExactZeroToMaxIntBoundaries() {
        assertEquals(20, Week3RequestValues.integer(Map.of(), "size", 20));
        assertEquals(-1, Week3RequestValues.integer(Map.of("other", "5"), "size", -1));
        assertEquals(0, Week3RequestValues.integer(Map.of("page", "0"), "page", 99));
        assertEquals(7, Week3RequestValues.integer(Map.of("page", "007"), "page", 99));
        assertEquals(Integer.MAX_VALUE, Week3RequestValues.integer(Map.of("limit", "2147483647"), "limit", 10));
    }

    @Test
    void integerRejectsOverflowSignsWhitespaceDecimalAndNonAsciiDigits() {
        for (String invalid : List.of("2147483648", "-1", "+1", "", " 1", "1 ", "1.0", "\u0661\u0662")) {
            OperationFailure err = assertThrows(OperationFailure.class,
                () -> Week3RequestValues.integer(Map.of("page", invalid), "page", 0),
                "Expected SCHEMA_VALIDATION for: " + invalid);
            assertEquals(400, err.status);
            assertEquals("SCHEMA_VALIDATION", err.code);
        }
    }
}
