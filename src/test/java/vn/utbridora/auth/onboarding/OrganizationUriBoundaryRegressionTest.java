package vn.utbridora.auth.onboarding;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class OrganizationUriBoundaryRegressionTest {
    @ParameterizedTest
    @ValueSource(strings = {"//example.test:8443/resource?q=1#part", "//user@example.test/path",
        "/relative/path", "https:///missing-host", "https://", "not a uri",
        "ftp://example.test/resource", "https://user:pass@example.test/resource"})
    void rejectsRelativeMalformedAndUnsupportedUrisAsValidationErrors(String uri) {
        var schema = JSON.readTree("{\"type\":\"string\",\"format\":\"uri\"}");
        assertThrows(IllegalArgumentException.class,
            () -> validate(JSON.getNodeFactory().stringNode(uri), schema));
    }

    @ParameterizedTest
    @ValueSource(strings = {"http://example.test/resource", "https://example.test:8443/resource",
        "https://example.test/@document?q=user@example.test#@section"})
    void acceptsAbsoluteHttpUrisWithAtSignsOutsideTheAuthority(String uri) {
        var schema = JSON.readTree("{\"type\":\"string\",\"format\":\"uri\"}");
        assertDoesNotThrow(() -> validate(JSON.getNodeFactory().stringNode(uri), schema));
    }
}
