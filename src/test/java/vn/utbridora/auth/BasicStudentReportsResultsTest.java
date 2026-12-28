package vn.utbridora.auth;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import vn.utbridora.auth.audit.AuditService;

import vn.utbridora.auth.modules.internship.api.ReportDtos.ReportQuery;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.*;
import vn.utbridora.auth.modules.internship.api.GradeDtos.*;

import vn.utbridora.auth.modules.internship.application.WeeklyReportService;
import vn.utbridora.auth.modules.internship.application.WeeklyReportPorts.*;
import vn.utbridora.auth.modules.internship.application.GradeService;

import vn.utbridora.auth.modules.internship.domain.WeeklyReport;
import vn.utbridora.auth.modules.internship.domain.WeeklyReport.State;

import vn.utbridora.auth.modules.internship.infrastructure.GradeAccess;
import vn.utbridora.auth.modules.internship.infrastructure.JdbcEvaluationStore;
import vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime.CaseRef;

import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.student.SchoolRosterVisibilityAdapter;
import vn.utbridora.auth.security.AppPrincipal;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.*;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@DisplayName("Kiem thu trang Bao cao va danh gia")
class BasicStudentReportsResultsTest {

    private WeeklyReportService reports;
    private GradeService grades;

    private Session session;
    private JdbcTemplate jdbc;

    private GradeAccess gradeAccess;
    private JdbcEvaluationStore evaluations;

    private Authentication actor;

    private static UUID id(int number) {
        return UUID.fromString(
                "00000000-0000-4000-8000-"
                + String.format("%012d", number)
        );
    }

    private static final UUID STUDENT = id(6);
    private static final UUID MENTOR = id(7);
    private static final UUID SCHOOL = id(11);
    private static final UUID ENTERPRISE = id(12);
    private static final UUID TERM = id(21);
    private static final UUID CASE = id(31);
    private static final UUID PLACEMENT = id(41);
    private static final UUID EVALUATION = id(51);

    private static final LocalDate START =
            LocalDate.parse("2026-12-07");

    private static final LocalDate END =
            LocalDate.parse("2026-12-31");

    private static final Instant NOW =
            Instant.parse("2026-12-28T08:00:00Z");

    @BeforeEach
    void setUp() {

        AppPrincipal principal = new AppPrincipal(
                STUDENT.toString(),
                "student@example.test",
                null,
                1L,
                List.of()
        );

        actor = UsernamePasswordAuthenticationToken
                .authenticated(
                        principal,
                        null,
                        List.of()
                );

        session = mock(Session.class);

        Cases cases = mock(Cases.class);

        Authority authority = mock(Authority.class);

        Assignments assignments =
                mock(Assignments.class);

        CaseScope scope = new CaseScope(
                CASE,
                PLACEMENT,
                STUDENT,
                SCHOOL,
                ENTERPRISE,
                TERM,
                "IN_PROGRESS",
                "ACTIVE",
                NOW.minusSeconds(7200),
                NOW.minusSeconds(10800),
                START,
                END,
                1L,
                1L
        );

        when(cases.current(CASE))
                .thenReturn(scope);

        when(authority.currentUser(actor))
                .thenReturn(STUDENT);

        UnitOfWork transactions = new UnitOfWork() {

            @Override
            public <T> T execute(
                    Function<Session, T> operation
            ) {
                return operation.apply(session);
            }
        };

        reports = new WeeklyReportService(
                transactions,
                cases,
                authority,
                assignments,
                mock(Files.class),
                mock(Audit.class),
                Clock.fixed(NOW, ZoneOffset.UTC),
                UUID::randomUUID
        );

        jdbc = mock(JdbcTemplate.class);

        gradeAccess = mock(GradeAccess.class);

        evaluations = mock(JdbcEvaluationStore.class);

        CaseRef caseRef = new CaseRef(
                CASE,
                PLACEMENT,
                STUDENT,
                SCHOOL,
                ENTERPRISE,
                TERM,
                "IN_PROGRESS",
                1L
        );

        when(gradeAccess.student(actor, CASE))
                .thenReturn(caseRef);

        grades = new GradeService(
                gradeAccess,
                evaluations,
                jdbc,
                mock(OperationLedger.class),
                mock(AuditService.class),
                mock(SchoolRosterVisibilityAdapter.class)
        );
    }

    private WeeklyReport draft(
            int reportId,
            LocalDate week
    ) {

        WeeklyReport.Content content =
                new WeeklyReport.Content(
                        "Hoan thanh nhiem vu Backend",
                        "Khong co kho khan",
                        "Tiep tuc kiem thu he thong",
                        List.of()
                );

        return WeeklyReport.create(
                id(reportId),
                CASE,
                week,
                START,
                END,
                content
        );
    }

    private void allowGradeVisibility()
            throws SQLException {

        ResultSet schoolRow = mock(ResultSet.class);

        when(schoolRow.getBoolean(1))
                .thenReturn(true);

        when(schoolRow.getLong(2))
                .thenReturn(1L);

        when(jdbc.query(
                contains(
                        "FROM internship_school_result_policies"
                ),
                org.mockito.ArgumentMatchers
                        .<RowMapper<Object>>any(),
                eq(SCHOOL.toString()),
                eq(TERM.toString())
        )).thenAnswer(invocation -> {

            RowMapper<Object> mapper =
                    invocation.getArgument(1);

            return List.of(
                    mapper.mapRow(schoolRow, 0)
            );
        });

        ResultSet hrRow = mock(ResultSet.class);

        when(hrRow.getBoolean(1))
                .thenReturn(true);

        when(hrRow.getLong(2))
                .thenReturn(1L);

        when(jdbc.query(
                contains(
                        "FROM internship_grade_visibility"
                ),
                org.mockito.ArgumentMatchers
                        .<RowMapper<Object>>any(),
                eq(ENTERPRISE.toString()),
                eq(TERM.toString()),
                eq(CASE.toString())
        )).thenAnswer(invocation -> {

            RowMapper<Object> mapper =
                    invocation.getArgument(1);

            return List.of(
                    mapper.mapRow(hrRow, 0)
            );
        });
    }

    private EvaluationDto evaluation(
            EvaluationState state
    ) {

        RubricCriterion criterion =
                new RubricCriterion(
                        "QUALITY",
                        "Chat luong cong viec",
                        new BigDecimal("100")
                );

        RubricTemplate template =
                new RubricTemplate(
                        id(61),
                        1L,
                        List.of(criterion)
                );

        Score score = new Score(
                "QUALITY",
                new BigDecimal("4"),
                "Hoan thanh tot",
                List.of()
        );

        boolean published =
                state == EvaluationState.PUBLISHED;

        return new EvaluationDto(
                EVALUATION,
                CASE,
                template,
                List.of(score),
                new BigDecimal("80.00"),
                state,
                1,
                2L,
                published ? NOW : null,
                published ? "QA_PUBLISHED" : null
        );
    }

    // TC01: Truy xuat bao cao da duoc nhan xet

    @Test
    @DisplayName("TC01 - Truy xuat bao cao da nhan xet")
    void reviewedReportIsReturned() {

        WeeklyReport reviewed = draft(
                101,
                START
        )
        .submit(1L, NOW.minusSeconds(3600))
        .review(
                2L,
                MENTOR,
                "Bao cao dat yeu cau",
                NOW
        );

        when(session.list(
                CASE,
                State.REVIEWED,
                0,
                25
        )).thenReturn(
                new PageSlice(
                        List.of(reviewed),
                        1L
                )
        );

        var result = reports.list(
                actor,
                new ReportQuery(
                        CASE,
                        State.REVIEWED,
                        0,
                        25
                )
        );

        assertEquals(1L, result.totalElements());

        assertEquals(1, result.content().size());

        var report = result.content().getFirst();

        assertEquals(
                State.REVIEWED,
                report.state()
        );

        assertEquals(
                "Hoan thanh nhiem vu Backend",
                report.completedWork()
        );

        assertEquals(
                NOW,
                report.reviewedAt()
        );
    }

    // TC02: So luong bao cao khong nhat quan

    @Test
    @DisplayName("TC02 - Tu choi tong so bao cao sai")
    void inconsistentReportCountIsRejected() {

        WeeklyReport report =
                draft(102, START);

        when(session.list(
                CASE,
                null,
                0,
                25
        )).thenReturn(
                new PageSlice(
                        List.of(report),
                        0L
                )
        );

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> reports.list(
                        actor,
                        new ReportQuery(
                                CASE,
                                null,
                                0,
                                25
                        )
                )
        );

        assertEquals(503, failure.status);

        assertEquals(
                "DEPENDENCY_UNAVAILABLE",
                failure.code
        );
    }

    // TC03: Trang thai sai bo loc

    @Test
    @DisplayName("TC03 - Tu choi bao cao sai trang thai")
    void incorrectReportStatusIsRejected() {

        WeeklyReport draft =
                draft(103, START);

        when(session.list(
                CASE,
                State.REVIEWED,
                0,
                25
        )).thenReturn(
                new PageSlice(
                        List.of(draft),
                        1L
                )
        );

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> reports.list(
                        actor,
                        new ReportQuery(
                                CASE,
                                State.REVIEWED,
                                0,
                                25
                        )
                )
        );

        assertEquals(503, failure.status);

        assertEquals(
                "DEPENDENCY_UNAVAILABLE",
                failure.code
        );
    }

    // TC04: Thu tu bao cao khong hop le

    @Test
    @DisplayName("TC04 - Tu choi thu tu bao cao sai")
    void incorrectReportOrderIsRejected() {

        WeeklyReport older =
                draft(104, START);

        WeeklyReport newer =
                draft(105, START.plusWeeks(1));

        when(session.list(
                CASE,
                null,
                0,
                25
        )).thenReturn(
                new PageSlice(
                        List.of(older, newer),
                        2L
                )
        );

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> reports.list(
                        actor,
                        new ReportQuery(
                                CASE,
                                null,
                                0,
                                25
                        )
                )
        );

        assertEquals(503, failure.status);

        assertEquals(
                "DEPENDENCY_UNAVAILABLE",
                failure.code
        );
    }

    // TC05: Sinh vien chua co diem danh gia

    @Test
    @DisplayName("TC05 - Chua co ket qua danh gia")
    void missingEvaluationIsHidden()
            throws SQLException {

        allowGradeVisibility();

        when(evaluations.idForCase(CASE))
                .thenReturn(null);

        var result = grades.result(
                actor,
                CASE
        );

        assertEquals(
                Visibility.HIDDEN,
                result.visibility()
        );

        assertNull(result.evaluation());

        assertEquals(
                ResultReason.NOT_AVAILABLE,
                result.reasonCode()
        );
    }

    // TC06: Xem diem da cong bo

    @Test
    @DisplayName("TC06 - Xem ket qua da cong bo")
    void publishedEvaluationCanBeRead()
            throws SQLException {

        allowGradeVisibility();

        var root = new JdbcEvaluationStore.Root(
                EVALUATION,
                CASE,
                4L,
                2L
        );

        when(evaluations.idForCase(CASE))
                .thenReturn(EVALUATION);

        when(evaluations.find(
                EVALUATION,
                true
        )).thenReturn(root);

        when(evaluations.version(
                root,
                2L
        )).thenReturn(
                evaluation(EvaluationState.PUBLISHED)
        );

        var result = grades.result(
                actor,
                CASE
        );

        assertEquals(
                Visibility.VISIBLE,
                result.visibility()
        );

        assertNotNull(result.evaluation());

        assertEquals(
                new BigDecimal("80.00"),
                result.evaluation().total100()
        );

        assertEquals(
                EvaluationState.PUBLISHED,
                result.evaluation().state()
        );

        verify(evaluations).version(
                root,
                2L
        );

        verify(evaluations, never())
                .current(root);
    }

    // TC07: Du lieu cong bo tro nham ban nhap

    @Test
    @DisplayName("TC07 - Khong hien thi diem ban nhap")
    void invalidPublishedSnapshotIsRejected()
            throws SQLException {

        allowGradeVisibility();

        var root = new JdbcEvaluationStore.Root(
                EVALUATION,
                CASE,
                4L,
                2L
        );

        when(evaluations.idForCase(CASE))
                .thenReturn(EVALUATION);

        when(evaluations.find(
                EVALUATION,
                true
        )).thenReturn(root);

        when(evaluations.version(
                root,
                2L
        )).thenReturn(
                evaluation(EvaluationState.DRAFT)
        );

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> grades.result(
                        actor,
                        CASE
                )
        );

        assertEquals(
                503,
                failure.status
        );

        assertEquals(
                "DEPENDENCY_UNAVAILABLE",
                failure.code
        );
    }
}