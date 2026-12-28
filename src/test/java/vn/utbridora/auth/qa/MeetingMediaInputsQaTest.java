package vn.utbridora.auth.qa;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.meetings.MeetingInputs;
import vn.utbridora.auth.meetings.MeetingMediaInputs;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.modules.internship.domain.WorkspaceScope;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class MeetingMediaInputsQaTest {

    private static final long MAX_SAFE = 9_007_199_254_740_991L;

    @Test
    void mediaOpenAndRequestEnforceSafeNonNegativeVersionBounds() {
        assertEquals(0L, new MeetingMediaInputs.Open(0L).expectedVersion());
        assertEquals(MAX_SAFE, new MeetingMediaInputs.Request(MAX_SAFE).scheduleVersion());

        assertEquals(400, assertThrows(OperationFailure.class, () -> new MeetingMediaInputs.Open(null)).status);
        assertEquals(400, assertThrows(OperationFailure.class, () -> new MeetingMediaInputs.Open(-1L)).status);
        assertEquals(400, assertThrows(OperationFailure.class, () -> new MeetingMediaInputs.Request(MAX_SAFE + 1L)).status);
    }

    @Test
    void mediaDecisionAndJoinValidateAllowedEnumsAndAdmissionUuid() {
        MeetingMediaInputs.Decision approve = new MeetingMediaInputs.Decision(1L, "APPROVE");
        MeetingMediaInputs.Decision deny = new MeetingMediaInputs.Decision(2L, "DENY");
        UUID admissionId = UUID.randomUUID();
        MeetingMediaInputs.Join join = new MeetingMediaInputs.Join(admissionId, 3L);

        assertEquals("APPROVE", approve.decision());
        assertEquals("DENY", deny.decision());
        assertEquals(admissionId, join.admissionId());

        assertThrows(OperationFailure.class, () -> new MeetingMediaInputs.Decision(1L, "MAYBE"));
        assertThrows(OperationFailure.class, () -> new MeetingMediaInputs.Decision(1L, null));
        assertThrows(OperationFailure.class, () -> new MeetingMediaInputs.Join(null, 1L));
        assertThrows(OperationFailure.class, () -> new MeetingMediaInputs.Join(admissionId, -5L));
    }

    @Test
    void rsvpEnforcesProposeTimeSuggestionContractAndNoteLength() {
        Instant proposed = Instant.parse("2026-07-10T09:00:00Z");
        MeetingInputs.Rsvp accept = new MeetingInputs.Rsvp(1L, "ACCEPT", null, "  Sẽ tham gia đúng giờ  ");
        MeetingInputs.Rsvp propose = new MeetingInputs.Rsvp(2L, "PROPOSE_TIME", proposed, null);

        assertEquals("Sẽ tham gia đúng giờ", accept.note());
        assertEquals(proposed, propose.suggestedStartsAt());

        assertThrows(OperationFailure.class, () -> new MeetingInputs.Rsvp(1L, "ACCEPT", proposed, null));
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Rsvp(1L, "PROPOSE_TIME", null, null));
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Rsvp(1L, "UNKNOWN", null, null));
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Rsvp(1L, "DECLINE", null, "A".repeat(501)));
    }

    @Test
    void cancelAndOwnerValidateReasonCodesDecisionRefAndOwnerTypes() {
        MeetingInputs.Cancel cancel = new MeetingInputs.Cancel(0L, "HOST_RESCHEDULED", "  DEC-2026-01  ");
        assertEquals("HOST_RESCHEDULED", cancel.reasonCode());
        assertEquals("DEC-2026-01", cancel.decisionRef());

        UUID ownerId = UUID.randomUUID();
        assertEquals("FREELANCE_AGREEMENT", new MeetingInputs.Owner("FREELANCE_AGREEMENT", ownerId).ownerType());
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Owner("INVALID_OWNER", ownerId));
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Owner("GROUP", null));
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Cancel(0L, "invalid-lowercase", "REF"));
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Cancel(0L, "HOST_RESCHEDULED", "X".repeat(121)));
    }

    @Test
    void workspaceScopeRejectsNullIdentifiersAndDetectsCrossTenantMismatch() {
        UUID ent = UUID.randomUUID();
        UUID sch = UUID.randomUUID();
        UUID term = UUID.randomUUID();
        WorkspaceScope s1 = new WorkspaceScope(ent, sch, term);
        WorkspaceScope s2 = new WorkspaceScope(ent, sch, term);
        WorkspaceScope otherTerm = new WorkspaceScope(ent, sch, UUID.randomUUID());

        assertDoesNotThrow(() -> s1.requireSame(s2));
        WorkspaceRuleException mismatch = assertThrows(WorkspaceRuleException.class, () -> s1.requireSame(otherTerm));
        assertEquals(WorkspaceRuleException.Kind.SCOPE_MISMATCH, mismatch.kind());
        assertThrows(NullPointerException.class, () -> new WorkspaceScope(null, sch, term));
        assertThrows(NullPointerException.class, () -> new WorkspaceScope(ent, null, term));
        assertThrows(NullPointerException.class, () -> new WorkspaceScope(ent, sch, null));
    }
}
