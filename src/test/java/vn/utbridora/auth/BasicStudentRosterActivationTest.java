package vn.utbridora.auth;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.student.StudentRosterController;
import vn.utbridora.auth.student.StudentRosterQueryService;
import vn.utbridora.auth.student.dto.StudentRosterDto;

import vn.utbridora.auth.tokens.InvitationClaims;
import vn.utbridora.auth.tokens.InvitationClaims.Claim;
import vn.utbridora.auth.tokens.OneTimeToken;
import vn.utbridora.auth.tokens.RosterAccountActivation;
import vn.utbridora.auth.tokens.TokenRepository;

import vn.utbridora.auth.modules.student.port.StudentRosterProvisionPort;
import vn.utbridora.auth.modules.student.port.StudentRosterProvisionPort.RosterForActivation;

import vn.utbridora.auth.organization.MembershipRepository;

import vn.utbridora.auth.user.UserAccount;
import vn.utbridora.auth.user.UserRepository;
import vn.utbridora.auth.user.AccountStatus;

import vn.utbridora.auth.operations.OperationFailure;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@DisplayName("Kiem thu danh sach va kich hoat sinh vien")
class BasicStudentRosterActivationTest {

    private StudentRosterQueryService rosterQuery;

    private StudentRosterController controller;

    private InvitationClaims claims;

    private StudentRosterProvisionPort rosters;

    private UserRepository users;

    private MembershipRepository memberships;

    private TokenRepository tokens;

    private PasswordEncoder passwords;

    private AuditService audit;

    private JdbcTemplate jdbc;

    private RosterAccountActivation activation;

    private static final String SCHOOL_ID =
            "00000000-0000-4000-8000-000000000011";

    private static final String ROSTER_ID =
            "00000000-0000-4000-8000-000000000021";

    private static final String USER_ID =
            "00000000-0000-4000-8000-000000000031";

    private static final String CLAIM_ID =
            "00000000-0000-4000-8000-000000000041";

    private static final String TOKEN_ID =
            "00000000-0000-4000-8000-000000000051";

    private static final String EMAIL =
            "student@example.test";

    private static final Instant NOW =
            Instant.parse("2026-12-28T08:00:00Z");

    @BeforeEach
    void setUp() {

        rosterQuery = mock(
                StudentRosterQueryService.class
        );

        controller = new StudentRosterController(
                rosterQuery
        );

        claims = mock(InvitationClaims.class);

        rosters = mock(
                StudentRosterProvisionPort.class
        );

        users = mock(UserRepository.class);

        memberships = mock(
                MembershipRepository.class
        );

        tokens = mock(TokenRepository.class);

        passwords = mock(PasswordEncoder.class);

        audit = mock(AuditService.class);

        jdbc = mock(JdbcTemplate.class);

        activation = new RosterAccountActivation(
                claims,
                rosters,
                users,
                memberships,
                tokens,
                passwords,
                audit,
                jdbc,
                Clock.fixed(NOW, ZoneOffset.UTC)
        );
    }

    private StudentRosterDto student(
            String id,
            String term
    ) {

        return new StudentRosterDto(
                id,
                SCHOOL_ID,
                "22520001",
                USER_ID,
                "Sinh vien QA",
                EMAIL,
                "SE",
                term,
                NOW
        );
    }

    private OneTimeToken token() {

        OneTimeToken token = new OneTimeToken();

        token.id = TOKEN_ID;

        token.email = EMAIL;

        token.tokenHash = "a".repeat(64);

        token.purpose =
                OneTimeToken.Purpose.INVITATION;

        token.expiresAt = NOW.plusSeconds(3600);

        return token;
    }

    private Claim claim(
            String context,
            String expectedUser
    ) {

        return new Claim(
                CLAIM_ID,
                EMAIL,
                context,
                SCHOOL_ID,
                ROSTER_ID,
                null,
                expectedUser,
                null,
                "PENDING",
                1L,
                1L,
                TOKEN_ID,
                NOW
        );
    }

    // TC01: Lay danh sach khi bo loc hoc ky trong

    @Test
    @DisplayName("TC01 - Danh sach sinh vien khi hoc ky trong")
    void blankTermReturnsStudentList() {

        StudentRosterDto first =
                student("r1", "HK1-2026");

        StudentRosterDto second =
                student("r2", "HK2-2026");

        when(rosterQuery.findBySchool(SCHOOL_ID))
                .thenReturn(List.of(first, second));

        var result = controller.list(
                SCHOOL_ID,
                "   "
        );

        assertEquals(2, result.size());

        assertEquals(
                List.of(first, second),
                result
        );

        verify(rosterQuery)
                .findBySchool(SCHOOL_ID);
    }

    // TC02: Hoc ky khong ton tai

    @Test
    @DisplayName("TC02 - Hoc ky khong ton tai")
    void unknownTermReturnsEmptyList() {

        when(rosterQuery.findBySchool(SCHOOL_ID))
                .thenReturn(List.of(
                        student("r1", "HK1-2026"),
                        student("r2", "HK2-2026")
                ));

        var result = controller.list(
                SCHOOL_ID,
                "HK99-2026"
        );

        assertTrue(result.isEmpty());
    }

    // TC03: Loi moi khong thuoc roster

    @Test
    @DisplayName("TC03 - Bo qua loi moi khong thuoc roster")
    void nonRosterInvitationIsIgnored() {

        when(claims.lockEmail(EMAIL))
                .thenReturn(claim("LEGACY", null));

        boolean result = activation.accept(
                token(),
                "Sinh vien QA",
                "Synthetic-QA-Password-123"
        );

        assertFalse(result);

        verifyNoInteractions(
                users,
                rosters,
                memberships,
                tokens,
                passwords
        );
    }

    // TC04: Token het han

    @Test
    @DisplayName("TC04 - Tu choi ma kich hoat het han")
    void expiredActivationTokenIsRejected() {

        OneTimeToken candidate = token();

        candidate.expiresAt = NOW.minusSeconds(1);

        when(claims.lockEmail(EMAIL))
                .thenReturn(claim("ROSTER", null));

        doThrow(new OperationFailure(
                422,
                "TOKEN_EXPIRED",
                "Token expired",
                null
        )).when(claims)
                .requireCurrentToken(candidate.tokenHash);

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> activation.accept(
                        candidate,
                        "Sinh vien QA",
                        "Synthetic-QA-Password-123"
                )
        );

        assertEquals(422, failure.status);

        assertEquals(
                "TOKEN_EXPIRED",
                failure.code
        );

        verifyNoInteractions(
                users,
                rosters,
                memberships,
                tokens,
                passwords
        );
    }

    // TC05: Tai khoan da kich hoat

    @Test
    @DisplayName("TC05 - Khong kich hoat lai tai khoan ACTIVE")
    void activeAccountCannotBeActivatedAgain() {

        when(claims.lockEmail(EMAIL))
                .thenReturn(
                        claim("ROSTER", USER_ID)
                );

        UserAccount user = new UserAccount();

        user.id = USER_ID;

        user.email = EMAIL;

        user.status = AccountStatus.ACTIVE;

        when(users.findByEmailForUpdate(EMAIL))
                .thenReturn(Optional.of(user));

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> activation.accept(
                        token(),
                        "Sinh vien QA",
                        "Synthetic-QA-Password-123"
                )
        );

        assertEquals(409, failure.status);

        assertEquals(
                "ACTIVATION_NOT_PENDING",
                failure.code
        );

        verify(users, never())
                .saveAndFlush(any(UserAccount.class));

        verifyNoInteractions(
                rosters,
                memberships,
                passwords
        );
    }

    // TC06: ID tai khoan khong khop loi moi

    @Test
    @DisplayName("TC06 - Tu choi sai danh tinh tai khoan")
    void mismatchedAccountIsRejected() {

        when(claims.lockEmail(EMAIL))
                .thenReturn(
                        claim("ROSTER", USER_ID)
                );

        UserAccount user = new UserAccount();

        user.id =
                "00000000-0000-4000-8000-000000000999";

        user.email = EMAIL;

        user.status =
                AccountStatus.PENDING_ACTIVATION;

        when(users.findByEmailForUpdate(EMAIL))
                .thenReturn(Optional.of(user));

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> activation.accept(
                        token(),
                        "Sinh vien QA",
                        "Synthetic-QA-Password-123"
                )
        );

        assertEquals(409, failure.status);

        assertEquals(
                "ACTIVATION_NOT_PENDING",
                failure.code
        );

        verify(users, never())
                .saveAndFlush(any(UserAccount.class));

        verifyNoInteractions(
                rosters,
                memberships,
                passwords
        );
    }

    // TC07: Ho ten kich hoat khong hop le

    @Test
    @DisplayName("TC07 - Tu choi ho ten de trong")
    void blankDisplayNameIsRejected() {

        when(claims.lockEmail(EMAIL))
                .thenReturn(
                        claim("ROSTER", null)
                );

        when(users.findByEmailForUpdate(EMAIL))
                .thenReturn(Optional.empty());

        when(rosters.readForActivation(
                any(),
                eq(ROSTER_ID)
        )).thenReturn(
                new RosterForActivation(
                        ROSTER_ID,
                        1L,
                        SCHOOL_ID,
                        "22520001",
                        EMAIL,
                        null,
                        List.of()
                )
        );

        OperationFailure failure = assertThrows(
                OperationFailure.class,
                () -> activation.accept(
                        token(),
                        "   ",
                        "Synthetic-QA-Password-123"
                )
        );

        assertEquals(400, failure.status);

        assertEquals(
                "SCHEMA_VALIDATION",
                failure.code
        );

        verify(users, never())
                .saveAndFlush(any(UserAccount.class));

        verify(rosters, never())
                .bindActivatedUser(any(), any());

        verifyNoInteractions(
                memberships,
                tokens,
                passwords,
                audit,
                jdbc
        );
    }
}