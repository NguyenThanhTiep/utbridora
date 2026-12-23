package vn.utbridora.auth.basic;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import vn.utbridora.auth.collaboration.CollaborationInputs;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import vn.utbridora.auth.collaboration.ConversationFilePolicy;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class BasicCollaborationPolicyTest {

    private static UsernamePasswordAuthenticationToken auth(String userId, long version) {
        AppPrincipal p = new AppPrincipal(userId, "user@ut.edu.vn", null, version, List.of());
        return UsernamePasswordAuthenticationToken.authenticated(p, null, List.of());
    }

    @Test
    void messageInputValidatesNonEmptyContentSortsIdsAndRejectsDuplicates() {
        UUID msgId = UUID.randomUUID();
        UUID f1 = UUID.fromString("00000000-0000-0000-0000-000000000002");
        UUID f2 = UUID.fromString("00000000-0000-0000-0000-000000000001");

        var valid = new CollaborationInputs.MessageInput(msgId, "   ", List.of(f1, f2), null, null, List.of());
        assertNull(valid.text());
        assertEquals(List.of(f2, f1), valid.fileIds());

        assertThrows(OperationFailure.class, () -> new CollaborationInputs.MessageInput(msgId, "   ", List.of(), null, null, List.of()));
        assertThrows(OperationFailure.class, () -> new CollaborationInputs.MessageInput(msgId, "hi", List.of(f1, f1), null, null, List.of()));
        assertThrows(OperationFailure.class, () -> new CollaborationInputs.PreferenceInput(1L, true, true, 30));
        assertDoesNotThrow(() -> new CollaborationInputs.PreferenceInput(1L, true, false, 15));
    }

    @Test
    void groupConversationAccessAllowsOnlyStaffInWritableGroupToPin() {
        var student = new GroupConversationOwner.Member("stu-1", "Student", true, List.of());
        var mentor = new GroupConversationOwner.Member("men-1", "Mentor", true, List.of(GroupConversationOwner.StaffRole.MENTOR));

        var writable = new GroupConversationOwner.Access("g1", "G1", "s1", "e1", "t1", true, List.of(student, mentor), "GROUP");
        var readonly = new GroupConversationOwner.Access("g1", "G1", "s1", "e1", "t1", false, List.of(student, mentor), "GROUP");

        assertTrue(writable.canPin("men-1"));
        assertFalse(writable.canPin("stu-1"));
        assertFalse(readonly.canPin("men-1"));
    }

    @Test
    void conversationFilePolicyEnforcesChatAttachmentPurposeAndWritableConversation() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        GroupConversationOwner owners = mock(GroupConversationOwner.class);
        ConversationFilePolicy policy = new ConversationFilePolicy(jdbc, owners);
        assertEquals(ResourceType.CONVERSATION, policy.resourceType());

        String userId = UUID.randomUUID().toString();
        ActorContext actor = ActorContext.fromAuthenticatedWorkflow(auth(userId, 1L), null);
        ResourceRef ref = new ResourceRef(ResourceType.CONVERSATION, "conv-1");

        assertFalse(policy.check(actor, ref, FilePurpose.CV, Action.UPLOAD, Instant.now()).authorization().allowed());

        when(jdbc.queryForList(contains("collaboration_conversations"), eq("conv-1")))
            .thenReturn(List.of(Map.of("owner_type", "GROUP", "owner_id", "g1", "version", 3L)));
        when(owners.require(any(), eq("GROUP"), eq("g1")))
            .thenReturn(new GroupConversationOwner.Access("g1", "G1", "school-1", "ent-1", "term-1", false, List.of()));

        OperationFailure readOnlyUpload = assertThrows(
            OperationFailure.class,
            () -> policy.check(actor, ref, FilePurpose.CHAT_ATTACHMENT, Action.UPLOAD, Instant.now())
        );
        assertEquals(409, readOnlyUpload.status);
        assertEquals("STATE_CONFLICT", readOnlyUpload.code);

        var downloadGrant = policy.check(actor, ref, FilePurpose.CHAT_ATTACHMENT, Action.DOWNLOAD, Instant.now());
        assertTrue(downloadGrant.authorization().allowed());
        assertEquals("school-1", downloadGrant.organizationId());
    }

    @Test
    void pageCursorsReturnAnchorForActiveCursorAnd410ForExpiredCursor() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        CollaborationPageCursors cursors = new CollaborationPageCursors(jdbc);
        String userId = UUID.randomUUID().toString();
        String cursorId = UUID.randomUUID().toString();
        var authentication = auth(userId, 2L);

        assertNull(cursors.anchor(authentication, "MESSAGES", "conv-1", "all", null));

        when(jdbc.queryForList(contains("collaboration_page_cursors"), eq(cursorId), eq(userId), eq(2L), eq("MESSAGES"), eq("conv-1"), eq("all")))
            .thenReturn(List.of(Map.of("anchor_value", "seq:42", "current_cursor", 1)));
        assertEquals("seq:42", cursors.anchor(authentication, "MESSAGES", "conv-1", "all", cursorId));

        when(jdbc.queryForList(contains("collaboration_page_cursors"), eq(cursorId), eq(userId), eq(2L), eq("MESSAGES"), eq("conv-1"), eq("all")))
            .thenReturn(List.of(Map.of("anchor_value", "seq:42", "current_cursor", 0)));
        OperationFailure expired = assertThrows(
            OperationFailure.class,
            () -> cursors.anchor(authentication, "MESSAGES", "conv-1", "all", cursorId)
        );
        assertEquals(410, expired.status);
        assertEquals("CURSOR_EXPIRED", expired.code);
    }
}
