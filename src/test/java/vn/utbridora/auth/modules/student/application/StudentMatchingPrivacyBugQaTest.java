package vn.utbridora.auth.modules.student.application;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.files.FileReadPort;
import vn.utbridora.auth.contracts.profile.ProfileAccessPort;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DateRange;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.RequiredCriteria;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.SkillCriterion;
import vn.utbridora.auth.modules.matching.domain.StrictClassifier;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos;
import vn.utbridora.auth.modules.student.persistence.StudentProfileRepository;
import vn.utbridora.auth.modules.student.persistence.StudentProfileRepository.ProfileRow;
import vn.utbridora.auth.modules.student.persistence.StudentProfileRepository.TermRow;
import vn.utbridora.auth.modules.student.port.StudentProfileSnapshotPort.ProfileSnapshot;
import vn.utbridora.auth.modules.student.port.StudentProfileSnapshotPort.SkillValue;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class StudentMatchingPrivacyBugQaTest {

    private static final String USER_ID = "11111111-1111-4111-8111-111111111111";
    private static final String SCHOOL_ID = "22222222-2222-4222-8222-222222222222";
    private static final String TERM_ID = "33333333-3333-4333-8333-333333333333";
    private static final String PROFILE_ID = "44444444-4444-4444-8444-444444444444";

    @Test
    @SuppressWarnings("unchecked")
    void studentProfileProjectionMustNotLeakMajorCodeWhenExcludedFromAllowedFields() {
        StudentProfileRepository profiles = mock(StudentProfileRepository.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ProfileAccessPort access = mock(ProfileAccessPort.class);
        AuditService audit = mock(AuditService.class);
        ObjectProvider<FileReadPort> files = mock(ObjectProvider.class);
        StudentAcademicIdentity identity = mock(StudentAcademicIdentity.class);

        var principal = new AppPrincipal(USER_ID, "viewer@enterprise.com", "", 1L, List.of());
        var auth = new TestingAuthenticationToken(principal, null, "ROLE_USER");
        auth.setAuthenticated(true);
        ActorContext ctx = ActorContext.fromAuthenticatedWorkflow(auth, SCHOOL_ID);
        var query = new ProfileAccessPort.Query(USER_ID, TERM_ID, null, List.of("skills"), "PROPOSAL_REVIEW");

        when(access.decide(ctx, query)).thenReturn(new ProfileAccessPort.Decision(
            true, List.of("skills"), Instant.now().plusSeconds(3600), 1L, 1L, 1L, "OK"));
        when(jdbc.queryForList(contains("student_term_eligibilities"), eq(String.class), eq(USER_ID), eq(TERM_ID)))
            .thenReturn(List.of(SCHOOL_ID));
        when(profiles.lockByUser(USER_ID)).thenReturn(Optional.of(new ProfileRow(PROFILE_ID, USER_ID, "0901234567", null, true, 1L)));
        when(profiles.findTerm(PROFILE_ID, TERM_ID)).thenReturn(Optional.of(new TermRow(SCHOOL_ID, "SE", true)));
        when(profiles.skills(PROFILE_ID)).thenReturn(List.of());
        when(profiles.customSkills(PROFILE_ID)).thenReturn(List.of());

        var service = new StudentProfileProjectionService(profiles, jdbc, access, audit, files, identity);
        var projection = service.readAllowed(ctx, query);

        assertNull(projection.data().majorCode(),
            "majorCode must be masked to null when 'majorCode' is not in allowedFields");
    }

    @Test
    void profileInputParserMustRejectCertificateWithExpiresOnBeforeIssuedOn() {
        String payload = """
            {
              "expectedProfileVersion": 0,
              "termId": "%s",
              "majorCode": "SE",
              "skillsDeclared": false,
              "skills": [],
              "customSkills": [],
              "availabilityDeclared": false,
              "availablePeriods": [],
              "orientationCodes": [],
              "subjectCodes": [],
              "projects": [],
              "certificates": [
                {
                  "certificateId": null,
                  "title": "AWS Solutions Architect",
                  "issuer": "Amazon",
                  "issuedOn": "2026-06-01",
                  "expiresOn": "2024-01-01",
                  "fileId": null
                }
              ],
              "cvFileId": null,
              "phone": null
            }
            """.formatted(TERM_ID);

        assertThrows(StudentProfileException.class, () -> new ProfileInputParser().parse(payload),
            "Certificate with expiresOn (2024-01-01) earlier than issuedOn (2026-06-01) must be rejected with SCHEMA_VALIDATION");
    }

    @Test
    void academicCatalogServiceListMustRejectNullKindWith400InvalidRequestInsteadOfNpe() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        StudentTermScopePort terms = mock(StudentTermScopePort.class);
        AuthorizationPolicy permissions = mock(AuthorizationPolicy.class);

        var principal = new AppPrincipal(USER_ID, "sv@school.edu.vn", "", 1L, List.of());
        var auth = new TestingAuthenticationToken(principal, null);
        when(terms.schoolOfLinkedTerm(USER_ID, TERM_ID)).thenReturn(Optional.of(SCHOOL_ID));
        when(permissions.hasOrganization(auth, SCHOOL_ID, Role.STUDENT, "student_profile:self:read")).thenReturn(true);
        when(jdbc.queryForList(contains("academic_catalogs"), eq(String.class), eq(TERM_ID), eq(SCHOOL_ID)))
            .thenReturn(List.of("v1"));

        var service = new AcademicCatalogService(jdbc, terms, permissions);
        OperationFailure err = assertThrows(OperationFailure.class,
            () -> service.list(auth, TERM_ID, null, null, 0, 25),
            "Null catalog kind must throw OperationFailure(400, INVALID_REQUEST) instead of NullPointerException");
        assertEquals(400, err.status);
        assertEquals("INVALID_REQUEST", err.code);
    }

    @Test
    void strictClassifierEvaluateMustBeOrderIndependentWhenStudentHasBothAliasedAndCanonicalSkills() {
        Map<String, String> aliases = Map.of("JS", "JAVASCRIPT");
        RequiredCriteria required = new RequiredCriteria(
            List.of("SE"),
            List.of(new SkillCriterion("JAVASCRIPT", 4, new BigDecimal("2.0"))),
            new DateRange(LocalDate.of(2026, 7, 1), LocalDate.of(2026, 9, 30))
        );
        var strongAlias = new SkillValue("JS", 5, new BigDecimal("3.0"), "SELF_DECLARED");
        var weakCanonical = new SkillValue("JAVASCRIPT", 1, new BigDecimal("0.5"), "SELF_DECLARED");
        var period = List.of(new StudentProfileDtos.DateRange("2026-07-01", "2026-09-30"));

        var snapshotStrongFirst = new ProfileSnapshot(
            "snap-1", USER_ID, SCHOOL_ID, TERM_ID, "SE",
            true, List.of(strongAlias, weakCanonical),
            true, period, 1L, "hash-1", "demo-v1", "2026.1", "tax-v1", Instant.now());
        var snapshotWeakFirst = new ProfileSnapshot(
            "snap-1", USER_ID, SCHOOL_ID, TERM_ID, "SE",
            true, List.of(weakCanonical, strongAlias),
            true, period, 1L, "hash-1", "demo-v1", "2026.1", "tax-v1", Instant.now());

        var resultStrongFirst = StrictClassifier.evaluate(snapshotStrongFirst, required, List.of(), aliases);
        var resultWeakFirst = StrictClassifier.evaluate(snapshotWeakFirst, required, List.of(), aliases);

        assertEquals("MATCH", resultWeakFirst.overallStatus());
        assertEquals("MATCH", resultStrongFirst.overallStatus(),
            "Deterministic matching must not downgrade a qualified student from MATCH to NOT_MATCH based on alias ordering");
    }
}
