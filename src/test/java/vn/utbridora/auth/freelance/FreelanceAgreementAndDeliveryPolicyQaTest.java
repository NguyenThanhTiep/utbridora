package vn.utbridora.auth.freelance;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.files.FileResourcePolicy.Grant;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

class FreelanceAgreementAndDeliveryPolicyQaTest {

    private static Authentication authFor(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
                new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    private static FreelanceInputs.Terms termsWithDue(Instant dueAt) {
        Instant now = Instant.now();
        return new FreelanceInputs.Terms(
                UUID.randomUUID(), "Project Title", "Scope detail", "Deliverables", "Criteria",
                List.of("JAVA"), 2, now.minusSeconds(7200), now.minusSeconds(3600),
                now.minusSeconds(1800), dueAt, "1000000", "VND", null, null);
    }

    private static FreelanceStore mockStore(JdbcTemplate jdbc, FreelanceAuthority auth, Instant dueAt) {
        FreelanceStore store = spy(new FreelanceStore(jdbc, auth, mock(OperationLedger.class), mock(AuditService.class)));
        doReturn(termsWithDue(dueAt)).when(store).terms(anyMap());
        return store;
    }

    @Test
    void partyIdentifiesEnrolledStudentAndFallsBackToEnterpriseManager() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        FreelanceAuthority auth = mock(FreelanceAuthority.class);
        FreelanceStore store = mockStore(jdbc, auth, Instant.now().plusSeconds(3600));
        FreelanceAgreementPolicy policy = new FreelanceAgreementPolicy(store);

        Authentication studentAuth = authFor("stu-1");
        Authentication managerAuth = authFor("mgr-1");
        Map<String, Object> project = Map.of("id", "proj-1", "school_org_id", "sch-1", "enterprise_org_id", "ent-1");
        Map<String, Object> agreement = Map.of("id", "agr-1", "student_user_id", "stu-1", "state", "ACTIVE", "version", 3L);

        when(auth.enrolled(studentAuth, project)).thenReturn(true);
        assertTrue(policy.student(studentAuth, project, agreement));
        assertEquals("STUDENT", policy.party(studentAuth, project, agreement));
        verify(auth, never()).requireManage(studentAuth, project);

        assertFalse(policy.student(managerAuth, project, agreement));
        assertEquals("ENTERPRISE", policy.party(managerAuth, project, agreement));
        verify(auth).requireManage(managerAuth, project);
    }

    @Test
    void writableAndDueEnforceStateAndStrictFutureDeadline() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        FreelanceAuthority auth = mock(FreelanceAuthority.class);
        FreelanceStore futureStore = mockStore(jdbc, auth, Instant.now().plusSeconds(3600));
        FreelanceAgreementPolicy futurePolicy = new FreelanceAgreementPolicy(futureStore);

        assertTrue(futurePolicy.writable(Map.of("state", "ACTIVE")));
        assertTrue(futurePolicy.writable(Map.of("state", "DELIVERED")));
        assertTrue(futurePolicy.writable(Map.of("state", "REVISION_REQUIRED")));
        assertTrue(futurePolicy.writable(Map.of("state", "ACCEPTED")));
        assertFalse(futurePolicy.writable(Map.of("state", "CLOSED")));
        assertFalse(futurePolicy.writable(Map.of("state", "CANCELLED")));
        assertDoesNotThrow(() -> futurePolicy.due(Map.of("state", "ACTIVE")));

        FreelanceStore pastStore = mockStore(jdbc, auth, Instant.now().minusSeconds(60));
        FreelanceAgreementPolicy pastPolicy = new FreelanceAgreementPolicy(pastStore);
        assertFalse(pastPolicy.writable(Map.of("state", "ACTIVE")));
        OperationFailure expired = assertThrows(OperationFailure.class, () -> pastPolicy.due(Map.of("state", "ACTIVE")));
        assertEquals(409, expired.status);
        assertEquals("AGREEMENT_DEADLINE_PASSED", expired.code);
    }

    @Test
    void capabilitiesMatrixMatchesStudentAndEnterpriseLifecycleStates() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        FreelanceAuthority auth = mock(FreelanceAuthority.class);
        FreelanceStore store = mockStore(jdbc, auth, Instant.now().plusSeconds(3600));
        FreelanceAgreementPolicy policy = new FreelanceAgreementPolicy(store);

        Authentication stu = authFor("stu-1");
        Authentication ent = authFor("ent-1");
        Map<String, Object> project = Map.of("id", "p-1", "school_org_id", "s-1", "enterprise_org_id", "e-1");
        when(auth.enrolled(stu, project)).thenReturn(true);

        List<String> stuActive = policy.capabilities(stu, project, Map.of("student_user_id", "stu-1", "state", "ACTIVE"));
        assertTrue(stuActive.containsAll(List.of("READ", "STUDENT", "CHAT", "DELIVER", "REQUEST_CANCEL")));
        assertFalse(stuActive.contains("ORGANIZE"));
        assertFalse(stuActive.contains("REVIEW"));

        List<String> stuRev = policy.capabilities(stu, project, Map.of("student_user_id", "stu-1", "state", "REVISION_REQUIRED"));
        assertTrue(stuRev.contains("RESUME"));
        assertFalse(stuRev.contains("DELIVER"));

        List<String> entDelivered = policy.capabilities(ent, project, Map.of("student_user_id", "stu-1", "state", "DELIVERED"));
        assertTrue(entDelivered.containsAll(List.of("READ", "ENTERPRISE", "CHAT", "ORGANIZE", "REVIEW", "REQUEST_CANCEL")));
        assertFalse(entDelivered.contains("CLOSE"));

        List<String> entAccepted = policy.capabilities(ent, project, Map.of("student_user_id", "stu-1", "state", "ACCEPTED"));
        assertTrue(entAccepted.contains("CLOSE"));
        assertFalse(entAccepted.contains("REVIEW"));

        List<String> entClosed = policy.capabilities(ent, project, Map.of("student_user_id", "stu-1", "state", "CLOSED"));
        assertEquals(List.of("READ", "ENTERPRISE"), entClosed);
    }

    @Test
    void deliveryFilePolicyEnforcesPurposeStudentUploadGateAndEnterpriseRead() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        FreelanceAuthority auth = mock(FreelanceAuthority.class);
        FreelanceStore store = mockStore(jdbc, auth, Instant.now().plusSeconds(3600));
        FreelanceAgreementPolicy agreementPolicy = new FreelanceAgreementPolicy(store);
        FreelanceDeliveryFilePolicy filePolicy = new FreelanceDeliveryFilePolicy(store, agreementPolicy);

        assertEquals(ResourceType.FREELANCE_AGREEMENT, filePolicy.resourceType());

        Map<String, Object> project = Map.of("id", "p-1", "school_org_id", "sch-1", "enterprise_org_id", "ent-1");
        Map<String, Object> activeAgr = Map.of("id", "agr-1", "student_user_id", "stu-1", "state", "ACTIVE", "version", 5L);
        Map<String, Object> deliveredAgr = Map.of("id", "agr-2", "student_user_id", "stu-1", "state", "DELIVERED", "version", 6L);
        doReturn(project).when(store).forAgreement(anyString());
        doReturn(activeAgr).when(store).row("freelance_agreements", "agr-1");
        doReturn(deliveredAgr).when(store).row("freelance_agreements", "agr-2");

        Authentication stuAuth = authFor("stu-1");
        Authentication entAuth = authFor("ent-1");
        when(auth.enrolled(stuAuth, project)).thenReturn(true);

        String entOrgId = UUID.randomUUID().toString();
        ActorContext stuActor = ActorContext.fromAuthenticatedWorkflow(stuAuth, null);
        ActorContext entActor = ActorContext.fromAuthenticatedWorkflow(entAuth, entOrgId);
        ResourceRef refActive = new ResourceRef(ResourceType.FREELANCE_AGREEMENT, "agr-1");
        ResourceRef refDelivered = new ResourceRef(ResourceType.FREELANCE_AGREEMENT, "agr-2");

        // Wrong purpose denied
        assertFalse(filePolicy.check(stuActor, refActive, FilePurpose.CV, Action.UPLOAD, Instant.now()).authorization().allowed());

        // Student upload allowed in ACTIVE
        Grant stuUpload = filePolicy.check(stuActor, refActive, FilePurpose.FREELANCE_DELIVERY, Action.UPLOAD, Instant.now());
        assertTrue(stuUpload.authorization().allowed());
        assertEquals(5L, stuUpload.authorization().resourceVersion());
        assertEquals("sch-1", stuUpload.organizationId());

        // Student upload denied in DELIVERED
        assertFalse(filePolicy.check(stuActor, refDelivered, FilePurpose.FREELANCE_DELIVERY, Action.UPLOAD, Instant.now()).authorization().allowed());

        // Enterprise upload denied, but download allowed
        assertFalse(filePolicy.check(entActor, refActive, FilePurpose.FREELANCE_DELIVERY, Action.UPLOAD, Instant.now()).authorization().allowed());
        Grant entRead = filePolicy.check(entActor, refDelivered, FilePurpose.FREELANCE_DELIVERY, Action.DOWNLOAD, Instant.now());
        assertTrue(entRead.authorization().allowed());
        assertEquals(6L, entRead.authorization().resourceVersion());
    }

    @Test
    void deliveryFilePolicyMayReadFileAllowsUploaderOrLinkedDeliveryFileOnly() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        FreelanceAuthority auth = mock(FreelanceAuthority.class);
        FreelanceStore store = mockStore(jdbc, auth, Instant.now().plusSeconds(3600));
        FreelanceDeliveryFilePolicy filePolicy = new FreelanceDeliveryFilePolicy(store, new FreelanceAgreementPolicy(store));

        String entOrgId = UUID.randomUUID().toString();
        ActorContext uploader = ActorContext.fromAuthenticatedWorkflow(authFor("stu-1"), null);
        ActorContext reviewer = ActorContext.fromAuthenticatedWorkflow(authFor("ent-1"), entOrgId);
        ResourceRef ref = new ResourceRef(ResourceType.FREELANCE_AGREEMENT, "agr-1");

        assertTrue(filePolicy.mayReadFile(uploader, "f-1", "stu-1", ref, FilePurpose.FREELANCE_DELIVERY));
        verifyNoInteractions(jdbc);

        when(jdbc.queryForObject(contains("freelance_delivery_files"), eq(Integer.class), eq("agr-1"), eq("f-linked"))).thenReturn(1);
        when(jdbc.queryForObject(contains("freelance_delivery_files"), eq(Integer.class), eq("agr-1"), eq("f-unlinked"))).thenReturn(0);

        assertTrue(filePolicy.mayReadFile(reviewer, "f-linked", "stu-1", ref, FilePurpose.FREELANCE_DELIVERY));
        assertFalse(filePolicy.mayReadFile(reviewer, "f-unlinked", "stu-1", ref, FilePurpose.FREELANCE_DELIVERY));
    }
}
