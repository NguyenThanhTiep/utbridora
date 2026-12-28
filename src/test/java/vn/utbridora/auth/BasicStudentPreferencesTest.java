package vn.utbridora.auth;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService.PreferenceView;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService.WithdrawPreference;
import vn.utbridora.auth.modules.student.application.StudentTermScopePort;
import vn.utbridora.auth.modules.student.port.StudentOpportunityPort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.SchoolRosterVisibilityAdapter;
import vn.utbridora.auth.user.Role;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class BasicStudentPreferencesTest {

    private JdbcTemplate jdbc;
    private StudentTermScopePort studentTerms;
    private AuthorizationPolicy authorization;
    private OperationLedger operations;
    private AuditService audit;
    private StudentPreferenceService service;

    private static String id(int number) {
        return "00000000-0000-4000-8000-"
                + String.format("%012d", number);
    }

    private static final String STUDENT_ID = id(6);
    private static final String SCHOOL_ID = id(11);
    private static final String TERM_ID = id(21);
    private static final String OPPORTUNITY_ID = id(81);
    private static final String PREFERENCE_ID = id(91);
    private static final String REQUEST_KEY = id(99);

    private static final String PERMISSION =
            "student:preference:self:manage";

    private static final String LOCK_SQL =
            "SELECT * FROM student_preferences "
            + "WHERE preference_id=? FOR UPDATE";

    @BeforeEach
    void setUp() {

        jdbc = mock(JdbcTemplate.class);

        studentTerms = mock(StudentTermScopePort.class);

        authorization = mock(AuthorizationPolicy.class);

        operations = mock(OperationLedger.class);

        audit = mock(AuditService.class);

        service = new StudentPreferenceService(
                jdbc,
                mock(StudentOpportunityPort.class),
                mock(MembershipRepository.class),
                authorization,
                studentTerms,
                mock(SchoolDelegationAccess.class),
                mock(SchoolRosterVisibilityAdapter.class),
                operations,
                audit
        );
    }

    private Authentication auth() {

        AppPrincipal principal = new AppPrincipal(
                STUDENT_ID,
                "student@example.test",
                null,
                1L,
                List.of()
        );

        return UsernamePasswordAuthenticationToken.authenticated(
                principal,
                null,
                List.of()
        );
    }

    private void grantStudentAccess() {

        when(studentTerms.schoolOfLinkedTerm(
                STUDENT_ID,
                TERM_ID
        )).thenReturn(Optional.of(SCHOOL_ID));

        when(authorization.hasOrganization(
                any(Authentication.class),
                eq(SCHOOL_ID),
                eq(Role.STUDENT),
                eq(PERMISSION)
        )).thenReturn(true);
    }

    private ResultSet preferenceRow(
            String status,
            long version
    ) throws SQLException {

        ResultSet row = mock(ResultSet.class);

        when(row.getString("preference_id"))
                .thenReturn(PREFERENCE_ID);

        when(row.getString("student_user_id"))
                .thenReturn(STUDENT_ID);

        when(row.getString("school_org_id"))
                .thenReturn(SCHOOL_ID);

        when(row.getString("term_id"))
                .thenReturn(TERM_ID);

        when(row.getString("opportunity_id"))
                .thenReturn(OPPORTUNITY_ID);

        when(row.getString("status"))
                .thenReturn(status);

        when(row.getString("message"))
                .thenReturn("Nguyen vong thuc tap Backend");

        when(row.getInt("intent_version"))
                .thenReturn(1);

        when(row.getLong("version"))
                .thenReturn(version);

        when(row.getObject(
                "intent_created_at",
                LocalDateTime.class
        )).thenReturn(
                LocalDateTime.of(2026, 12, 20, 8, 0)
        );

        if ("REVIEWED".equals(status)) {

            when(row.getObject(
                    "reviewed_at",
                    LocalDateTime.class
            )).thenReturn(
                    LocalDateTime.of(2026, 12, 21, 9, 0)
            );

            when(row.getString("reviewed_by_user_id"))
                    .thenReturn(id(2));
        }

        return row;
    }

    // TC01: Lay danh sach nguyen vong hop le

    @Test
    @DisplayName("TC01 - Lay danh sach nguyen vong hop le")
    void validPreferenceListIsReturned() throws SQLException {

        grantStudentAccess();

        ResultSet row = preferenceRow("SUBMITTED", 1L);

        when(jdbc.queryForObject(
                contains("SELECT COUNT(*) FROM student_preferences"),
                eq(Long.class),
                eq(STUDENT_ID),
                eq(TERM_ID),
                eq(TERM_ID)
        )).thenReturn(3L);

        when(jdbc.query(
                contains("SELECT * FROM student_preferences"),
                org.mockito.ArgumentMatchers
                        .<RowMapper<PreferenceView>>any(),
                eq(STUDENT_ID),
                eq(TERM_ID),
                eq(TERM_ID),
                eq(2),
                eq(2L)
        )).thenAnswer(invocation -> {

            RowMapper<PreferenceView> mapper =
                    invocation.getArgument(1);

            return List.of(mapper.mapRow(row, 0));
        });

        var result = service.mine(
                auth(),
                TERM_ID,
                1,
                2
        );

        assertEquals(3, result.totalElements());
        assertEquals(2, result.totalPages());
        assertEquals(1, result.page());
        assertEquals(1, result.content().size());

        PreferenceView item =
                result.content().getFirst();

        assertEquals(
                PREFERENCE_ID,
                item.preferenceId()
        );

        assertEquals(
                STUDENT_ID,
                item.studentUserId()
        );

        assertEquals("SUBMITTED", item.status());
        assertEquals(1L, item.version());
    }

    // TC02: Sinh vien chua co nguyen vong

    @Test
    @DisplayName("TC02 - Danh sach nguyen vong rong")
    void emptyPreferenceListIsReturned() {

        grantStudentAccess();

        when(jdbc.queryForObject(
                contains("SELECT COUNT(*) FROM student_preferences"),
                eq(Long.class),
                eq(STUDENT_ID),
                eq(TERM_ID),
                eq(TERM_ID)
        )).thenReturn(0L);

        when(jdbc.query(
                contains("SELECT * FROM student_preferences"),
                org.mockito.ArgumentMatchers
                        .<RowMapper<PreferenceView>>any(),
                eq(STUDENT_ID),
                eq(TERM_ID),
                eq(TERM_ID),
                eq(25),
                eq(0L)
        )).thenReturn(List.of());

        var result = service.mine(
                auth(),
                TERM_ID,
                0,
                25
        );

        assertTrue(result.content().isEmpty());

        assertEquals(0, result.totalElements());

        assertEquals(0, result.totalPages());
    }

    // TC03: Phan trang khong hop le

    @Test
    @DisplayName("TC03 - Tu choi phan trang sai")
    void invalidPaginationIsRejected() {

        OperationFailure negativePage = assertThrows(
                OperationFailure.class,
                () -> service.mine(
                        auth(),
                        TERM_ID,
                        -1,
                        25
                )
        );

        assertEquals(400, negativePage.status);

        assertEquals(
                "INVALID_PAGINATION",
                negativePage.code
        );

        OperationFailure invalidSize = assertThrows(
                OperationFailure.class,
                () -> service.mine(
                        auth(),
                        TERM_ID,
                        0,
                        101
                )
        );

        assertEquals(400, invalidSize.status);

        assertEquals(
                "INVALID_PAGINATION",
                invalidSize.code
        );

        verifyNoInteractions(jdbc);
    }

    // TC04: Sinh vien khong thuoc hoc ky

    @Test
    @DisplayName("TC04 - Tu choi hoc ky khong hop le")
    void unlinkedTermIsRejected() {

        when(studentTerms.schoolOfLinkedTerm(
                STUDENT_ID,
                TERM_ID
        )).thenReturn(Optional.empty());

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> service.mine(
                        auth(),
                        TERM_ID,
                        0,
                        25
                )
        );

        assertEquals(404, failure.status);

        assertEquals(
                "RESOURCE_NOT_FOUND",
                failure.code
        );

        verifyNoInteractions(jdbc);
    }

    // TC05: Khong co quyen truy cap

    @Test
    @DisplayName("TC05 - Tu choi sinh vien khong co quyen")
    void unauthorizedStudentIsRejected() {

        when(studentTerms.schoolOfLinkedTerm(
                STUDENT_ID,
                TERM_ID
        )).thenReturn(Optional.of(SCHOOL_ID));

        when(authorization.hasOrganization(
                any(Authentication.class),
                eq(SCHOOL_ID),
                eq(Role.STUDENT),
                eq(PERMISSION)
        )).thenReturn(false);

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> service.mine(
                        auth(),
                        TERM_ID,
                        0,
                        25
                )
        );

        assertEquals(403, failure.status);

        assertEquals("ACCESS_DENIED", failure.code);

        verify(audit).securityDenied(
                STUDENT_ID,
                "AUTHORIZATION_DENIED"
        );

        verifyNoInteractions(jdbc);
    }

    // TC06: Du lieu rut nguyen vong khong hop le

    @Test
    @DisplayName("TC06 - Tu choi du lieu rut nguyen vong sai")
    void invalidWithdrawalInputIsRejected() {

        WithdrawPreference invalidReason =
                new WithdrawPreference(
                        "WITHDRAW",
                        PREFERENCE_ID,
                        1L,
                        "invalid reason"
                );

        OperationFailure reasonFailure = assertThrows(
                OperationFailure.class,
                () -> service.withdraw(
                        auth(),
                        REQUEST_KEY,
                        invalidReason
                )
        );

        assertEquals(400, reasonFailure.status);

        assertEquals(
                "SCHEMA_VALIDATION",
                reasonFailure.code
        );

        WithdrawPreference invalidVersion =
                new WithdrawPreference(
                        "WITHDRAW",
                        PREFERENCE_ID,
                        0L,
                        "STUDENT_WITHDREW"
                );

        OperationFailure versionFailure = assertThrows(
                OperationFailure.class,
                () -> service.withdraw(
                        auth(),
                        REQUEST_KEY,
                        invalidVersion
                )
        );

        assertEquals(400, versionFailure.status);

        assertEquals(
                "SCHEMA_VALIDATION",
                versionFailure.code
        );

        verifyNoInteractions(jdbc, operations);
    }

    // TC07: Nguyen vong vua duoc nha truong xet
    // trong luc sinh vien thuc hien rut

    @Test
    @DisplayName("TC07 - Khong rut khi nguyen vong vua duoc xet")
    void reviewedPreferenceCannotBeWithdrawn()
            throws SQLException {

        grantStudentAccess();

        ResultSet submitted =
                preferenceRow("SUBMITTED", 1L);

        ResultSet reviewed =
                preferenceRow("REVIEWED", 2L);

        when(jdbc.query(
                eq(LOCK_SQL),
                org.mockito.ArgumentMatchers
                        .<RowMapper<Object>>any(),
                eq(PREFERENCE_ID)
        )).thenAnswer(invocation -> {

            RowMapper<Object> mapper =
                    invocation.getArgument(1);

            return List.of(
                    mapper.mapRow(submitted, 0)
            );

        }).thenAnswer(invocation -> {

            RowMapper<Object> mapper =
                    invocation.getArgument(1);

            return List.of(
                    mapper.mapRow(reviewed, 0)
            );
        });

        when(operations.execute(
                any(OperationLedger.Command.class),
                eq(PreferenceView.class),
                org.mockito.ArgumentMatchers
                        .<Supplier<PreferenceView>>any(),
                org.mockito.ArgumentMatchers
                        .<Function<PreferenceView, String>>any()
        )).thenAnswer(invocation -> {

            Supplier<PreferenceView> mutation =
                    invocation.getArgument(2);

            return mutation.get();
        });

        WithdrawPreference request =
                new WithdrawPreference(
                        "WITHDRAW",
                        PREFERENCE_ID,
                        1L,
                        "STUDENT_WITHDREW"
                );

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> service.withdraw(
                        auth(),
                        REQUEST_KEY,
                        request
                )
        );

        assertEquals(409, failure.status);

        assertEquals(
                "PREFERENCE_REVIEWED",
                failure.code
        );

        verify(jdbc, times(2)).query(
                eq(LOCK_SQL),
                org.mockito.ArgumentMatchers
                        .<RowMapper<Object>>any(),
                eq(PREFERENCE_ID)
        );

        verifyNoMoreInteractions(jdbc);
    }
}