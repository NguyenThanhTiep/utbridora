
package vn.utbridora.auth;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.cooperation.api.ReferenceTermController;
import vn.utbridora.auth.modules.cooperation.application.CooperationService;
import vn.utbridora.auth.modules.cooperation.application.PlacementService;
import vn.utbridora.auth.modules.cooperation.application.VerificationService;
import vn.utbridora.auth.modules.cooperation.domain.EnterpriseVerification;
import vn.utbridora.auth.modules.cooperation.domain.Term;
import vn.utbridora.auth.modules.cooperation.domain.TermStatus;
import vn.utbridora.auth.modules.cooperation.domain.VerificationState;
import vn.utbridora.auth.modules.cooperation.persistence.TermRepository;
import vn.utbridora.auth.modules.cooperation.persistence.VerificationRepository;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.user.UserAccount;
import vn.utbridora.auth.user.UserRepository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BasicSchoolOverviewTest {

    private static final String SCHOOL = id(11);
    private static final String OTHER_SCHOOL = id(19);
    private static final String TERM = id(21);
    private static final String OTHER_TERM = id(22);
    private static final String ENTERPRISE = id(12);
    private static final String USER = id(2);

    @Mock
    private TermRepository terms;

    @Mock
    private VerificationRepository verifications;

    @Mock
    private UserRepository users;

    @Mock
    private AuthorizationPolicy access;

    @Mock
    private SchoolDelegationAccess scope;

    @Mock
    private JdbcTemplate jdbc;

    @InjectMocks
    private ReferenceTermController termController;

    @Spy
    @InjectMocks
    private CooperationService cooperation;

    @Spy
    @InjectMocks
    private PlacementService placement;

    @InjectMocks
    private VerificationService verification;

    private Authentication auth;

    private static String id(int n) {
        return "00000000-0000-4000-8000-"
                + String.format("%012d", n);
    }

    // Khoi tao phien dang nhap cua can bo nha truong
    @BeforeEach
    void setUp() {

        AppPrincipal principal = new AppPrincipal(
                USER,
                "school@example.test",
                null,
                1L,
                List.of()
        );

        auth = UsernamePasswordAuthenticationToken.authenticated(
                principal,
                null,
                List.of()
        );
    }

    // Da sua loi Mockito khi kiem tra quyen STUDENT va SCHOOL_STAFF
    private void allowTerms() {

        doReturn(false).when(access).hasOrganization(
                auth,
                SCHOOL,
                Role.STUDENT,
                "student_profile:self:read"
        );

        doReturn(true).when(access).hasOrganization(
                auth,
                SCHOOL,
                Role.SCHOOL_STAFF,
                "placement:school:write"
        );
    }

    private void activeUser() {

        UserAccount user = new UserAccount();

        user.id = USER;
        user.status = AccountStatus.ACTIVE;
        user.securityVersion = 1L;

        when(users.findById(USER))
                .thenReturn(Optional.of(user));
    }

    // Tao du lieu ky thuc tap kiem thu
    private Term term(String termId, String code) {

        Term term = new Term();

        term.id = termId;
        term.schoolOrgId = SCHOOL;
        term.termCode = code;
        term.startDate = LocalDate.of(2027, 1, 1);
        term.endDate = LocalDate.of(2027, 5, 31);
        term.status = TermStatus.ACTIVE;
        term.version = 1L;

        return term;
    }

    private OperationFailure denied() {

        return new OperationFailure(
                404,
                "RESOURCE_NOT_FOUND",
                "Outside school scope",
                null
        );
    }

    // Tao du lieu hop tac doanh nghiep
    private CooperationService.CooperationDto cooperationRow(
            String rowId,
            String termId,
            String state
    ) {

        return new CooperationService.CooperationDto(
                rowId,
                id(31),
                SCHOOL,
                ENTERPRISE,
                termId,
                state,
                1,
                1L,
                Instant.parse("2026-12-01T00:00:00Z"),
                null
        );
    }

    // Tao du lieu ho so xac minh doanh nghiep
    private EnterpriseVerification verificationRow(
            int n,
            VerificationState state
    ) {

        EnterpriseVerification row =
                new EnterpriseVerification();

        row.id = id(n);
        row.enterpriseOrgId = ENTERPRISE;
        row.schoolOrgId = SCHOOL;
        row.state = state;
        row.submissionNo = 1;
        row.registeredName = "QA Enterprise";

        return row;
    }

    // TC01: Lay danh sach ky thuc tap
    @Test
    void schoolTermsReturnCorrectData() {

        allowTerms();

        when(terms.findBySchoolOrgId(
                eq(SCHOOL),
                any(Pageable.class)
        )).thenReturn(
                new PageImpl<>(
                        List.of(term(TERM, "HK1")),
                        PageRequest.of(1, 2),
                        3
                )
        );

        var result = termController.list(
                auth,
                SCHOOL,
                1,
                2
        );

        assertEquals(3L, result.totalElements());
        assertEquals(2, result.totalPages());
        assertEquals(1, result.page());

        assertEquals(
                TERM,
                result.content().getFirst().termId()
        );

        assertEquals(
                SCHOOL,
                result.content().getFirst().schoolOrgId()
        );

        assertEquals(
                "HK1",
                result.content().getFirst().termCode()
        );

        verify(terms).findBySchoolOrgId(
                eq(SCHOOL),
                argThat(p ->
                        p.getPageNumber() == 1
                                && p.getPageSize() == 2)
        );
    }

    // TC02: Nha truong chua co ky thuc tap
    @Test
    void schoolWithoutTermsReturnsEmptyPage() {

        allowTerms();

        when(terms.findBySchoolOrgId(
                eq(SCHOOL),
                any(Pageable.class)
        )).thenReturn(
                new PageImpl<>(
                        List.<Term>of(),
                        PageRequest.of(0, 25),
                        0
                )
        );

        var result = termController.list(
                auth,
                SCHOOL,
                0,
                25
        );

        assertTrue(result.content().isEmpty());
        assertEquals(0L, result.totalElements());
        assertEquals(0, result.totalPages());
    }

    // TC03: Tu choi truy cap ky thuc tap cua truong khac
    @Test
    void otherSchoolTermsAreDenied() {

        var error = assertThrows(
                OperationFailure.class,
                () -> termController.list(
                        auth,
                        OTHER_SCHOOL,
                        0,
                        25
                )
        );

        assertEquals(404, error.status);

        assertEquals(
                "RESOURCE_NOT_FOUND",
                error.code
        );

        verifyNoInteractions(terms);
    }

    // TC04: Kiem tra phan trang khong hop le
    @Test
    void invalidTermPaginationIsRejected() {

        allowTerms();

        var error = assertThrows(
                OperationFailure.class,
                () -> termController.list(
                        auth,
                        SCHOOL,
                        0,
                        0
                )
        );

        assertEquals(400, error.status);

        assertEquals(
                "INVALID_PAGINATION",
                error.code
        );

        verifyNoInteractions(terms);
    }

    // TC05: Loc danh sach hop tac theo pham vi cap quyen
    @Test
    void cooperationListFiltersUnauthorizedTermsBeforePaging() {

        String first = id(51);
        String hidden = id(52);
        String last = id(53);

        when(jdbc.queryForList(
                startsWith("SELECT id FROM cooperations"),
                eq(String.class),
                any(Object[].class)
        )).thenReturn(
                List.of(first, hidden, last)
        );

        doReturn(
                cooperationRow(first, TERM, "APPROVED")
        ).when(cooperation).read(first);

        doReturn(
                cooperationRow(hidden, OTHER_TERM, "APPROVED")
        ).when(cooperation).read(hidden);

        doReturn(
                cooperationRow(last, TERM, "SUBMITTED")
        ).when(cooperation).read(last);

        // Da sua loi Strict stubbing argument mismatch
        doAnswer(invocation -> {

            String requestedTerm = invocation.getArgument(2);

            if (OTHER_TERM.equals(requestedTerm)) {
                throw denied();
            }

            assertTrue(
                    requestedTerm == null
                            || TERM.equals(requestedTerm)
            );

            return null;

        }).when(scope).require(
                eq(auth),
                eq(SCHOOL),
                nullable(String.class),
                eq("cooperation:school:review")
        );

        var result = cooperation.list(
                auth,
                SCHOOL,
                true,
                null,
                null,
                1,
                1
        );

        assertEquals(2L, result.totalElements());
        assertEquals(2, result.totalPages());

        assertEquals(
                last,
                result.content().getFirst().cooperationId()
        );

        assertEquals(
                "SUBMITTED",
                result.content().getFirst().state()
        );

        verify(jdbc).queryForList(
                contains("state<>'DRAFT'"),
                eq(String.class),
                eq(SCHOOL),
                isNull(),
                isNull(),
                isNull(),
                isNull(),
                isNull(),
                isNull()
        );
    }

    // TC06: Lay danh sach sinh vien dang thuc tap
    @Test
    void activePlacementsUseOnlyAuthorizedTerms() {

        String rowId = id(61);

        when(jdbc.queryForList(
                startsWith("SELECT DISTINCT p.term_id"),
                eq(String.class),
                any(Object[].class)
        )).thenReturn(
                List.of(TERM, OTHER_TERM)
        );

        // Da sua loi Mockito khi truy cap theo ky thuc tap
        doAnswer(invocation -> {

            String requestedTerm = invocation.getArgument(2);
            String permission = invocation.getArgument(3);

            assertTrue(
                    "placement:school:write".equals(permission)
                            || "t3:workspace:read".equals(permission)
            );

            if (OTHER_TERM.equals(requestedTerm)) {
                throw denied();
            }

            assertTrue(
                    requestedTerm == null
                            || TERM.equals(requestedTerm)
            );

            return null;

        }).when(scope).require(
                eq(auth),
                eq(SCHOOL),
                nullable(String.class),
                anyString()
        );

        when(jdbc.queryForObject(
                startsWith("SELECT COUNT(*)"),
                eq(Long.class),
                any(Object[].class)
        )).thenReturn(1L);

        when(jdbc.queryForList(
                startsWith("SELECT p.id"),
                eq(String.class),
                any(Object[].class)
        )).thenReturn(
                List.of(rowId)
        );

        doReturn(new PlacementService.PlacementView(
                rowId,
                id(6),
                SCHOOL,
                ENTERPRISE,
                TERM,
                id(31),
                id(51),
                id(71),
                "ACTIVE",
                1L,
                null,
                null,
                null,
                null,
                null,
                null,
                null
        )).when(placement).readPlacement(rowId);

        var result = placement.listForSchool(
                auth,
                SCHOOL,
                null,
                "ACTIVE",
                0,
                25
        );

        assertEquals(
                1L,
                result.totalElements()
        );

        assertEquals(
                "ACTIVE",
                result.content().getFirst().state()
        );

        assertEquals(
                TERM,
                result.content().getFirst().termId()
        );

        verify(jdbc).queryForObject(
                contains("AND p.term_id IN (?)"),
                eq(Long.class),
                eq(SCHOOL),
                eq(""),
                eq(""),
                eq(""),
                eq(""),
                eq(""),
                eq(""),
                eq("ACTIVE"),
                eq("ACTIVE"),
                eq(""),
                eq(""),
                eq(""),
                eq(""),
                eq(TERM)
        );
    }

    // TC07: Kiem tra trang thai ho so xac minh doanh nghiep
    @Test
    @SuppressWarnings("unchecked")
    void verificationResponsePreservesPendingAndApprovedStates() {

        activeUser();

        var pending = verificationRow(
                81,
                VerificationState.SUBMITTED
        );

        var approved = verificationRow(
                82,
                VerificationState.APPROVED
        );

        when(verifications.findAll(
                any(Specification.class),
                any(Pageable.class)
        )).thenReturn(
                new PageImpl<>(
                        List.of(pending, approved),
                        PageRequest.of(0, 25),
                        2
                )
        );

        var result = verification.list(
                auth,
                SCHOOL,
                true,
                null,
                null,
                0,
                25
        );

        assertEquals(
                2L,
                result.totalElements()
        );

        assertEquals(
                VerificationState.SUBMITTED,
                result.content().get(0).state()
        );

        assertEquals(
                VerificationState.APPROVED,
                result.content().get(1).state()
        );

        assertEquals(
                SCHOOL,
                result.content().getFirst().schoolOrgId()
        );

        verify(scope).require(
                auth,
                SCHOOL,
                null,
                "enterprise_verification:school:review"
        );
    }

    // TC08: Tu choi xem ho so xac minh cua truong khac
    @Test
    void foreignVerificationFilterIsDenied() {

        activeUser();

        var error = assertThrows(
                OperationFailure.class,
                () -> verification.list(
                        auth,
                        SCHOOL,
                        true,
                        OTHER_SCHOOL,
                        null,
                        0,
                        25
                )
        );

        assertEquals(404, error.status);

        assertEquals(
                "RESOURCE_NOT_FOUND",
                error.code
        );

        verifyNoInteractions(verifications);
    }

    // TC09: Tu choi truy cap sinh vien thuc tap cua truong khac
    @Test
    void foreignPlacementFilterIsDenied() {

        var error = assertThrows(
                OperationFailure.class,
                () -> placement.listForSchool(
                        auth,
                        SCHOOL,
                        null,
                        null,
                        null,
                        "ACTIVE",
                        OTHER_SCHOOL,
                        null,
                        0,
                        25
                )
        );

        assertEquals(404, error.status);

        assertEquals(
                "RESOURCE_NOT_FOUND",
                error.code
        );

        verifyNoInteractions(jdbc);
    }
}
