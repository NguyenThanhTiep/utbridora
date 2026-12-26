
package vn.utbridora.auth;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

import org.mockito.ArgumentMatchers;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.cooperation.application.CooperationService;
import vn.utbridora.auth.modules.cooperation.application.CooperationService.OpportunityView;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DateRange;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService.PreferenceView;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService.SubmitPreference;
import vn.utbridora.auth.modules.student.application.StudentTermScopePort;
import vn.utbridora.auth.modules.student.port.StudentOpportunityPort;
import vn.utbridora.auth.modules.student.port.StudentOpportunityPort.OpportunityRef;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.StudentTermLinkService;
import vn.utbridora.auth.user.Role;

import java.sql.ResultSet;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BasicStudentOpportunityTest {

    private static final String STUDENT = id(6);
    private static final String SCHOOL = id(11);
    private static final String TERM = id(21);
    private static final String JAVA = id(81);
    private static final String DATA = id(82);
    private static final String BACKEND = id(83);
    private static final String KEY = id(91);

    private static final String TERM_SQL =
            "SELECT school_org_id FROM terms WHERE id=?";

    @Mock
    private JdbcTemplate jdbc;

    @Mock
    private AuthorizationPolicy access;

    @Mock
    private StudentTermLinkService terms;

    @Mock
    private StudentTermScopePort preferenceTerms;

    @Mock
    private StudentOpportunityPort published;

    @Mock
    private OperationLedger ledger;

    @Mock
    private AuditService audit;

    @InjectMocks
    private CooperationService service;

    @InjectMocks
    private StudentPreferenceService preferences;

    private Authentication auth;

    private static String id(int n) {
        return "00000000-0000-4000-8000-"
                + String.format("%012d", n);
    }

    // Khoi tao tai khoan sinh vien
    @BeforeEach
    void setUp() {

        var principal = new AppPrincipal(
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
    }

    // Tao du lieu co hoi thuc tap
    private OpportunityView opportunity(
            String oid,
            String title,
            String company,
            String major,
            String enterprise
    ) {

        return new OpportunityView(
                oid,
                oid,
                id(31),
                SCHOOL,
                enterprise,
                TERM,
                company,
                title,
                List.of(major),
                new DateRange(
                        LocalDate.of(2027, 1, 1),
                        LocalDate.of(2027, 5, 31)
                ),
                "QA benefits",
                "Dong Nai",
                Instant.parse("2020-01-01T00:00:00Z"),
                Instant.parse("2099-01-01T00:00:00Z"),
                1L
        );
    }

    private List<OpportunityView> fixtures() {

        return List.of(
                opportunity(
                        JAVA,
                        "Java Internship",
                        "Company A",
                        "SE",
                        id(12)
                ),
                opportunity(
                        DATA,
                        "Data Analyst",
                        "Company B",
                        "IS",
                        id(13)
                ),
                opportunity(
                        BACKEND,
                        "Java Backend",
                        "Company C",
                        "SE",
                        id(14)
                )
        );
    }

    private void termExists() {

        when(jdbc.queryForList(
                TERM_SQL,
                String.class,
                TERM
        )).thenReturn(List.of(SCHOOL));
    }

    private void allowRead() {

        when(access.holdOrganization(
                auth,
                SCHOOL,
                Role.STUDENT,
                "student_profile:self:read"
        )).thenReturn(true);

        when(terms.linked(
                STUDENT,
                SCHOOL,
                TERM
        )).thenReturn(true);
    }

    private void loadRows(List<OpportunityView> rows) {

        when(jdbc.query(
                startsWith("SELECT c.*,d.data_json"),
                ArgumentMatchers.<RowMapper<OpportunityView>>any(),
                any(Object[].class)
        )).thenReturn(rows);
    }

    private void listSetup() {

        termExists();
        allowRead();
        loadRows(fixtures());
    }

    private void error(
            int status,
            String code,
            org.junit.jupiter.api.function.Executable action
    ) {

        var e = assertThrows(
                OperationFailure.class,
                action
        );

        assertEquals(status, e.status);
        assertEquals(code, e.code);
    }

    // TC01: Lay danh sach co hoi thuc tap
    @Test
    void listOpenOpportunities() {

        listSetup();

        var result = service.opportunities(
                auth, TERM, null, null, null, 0, 25
        );

        assertEquals(3, result.totalElements());
        assertEquals(3, result.content().size());

        assertEquals(
                JAVA,
                result.content().getFirst().opportunityId()
        );

        verify(jdbc).query(
                contains(
                        "c.state='APPROVED' AND d.soft_deleted_at IS NULL AND "
                        + "c.published_at<=UTC_TIMESTAMP(6) "
                        + "AND UTC_TIMESTAMP(6)<c.closed_at"
                ),
                ArgumentMatchers.<RowMapper<OpportunityView>>any(),
                eq(SCHOOL),
                eq(TERM),
                isNull(),
                isNull()
        );
    }

    // TC02: Tim kiem theo vi tri va doanh nghiep
    @Test
    void searchTitleAndCompany() {

        listSetup();

        var titles = service.opportunities(
                auth, TERM, "  JAVA  ", null, null, 0, 25
        );

        var company = service.opportunities(
                auth, TERM, "company b", null, null, 0, 25
        );

        assertEquals(2, titles.totalElements());
        assertEquals(1, company.totalElements());

        assertEquals(
                DATA,
                company.content().getFirst().opportunityId()
        );
    }

    // TC03: Loc co hoi theo nganh hoc
    @Test
    void filterByMajor() {

        listSetup();

        var result = service.opportunities(
                auth, TERM, null, "IS", null, 0, 25
        );

        assertEquals(1, result.totalElements());

        assertEquals(
                DATA,
                result.content().getFirst().opportunityId()
        );
    }

    // TC04: Ket hop bo loc va khong co ket qua
    @Test
    void combinedFiltersAndEmptyResult() {

        listSetup();

        var found = service.opportunities(
                auth, TERM, "Java", "SE", null, 0, 25
        );

        var empty = service.opportunities(
                auth, TERM, "Java", "IS", null, 0, 25
        );

        assertEquals(2, found.totalElements());
        assertTrue(empty.content().isEmpty());
        assertEquals(0, empty.totalElements());
        assertEquals(0, empty.totalPages());
    }

    // TC05: Kiem tra phan trang sau khi loc
    @Test
    void paginationAfterFilter() {

        listSetup();

        var first = service.opportunities(
                auth, TERM, "Java", "SE", null, 0, 1
        );

        var second = service.opportunities(
                auth, TERM, "Java", "SE", null, 1, 1
        );

        assertEquals(2, first.totalElements());
        assertEquals(2, first.totalPages());

        assertEquals(
                JAVA,
                first.content().getFirst().opportunityId()
        );

        assertEquals(
                BACKEND,
                second.content().getFirst().opportunityId()
        );
    }

    // TC06: Xem chi tiet co hoi thuc tap
    @Test
    void opportunityDetail() {

        allowRead();

        loadRows(List.of(fixtures().getFirst()));

        var result = service.opportunity(auth, JAVA);

        assertEquals(JAVA, result.opportunityId());
        assertEquals("Java Internship", result.title());
        assertEquals(SCHOOL, result.schoolOrgId());
        assertEquals(TERM, result.termId());
    }

    // TC07: Co hoi khong ton tai hoac khong kha dung
    @Test
    void missingOpportunityIsDenied() {

        loadRows(List.of());

        error(
                404,
                "RESOURCE_NOT_FOUND",
                () -> service.opportunity(auth, JAVA)
        );

        verifyNoInteractions(access, terms);
    }

    // TC08: Ky thuc tap khong ton tai
    @Test
    void unknownTermIsDenied() {

        when(jdbc.queryForList(
                TERM_SQL,
                String.class,
                TERM
        )).thenReturn(List.of());

        error(
                404,
                "RESOURCE_NOT_FOUND",
                () -> service.opportunities(
                        auth, TERM, null, null, null, 0, 25
                )
        );

        verifyNoInteractions(access, terms);
    }

    // TC09: Nguoi dung khong co quyen sinh vien
    @Test
    void userWithoutStudentPermissionIsDenied() {

        termExists();

        error(
                404,
                "RESOURCE_NOT_FOUND",
                () -> service.opportunities(
                        auth, TERM, null, null, null, 0, 25
                )
        );

        verifyNoInteractions(terms);
    }

    // TC10: Sinh vien khong thuoc ky thuc tap
    @Test
    void studentOutsideTermIsDenied() {

        termExists();

        when(access.holdOrganization(
                auth,
                SCHOOL,
                Role.STUDENT,
                "student_profile:self:read"
        )).thenReturn(true);

        error(
                404,
                "RESOURCE_NOT_FOUND",
                () -> service.opportunities(
                        auth, TERM, null, null, null, 0, 25
                )
        );

        verify(terms).linked(
                STUDENT,
                SCHOOL,
                TERM
        );
    }

    // TC11: Tham so phan trang va tim kiem khong hop le
    @Test
    void invalidFiltersAreRejected() {

        error(
                400,
                "INVALID_PAGINATION",
                () -> service.opportunities(
                        auth, TERM, null, null, null, 0, 0
                )
        );

        error(
                400,
                "SCHEMA_VALIDATION",
                () -> service.opportunities(
                        auth, "invalid-id", null, null, null, 0, 25
                )
        );

        error(
                400,
                "SCHEMA_VALIDATION",
                () -> service.opportunities(
                        auth, TERM, "x".repeat(151), null, null, 0, 25
                )
        );

        verifyNoInteractions(jdbc, access, terms);
    }

    private SubmitPreference submit(
            String message,
            int expectedIntent
    ) {

        return new SubmitPreference(
                "SUBMIT",
                JAVA,
                message,
                expectedIntent
        );
    }

    // TC12: Du lieu gui nguyen vong khong hop le
    @Test
    void invalidPreferenceInputIsRejected() {

        error(
                400,
                "SCHEMA_VALIDATION",
                () -> preferences.submit(
                        auth,
                        KEY,
                        new SubmitPreference(
                                "WRONG", JAVA, "QA", 0
                        )
                )
        );

        error(
                400,
                "SCHEMA_VALIDATION",
                () -> preferences.submit(
                        auth, KEY, submit("QA", -1)
                )
        );

        error(
                400,
                "SCHEMA_VALIDATION",
                () -> preferences.submit(
                        auth, KEY, submit("x".repeat(1001), 0)
                )
        );

        verifyNoInteractions(jdbc, published, ledger);
    }

    // TC13: Gui nguyen vong cho co hoi khong kha dung
    @Test
    void unavailableOpportunityCannotReceivePreference() {

        when(published.publishedForStudent(
                auth,
                JAVA
        )).thenReturn(Optional.empty());

        error(
                404,
                "RESOURCE_NOT_FOUND",
                () -> preferences.submit(
                        auth, KEY, submit("QA", 0)
                )
        );

        verifyNoInteractions(jdbc, ledger);
    }

    private void preferenceSetup(boolean closed) {

        when(published.publishedForStudent(
                auth,
                JAVA
        )).thenReturn(
                Optional.of(
                        new OpportunityRef(
                                JAVA,
                                SCHOOL,
                                id(12),
                                TERM,
                                Instant.now().minusSeconds(7200),
                                closed
                                        ? Instant.now().minusSeconds(60)
                                        : Instant.now().plusSeconds(7200),
                                1L
                        )
                )
        );

        when(preferenceTerms.schoolOfLinkedTerm(
                STUDENT,
                TERM
        )).thenReturn(Optional.of(SCHOOL));

        when(access.hasOrganization(
                auth,
                SCHOOL,
                Role.STUDENT,
                "student:preference:self:manage"
        )).thenReturn(true);

        when(ledger.execute(
                any(OperationLedger.Command.class),
                eq(PreferenceView.class),
                any(),
                any()
        )).thenAnswer(
                call -> call.getArgument(2, Supplier.class).get()
        );
    }

    // TC14: Khong gui nguyen vong khi co hoi het han
    @Test
    void expiredOpportunityCannotReceivePreference() {

        preferenceSetup(true);

        error(
                409,
                "OPPORTUNITY_CLOSED",
                () -> preferences.submit(
                        auth, KEY, submit("QA", 0)
                )
        );

        verifyNoInteractions(jdbc);
    }

    // Gia lap du lieu nguyen vong duoc doc tu database
    private void mockStoredPreference() {

        when(jdbc.query(
                eq("SELECT * FROM student_preferences WHERE preference_id=? FOR UPDATE"),
                ArgumentMatchers.<RowMapper<Object>>any(),
                any(Object[].class)
        )).thenAnswer(call -> {

            String prefId = call.getArgument(2);

            RowMapper<?> mapper = call.getArgument(1);

            ResultSet row = mock(ResultSet.class);

            when(row.getString(anyString())).thenAnswer(r -> {

                String column = r.getArgument(0);

                return switch (column) {
                    case "preference_id" -> prefId;
                    case "student_user_id" -> STUDENT;
                    case "school_org_id" -> SCHOOL;
                    case "term_id" -> TERM;
                    case "opportunity_id" -> JAVA;
                    case "status" -> "SUBMITTED";
                    case "message" -> "QA note";
                    default -> null;
                };
            });

            when(row.getInt("intent_version"))
                    .thenReturn(1);

            when(row.getLong("version"))
                    .thenReturn(1L);

            when(row.getObject(
                    anyString(),
                    eq(LocalDateTime.class)
            )).thenAnswer(r ->
                    "intent_created_at".equals(r.getArgument(0))
                            ? LocalDateTime.of(2026, 12, 26, 10, 0)
                            : null
            );

            return List.of(mapper.mapRow(row, 0));
        });
    }

    // TC15: Gui nguyen vong hop le
    @Test
    void validPreferenceCreatesSubmittedIntent() {

        preferenceSetup(false);

        when(jdbc.queryForList(
                startsWith("SELECT preference_id FROM student_preferences"),
                eq(String.class),
                eq(STUDENT),
                eq(JAVA),
                eq(TERM)
        )).thenReturn(List.of());

        mockStoredPreference();

        var result = preferences.submit(
                auth,
                KEY,
                submit("  QA note  ", 0)
        );

        assertEquals("SUBMITTED", result.status());
        assertEquals(1, result.intentVersion());
        assertEquals(JAVA, result.opportunityId());
        assertEquals(STUDENT, result.studentUserId());
        assertEquals("QA note", result.message());

        verify(jdbc).update(
                startsWith("INSERT INTO student_preferences("),
                eq(result.preferenceId()),
                eq(STUDENT),
                eq(SCHOOL),
                eq(TERM),
                eq(JAVA),
                eq("QA note"),
                any(),
                any(),
                any()
        );

        verify(jdbc).update(
                startsWith("INSERT INTO student_preference_history("),
                any(Object[].class)
        );
    }

    // TC16: Tu choi gui trung hoac sai phien ban nguyen vong
    @Test
    void duplicatePreferenceIsRejected() {

        preferenceSetup(false);

        when(jdbc.queryForList(
                startsWith("SELECT preference_id FROM student_preferences"),
                eq(String.class),
                eq(STUDENT),
                eq(JAVA),
                eq(TERM)
        )).thenReturn(List.of(id(99)));

        mockStoredPreference();

        error(
                409,
                "STATE_CONFLICT",
                () -> preferences.submit(
                        auth, KEY, submit("QA", 1)
                )
        );

        error(
                409,
                "VERSION_CONFLICT",
                () -> preferences.submit(
                        auth, KEY, submit("QA", 0)
                )
        );

        verify(jdbc, never()).update(
                anyString(),
                any(Object[].class)
        );
    }
}
