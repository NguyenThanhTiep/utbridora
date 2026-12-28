package vn.utbridora.auth.partner;

import java.util.*;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.partner.PartnerDirectoryFilters.Sector;

import static org.junit.jupiter.api.Assertions.*;

class PartnerDirectoryFiltersQaTest {

    @Test
    void emptyMapReturnsEmptyImmutableLists() {
        PartnerDirectoryFilters filters = PartnerDirectoryFilters.from(Map.of());
        assertTrue(filters.organizationTypes().isEmpty());
        assertTrue(filters.sectors().isEmpty());
        assertThrows(UnsupportedOperationException.class, () -> filters.organizationTypes().add("UNIVERSITY"));
        assertThrows(UnsupportedOperationException.class, () -> filters.sectors().add(new Sector("VSIC", "6201")));
    }

    @Test
    void rejectsConflictingArrayAndScalarFilterForms() {
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of(
            "organizationTypes", "[\"UNIVERSITY\"]",
            "organizationType", "ENTERPRISE"
        )));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of(
            "sectorRefs", "[{\"namespace\":\"VSIC\",\"code\":\"6201\"}]",
            "sectorNamespace", "VSIC"
        )));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of(
            "sectorRefs", "[{\"namespace\":\"VSIC\",\"code\":\"6201\"}]",
            "sectorCode", "6201"
        )));
    }

    @Test
    void organizationTypesEnforcesCardinalityAllowlistDeduplicationAndJsonTypes() {
        assertEquals(List.of("UNIVERSITY"),
            PartnerDirectoryFilters.from(Map.of("organizationTypes", "[\"UNIVERSITY\"]")).organizationTypes());
        assertEquals(List.of("UNIVERSITY", "ENTERPRISE"),
            PartnerDirectoryFilters.from(Map.of("organizationTypes", "[\"UNIVERSITY\",\"ENTERPRISE\"]")).organizationTypes());
        assertEquals(List.of("ENTERPRISE"),
            PartnerDirectoryFilters.from(Map.of("organizationType", "ENTERPRISE")).organizationTypes());

        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of("organizationTypes", "[]")));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of("organizationTypes", "[\"UNIVERSITY\",\"UNIVERSITY\"]")));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of("organizationTypes", "[\"UNIVERSITY\",\"ENTERPRISE\",\"SCHOOL\"]")));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of("organizationType", "SCHOOL")));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of("organizationTypes", "not-json")));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of("organizationTypes", "[123]")));
    }

    @Test
    void sectorRefsEnforcesMax100ExactTwoKeysAndNormalizedDeduplication() {
        StringBuilder sb100 = new StringBuilder("[");
        for (int i = 1; i <= 100; i++) {
            if (i > 1) sb100.append(',');
            sb100.append("{\"namespace\":\"VSIC\",\"code\":\"C").append(i).append("\"}");
        }
        sb100.append(']');
        PartnerDirectoryFilters maxOk = PartnerDirectoryFilters.from(Map.of("sectorRefs", sb100.toString()));
        assertEquals(100, maxOk.sectors().size());
        assertEquals(new Sector("VSIC", "C100"), maxOk.sectors().get(99));

        StringBuilder sb101 = new StringBuilder(sb100.substring(0, sb100.length() - 1));
        sb101.append(",{\"namespace\":\"VSIC\",\"code\":\"C101\"}]");
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of("sectorRefs", sb101.toString())));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of("sectorRefs", "[]")));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of(
            "sectorRefs", "[{\"namespace\":\"VSIC\",\"code\":\"e\\u0301\"},{\"namespace\":\" VSIC \",\"code\":\"\\u00e9\"}]"
        )));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of(
            "sectorRefs", "[{\"namespace\":\"VSIC\",\"code\":\"6201\",\"extra\":\"x\"}]"
        )));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of(
            "sectorRefs", "[{\"namespace\":\"VSIC\"}]"
        )));
    }

    @Test
    void legacyScalarSectorParametersRequireCompletePair() {
        PartnerDirectoryFilters pair = PartnerDirectoryFilters.from(Map.of(
            "sectorNamespace", "VSIC",
            "sectorCode", "6201"
        ));
        assertEquals(List.of(new Sector("VSIC", "6201")), pair.sectors());

        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of("sectorNamespace", "VSIC")));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of("sectorCode", "6201")));
    }

    @Test
    void referenceCodesEnforceNfcTrimming64CodePointLimitAndControlCharRejection() {
        String sixtyFourEmoji = "\uD83D\uDE80".repeat(64);
        PartnerDirectoryFilters ok = PartnerDirectoryFilters.from(Map.of(
            "sectorNamespace", "  e\u0301  ",
            "sectorCode", sixtyFourEmoji
        ));
        assertEquals(new Sector("\u00e9", sixtyFourEmoji), ok.sectors().getFirst());

        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of(
            "sectorNamespace", "   ",
            "sectorCode", "6201"
        )));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of(
            "sectorNamespace", "VSIC",
            "sectorCode", "a".repeat(65)
        )));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of(
            "sectorNamespace", "VSIC",
            "sectorCode", "I\nT"
        )));
        assertThrows(IllegalArgumentException.class, () -> PartnerDirectoryFilters.from(Map.of(
            "sectorNamespace", "VSIC",
            "sectorCode", "I\u0000T"
        )));
    }
}
