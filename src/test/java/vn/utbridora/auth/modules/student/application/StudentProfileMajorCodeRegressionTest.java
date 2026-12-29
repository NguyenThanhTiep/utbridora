package vn.utbridora.auth.modules.student.application;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.files.FileReadPort;
import vn.utbridora.auth.contracts.profile.ProfileAccessPort;
import vn.utbridora.auth.modules.student.persistence.StudentProfileRepository;
import vn.utbridora.auth.modules.student.persistence.StudentProfileRepository.ProfileRow;
import vn.utbridora.auth.modules.student.persistence.StudentProfileRepository.TermRow;
import vn.utbridora.auth.modules.student.port.StudentProfileProjectionPort.Projection;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class StudentProfileMajorCodeRegressionTest {
    private static final String USER = "11111111-1111-4111-8111-111111111111";
    private static final String SCHOOL = "22222222-2222-4222-8222-222222222222";
    private static final String TERM = "33333333-3333-4333-8333-333333333333";
    private static final String PROFILE = "44444444-4444-4444-8444-444444444444";
    private final StudentProfileRepository profiles = mock(StudentProfileRepository.class);

    @Test void excludedMajorIsAbsentFromBothTypedAndWireProjections() {
        var projection = read(List.of("skills"), Optional.of(new TermRow(SCHOOL, "SE", true)));
        assertNull(projection.data().majorCode());
        assertFalse(projection.data().wire().containsKey("majorCode"));
        assertEquals(List.of("skills"), projection.allowedFields());
    }

    @Test void explicitlyAllowedMajorRemainsInTheTypedAndWireProjections() {
        var projection = read(List.of("skills", "majorCode"), Optional.of(new TermRow(SCHOOL, "SE", true)));
        assertEquals("SE", projection.data().majorCode());
        assertEquals("SE", projection.data().wire().get("majorCode"));
        verify(profiles).findTerm(PROFILE, TERM);
    }

    @Test void allowedButMissingTermIsPresentAsNullInsteadOfInventingAMajor() {
        var projection = read(List.of("majorCode"), Optional.empty());
        assertNull(projection.data().majorCode());
        assertTrue(projection.data().wire().containsKey("majorCode"));
        assertNull(projection.data().wire().get("majorCode"));
    }

    @Test void allowedTermWithoutMajorKeepsTheEmptyValueNull() {
        var projection = read(List.of("majorCode"), Optional.of(new TermRow(SCHOOL, null, true)));
        assertNull(projection.data().majorCode());
        assertTrue(projection.data().wire().containsKey("majorCode"));
    }

    @SuppressWarnings("unchecked")
    private Projection read(List<String> allowed, Optional<TermRow> term) {
        var jdbc = mock(JdbcTemplate.class);
        var access = mock(ProfileAccessPort.class);
        var audit = mock(AuditService.class);
        ObjectProvider<FileReadPort> files = mock(ObjectProvider.class);
        var auth = new TestingAuthenticationToken(new AppPrincipal(USER, "viewer@example.test", "", 1L, List.of()), null, "ROLE_USER");
        var actor = ActorContext.fromAuthenticatedWorkflow(auth, SCHOOL);
        var query = new ProfileAccessPort.Query(USER, TERM, null, List.of("skills", "majorCode"), "PROPOSAL_REVIEW");
        when(access.decide(actor, query)).thenReturn(new ProfileAccessPort.Decision(true, allowed,
            Instant.parse("2027-01-01T00:00:00Z"), 1L, 1L, 1L, "OK"));
        when(jdbc.queryForList(contains("student_term_eligibilities"), eq(String.class), eq(USER), eq(TERM)))
            .thenReturn(List.of(SCHOOL));
        when(profiles.lockByUser(USER)).thenReturn(Optional.of(new ProfileRow(PROFILE, USER, null, null, true, 1L)));
        when(profiles.findTerm(PROFILE, TERM)).thenReturn(term);
        when(profiles.skills(PROFILE)).thenReturn(List.of());
        when(profiles.customSkills(PROFILE)).thenReturn(List.of());
        return new StudentProfileProjectionService(profiles, jdbc, access, audit, files, mock(StudentAcademicIdentity.class))
            .readAllowed(actor, query);
    }
}
