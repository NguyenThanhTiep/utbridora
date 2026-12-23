package vn.utbridora.auth;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.student.application.*;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos.*;
import vn.utbridora.auth.modules.student.persistence.StudentProfileRepository;
import vn.utbridora.auth.modules.student.persistence.StudentProfileRepository.ProfileRow;
import vn.utbridora.auth.modules.student.persistence.StudentProfileRepository.TermRow;
import vn.utbridora.auth.modules.taxonomy.port.TaxonomyReferencePort;
import vn.utbridora.auth.modules.matching.port.CompletenessPort;
import vn.utbridora.auth.organization.Membership;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class BasicStudentProfileReadTest {

    private static final String STUDENT = "student-01";
    private static final String SCHOOL = "school-01";
    private static final String PROFILE = "profile-01";

    private static final String TERM =
            "11111111-1111-4111-8111-111111111111";

    private static final String PERMISSION =
            "student_profile:self:read";

    private StudentProfileRepository profiles;
    private MembershipRepository memberships;
    private AuthorizationPolicy policy;
    private StudentTermScopePort terms;
    private AcademicCatalogService catalogs;
    private TaxonomyReferencePort taxonomy;
    private CompletenessPort completeness;

    private StudentProfileService service;
    private UsernamePasswordAuthenticationToken auth;

    @BeforeEach
    void setUp() {

        profiles = mock(StudentProfileRepository.class);
        memberships = mock(MembershipRepository.class);
        policy = mock(AuthorizationPolicy.class);
        terms = mock(StudentTermScopePort.class);
        catalogs = mock(AcademicCatalogService.class);
        taxonomy = mock(TaxonomyReferencePort.class);
        completeness = mock(CompletenessPort.class);

        service = new StudentProfileService(
                profiles,
                memberships,
                policy,
                mock(AuditService.class),
                terms,
                null,
                null,
                catalogs,
                taxonomy,
                completeness,
                null,
                null
        );

        AppPrincipal principal = new AppPrincipal(
                STUDENT,
                "student@example.test",
                null,
                1L,
                List.of()
        );

        auth = UsernamePasswordAuthenticationToken.authenticated(
                principal,
                null,
                List.of()
        );

        Membership member = new Membership();
        member.userId = STUDENT;
        member.organizationId = SCHOOL;
        member.role = Role.STUDENT;

        when(memberships.findByUserIdAndActiveTrue(STUDENT))
                .thenReturn(List.of(member));

        when(policy.hasOrganization(
                auth, SCHOOL, Role.STUDENT, PERMISSION
        )).thenReturn(true);

        when(terms.schoolOfLinkedTerm(STUDENT, TERM))
                .thenReturn(Optional.of(SCHOOL));
    }

    // TC01: Xem hồ sơ hợp lệ
    @Test
    void validStudentCanReadOwnProfile() {

        when(profiles.findByUser(STUDENT))
                .thenReturn(Optional.of(new ProfileRow(
                        PROFILE,
                        STUDENT,
                        "0900000000",
                        null,
                        false,
                        3L
                )));

        when(profiles.findTerm(PROFILE, TERM))
                .thenReturn(Optional.of(
                        new TermRow(SCHOOL, "IT", false)
                ));

        when(catalogs.forProfile(SCHOOL, TERM))
                .thenReturn(new AcademicCatalogService.Snapshot(
                        SCHOOL,
                        TERM,
                        "test-version",
                        Map.of(
                                AcademicCatalogService.Kind.MAJOR,
                                List.of(
                                        new AcademicCatalogService.Item(
                                                "IT",
                                                "Information Technology",
                                                List.of(),
                                                "ACTIVE"
                                        )
                                )
                        )
                ));

        when(policy.currentSubject(STUDENT))
                .thenReturn(Optional.of(auth));

        when(taxonomy.read(
                any(AppPrincipal.class),
                anySet(),
                anySet()
        )).thenReturn(new TaxonomyReferencePort.References(
                "test-version",
                Set.of(),
                Set.of()
        ));

        when(completeness.evaluate(
                any(SelfProfileData.class),
                eq(true),
                eq(true),
                eq(true)
        )).thenReturn(new CompletenessResult(
                "test-version",
                true,
                List.of()
        ));

        SelfProfileView result = service.read(auth, TERM);

        assertNotNull(result);
        assertEquals(STUDENT, result.studentUserId());
        assertEquals(SCHOOL, result.schoolOrgId());
        assertEquals(3L, result.profileVersion());
        assertEquals(TERM, result.profile().termId());
        assertEquals("IT", result.profile().majorCode());
        assertEquals("0900000000", result.profile().phone());

        verify(profiles).findByUser(STUDENT);
    }

    // TC02: Chưa đăng nhập
    @Test
    void anonymousUserCannotReadProfile() {

        StudentProfileException error = assertThrows(
                StudentProfileException.class,
                () -> service.read(null, TERM)
        );

        assertEquals(403, error.status);

        verifyNoInteractions(profiles);
    }

    // TC03: Mã học kỳ không hợp lệ
    @Test
    void invalidTermIdIsRejected() {

        StudentProfileException error = assertThrows(
                StudentProfileException.class,
                () -> service.read(auth, "invalid-term")
        );

        assertEquals(400, error.status);

        verifyNoInteractions(profiles);
    }

    // TC04: Chưa liên kết với học kỳ
    @Test
    void unlinkedTermIsRejected() {

        when(terms.schoolOfLinkedTerm(STUDENT, TERM))
                .thenReturn(Optional.empty());

        StudentProfileException error = assertThrows(
                StudentProfileException.class,
                () -> service.read(auth, TERM)
        );

        assertEquals(404, error.status);

        verifyNoInteractions(profiles);
    }

    // TC05: Không tìm thấy hồ sơ
    @Test
    void missingStudentProfileReturnsNotFound() {

        when(profiles.findByUser(STUDENT))
                .thenReturn(Optional.empty());

        StudentProfileException error = assertThrows(
                StudentProfileException.class,
                () -> service.read(auth, TERM)
        );

        assertEquals(404, error.status);
        assertEquals("RESOURCE_NOT_FOUND", error.errorCode);
    }

    // TC06: Hồ sơ học kỳ thuộc sai trường
    @Test
    void mismatchedSchoolProfileIsRejected() {

        when(profiles.findByUser(STUDENT))
                .thenReturn(Optional.of(new ProfileRow(
                        PROFILE,
                        STUDENT,
                        null,
                        null,
                        false,
                        1L
                )));

        when(profiles.findTerm(PROFILE, TERM))
                .thenReturn(Optional.of(
                        new TermRow("other-school", "IT", false)
                ));

        StudentProfileException error = assertThrows(
                StudentProfileException.class,
                () -> service.read(auth, TERM)
        );

        assertEquals(404, error.status);
    }
}