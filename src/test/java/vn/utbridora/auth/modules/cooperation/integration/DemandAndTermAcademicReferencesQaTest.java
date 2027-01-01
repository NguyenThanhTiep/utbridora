package vn.utbridora.auth.modules.cooperation.integration;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import vn.utbridora.auth.modules.cooperation.domain.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.modules.cooperation.persistence.TermRepository;
import vn.utbridora.auth.modules.taxonomy.domain.Skill;
import vn.utbridora.auth.modules.taxonomy.domain.SkillStatus;
import vn.utbridora.auth.modules.taxonomy.domain.TaxonomyCatalogState;
import vn.utbridora.auth.modules.taxonomy.integration.DemandTaxonomyReferences;
import vn.utbridora.auth.modules.taxonomy.repository.SkillRepository;
import vn.utbridora.auth.modules.taxonomy.repository.TaxonomyCatalogStateRepository;
import vn.utbridora.auth.organization.Organization;
import vn.utbridora.auth.organization.OrganizationRepository;

class DemandAndTermAcademicReferencesQaTest {

    private final TermRepository terms = mock(TermRepository.class);
    private final OrganizationRepository organizations = mock(OrganizationRepository.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<DemandMajorCatalogPort> majorProvider = mock(ObjectProvider.class);
    private final DemandMajorCatalogPort majors = mock(DemandMajorCatalogPort.class);
    private final TermAcademicReferences termRefs = new TermAcademicReferences(terms, organizations, majorProvider);

    private static DemandInput input(String school, String term, List<String> majorCodes, String acadVer, String taxVer, String skillCode) {
        return new DemandInput(school, term, "Thực tập Backend", 3, "Mô tả", "TP.HCM", "Phụ cấp",
                Instant.now().plusSeconds(86400),
                new RequiredCriteria(majorCodes, List.of(new SkillCriterion(skillCode, 2, BigDecimal.ONE)),
                        new DateRange(LocalDate.of(2027, 2, 1), LocalDate.of(2027, 5, 1))),
                List.of(), acadVer, taxVer);
    }

    private static Term activeTerm(String school, String termId, TermStatus status) {
        var t = new Term();
        t.id = termId; t.schoolOrgId = school; t.status = status;
        return t;
    }

    private static Organization org(Organization.Type type, Organization.Status status) {
        var o = new Organization();
        o.type = type; o.status = status;
        return o;
    }

    @Test
    void tc01_termNotFoundThrows422InvalidCatalogReference() {
        when(terms.findByIdForRead("t-1")).thenReturn(Optional.empty());
        var ex = assertThrows(DemandFailure.class,
                () -> termRefs.validate("ent-1", input("s-1", "t-1", List.of("SE"), "ac-1", "skills-v1", "JAVA")));
        assertEquals(422, ex.status());
        assertEquals("INVALID_CATALOG_REFERENCE", ex.code());
    }

    @Test
    void tc02_termBelongingToDifferentSchoolThrows422() {
        when(terms.findByIdForRead("t-1")).thenReturn(Optional.of(activeTerm("other-school", "t-1", TermStatus.ACTIVE)));
        var ex = assertThrows(DemandFailure.class,
                () -> termRefs.validate("ent-1", input("s-1", "t-1", List.of("SE"), "ac-1", "skills-v1", "JAVA")));
        assertEquals(422, ex.status());
    }

    @Test
    void tc03_inactiveTermOrUnverifiedSchoolThrows422() {
        when(terms.findByIdForRead("t-1")).thenReturn(Optional.of(activeTerm("s-1", "t-1", TermStatus.DRAFT)));
        assertEquals(422, assertThrows(DemandFailure.class,
                () -> termRefs.validate("ent-1", input("s-1", "t-1", List.of("SE"), "ac-1", "skills-v1", "JAVA"))).status());

        when(terms.findByIdForRead("t-1")).thenReturn(Optional.of(activeTerm("s-1", "t-1", TermStatus.ACTIVE)));
        when(organizations.findById("s-1")).thenReturn(Optional.of(org(Organization.Type.ENTERPRISE, Organization.Status.VERIFIED)));
        assertEquals(422, assertThrows(DemandFailure.class,
                () -> termRefs.validate("ent-1", input("s-1", "t-1", List.of("SE"), "ac-1", "skills-v1", "JAVA"))).status());
    }

    @Test
    void tc04_catalogVersionMismatchThrows409AndUnknownMajorThrows422() {
        when(terms.findByIdForRead("t-1")).thenReturn(Optional.of(activeTerm("s-1", "t-1", TermStatus.ACTIVE)));
        when(organizations.findById("s-1")).thenReturn(Optional.of(org(Organization.Type.UNIVERSITY, Organization.Status.VERIFIED)));
        when(majorProvider.getIfAvailable()).thenReturn(majors);
        when(majors.read("ent-1", "s-1", "t-1")).thenReturn(new DemandMajorCatalogPort.Catalog("s-1", "t-1", "ac-2", Set.of("SE")));

        var conflict = assertThrows(DemandFailure.class,
                () -> termRefs.validate("ent-1", input("s-1", "t-1", List.of("SE"), "ac-1", "skills-v1", "JAVA")));
        assertEquals(409, conflict.status());
        assertEquals("CATALOG_CHANGED", conflict.code());

        var badMajor = assertThrows(DemandFailure.class,
                () -> termRefs.validate("ent-1", input("s-1", "t-1", List.of("AI"), "ac-2", "skills-v1", "JAVA")));
        assertEquals(422, badMajor.status());
        assertEquals("INVALID_CATALOG_REFERENCE", badMajor.code());
    }

    @Test
    void tc05_missingMajorSourceReturns503DependencyUnavailable() {
        when(terms.findByIdForRead("t-1")).thenReturn(Optional.of(activeTerm("s-1", "t-1", TermStatus.ACTIVE)));
        when(organizations.findById("s-1")).thenReturn(Optional.of(org(Organization.Type.UNIVERSITY, Organization.Status.VERIFIED)));
        when(majorProvider.getIfAvailable()).thenReturn(null);
        var ex = assertThrows(DemandFailure.class,
                () -> termRefs.validate("ent-1", input("s-1", "t-1", List.of("SE"), "ac-1", "skills-v1", "JAVA")));
        assertEquals(503, ex.status());
        assertEquals("DEPENDENCY_UNAVAILABLE", ex.code());
    }

    @Test
    void tc06_taxonomyReferencesChecksCatalogVersionAndActiveSkill() {
        var academic = mock(DemandAcademicPort.class);
        var stateRepo = mock(TaxonomyCatalogStateRepository.class);
        var skillRepo = mock(SkillRepository.class);
        var taxRefs = new DemandTaxonomyReferences(academic, stateRepo, skillRepo);
        var inp = input(UUID.randomUUID().toString(), UUID.randomUUID().toString(), List.of("SE"), "ac-1", "skills-v3", "JAVA");

        when(stateRepo.findLockedById(1)).thenReturn(Optional.empty());
        assertEquals(503, assertThrows(DemandFailure.class, () -> taxRefs.validate("ent-1", inp)).status());

        var state = mock(TaxonomyCatalogState.class); state.taxonomyVersion = 2L;
        when(stateRepo.findLockedById(1)).thenReturn(Optional.of(state));
        assertEquals(409, assertThrows(DemandFailure.class, () -> taxRefs.validate("ent-1", inp)).status());

        state.taxonomyVersion = 3L;
        var deprecated = new Skill(); deprecated.status = SkillStatus.DEPRECATED;
        when(skillRepo.findBySkillCode("JAVA")).thenReturn(Optional.of(deprecated));
        assertEquals(422, assertThrows(DemandFailure.class, () -> taxRefs.validate("ent-1", inp)).status());

        var active = new Skill(); active.status = SkillStatus.ACTIVE;
        when(skillRepo.findBySkillCode("JAVA")).thenReturn(Optional.of(active));
        assertDoesNotThrow(() -> taxRefs.validate("ent-1", inp));
    }
}
