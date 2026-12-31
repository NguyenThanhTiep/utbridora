package vn.utbridora.auth.modules.cooperation.application;

import java.time.*;
import java.util.*;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.files.FileBindingChecks;
import vn.utbridora.auth.modules.cooperation.api.CooperationDtos.*;
import vn.utbridora.auth.modules.cooperation.domain.*;
import vn.utbridora.auth.modules.cooperation.persistence.*;
import vn.utbridora.auth.operations.*;
import vn.utbridora.auth.organization.*;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.user.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class VerificationTermValidityTest {
    private final VerificationRepository records = mock(VerificationRepository.class);
    private final VerificationHistoryRepository history = mock(VerificationHistoryRepository.class);
    private final OrganizationRepository organizations = mock(OrganizationRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final AuthorizationPolicy access = mock(AuthorizationPolicy.class);
    private final SchoolDelegationAccess delegations = mock(SchoolDelegationAccess.class);
    private final OperationLedger operations = mock(OperationLedger.class);
    private final FileBindingChecks files = mock(FileBindingChecks.class);
    private final AuditService audit = mock(AuditService.class);
    private final VerificationTaxCheckStore taxChecks = mock(VerificationTaxCheckStore.class);
    private final TermReferencePort terms = mock(TermReferencePort.class);

    private final String schoolId = "11111111-1111-4111-8111-111111111111";
    private final String enterpriseId = "22222222-2222-4222-8222-222222222222";
    private final String termId = "33333333-3333-4333-8333-333333333333";
    private final String verificationId = "44444444-4444-4444-8444-444444444444";
    private final String actorId = "55555555-5555-4555-8555-555555555555";
    private final Authentication auth = UsernamePasswordAuthenticationToken.authenticated(
        new AppPrincipal(actorId, "staff@school.test", null, 1, List.of()), null, List.of());

    private VerificationService service;

    @BeforeEach
    void setup() throws Exception {
        service = new VerificationService(records, history, organizations, users, access, delegations, operations, files, audit, taxChecks, terms);
        var em = mock(jakarta.persistence.EntityManager.class);
        var field = VerificationService.class.getDeclaredField("entityManager");
        field.setAccessible(true);
        field.set(service, em);

        var user = new UserAccount();
        user.id = actorId;
        user.status = AccountStatus.ACTIVE;
        user.securityVersion = 1;
        when(users.findByIdForUpdate(actorId)).thenReturn(Optional.of(user));
        when(users.findById(actorId)).thenReturn(Optional.of(user));
        when(access.hasOrganization(auth, enterpriseId, Role.ENTERPRISE, "enterprise_verification:enterprise:manage")).thenReturn(true);

        var schoolOrg = new Organization();
        schoolOrg.id = schoolId;
        schoolOrg.type = Organization.Type.UNIVERSITY;
        schoolOrg.status = Organization.Status.VERIFIED;
        when(organizations.findById(schoolId)).thenReturn(Optional.of(schoolOrg));

        when(operations.execute(any(), eq(VerificationView.class), any(), any())).thenAnswer(inv -> {
            @SuppressWarnings("unchecked")
            Supplier<VerificationView> supplier = inv.getArgument(2);
            return supplier.get();
        });
    }

    @Test
    void approvesWithTermDefaultEndDateAndRejectsPastExpiry() {
        var row = submittedRow();
        when(records.findByIdForUpdate(verificationId)).thenReturn(Optional.of(row));
        when(records.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
        LocalDate end = LocalDate.now().plusMonths(3);
        when(terms.findById(termId)).thenReturn(Optional.of(
            new TermReferencePort.TermReference(termId, "HK2-2026", schoolId, LocalDate.now().minusDays(5), end, TermReferencePort.Status.ACTIVE, 1L)
        ));

        var decision = new VerificationDecision(1L, DecisionType.APPROVE, null, "QD-2026", List.of(), termId, null);
        var result = service.decide(auth, schoolId, verificationId, UUID.randomUUID().toString(), decision);

        assertEquals(VerificationState.APPROVED, result.state());
        assertEquals(termId, result.verifiedTermId());
        assertNotNull(result.validUntil());
        assertFalse(result.expired());
        assertEquals(end, result.validUntil().atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate());

        var pastRow = submittedRow();
        when(records.findByIdForUpdate(verificationId)).thenReturn(Optional.of(pastRow));
        var pastDecision = new VerificationDecision(1L, DecisionType.APPROVE, null, "QD-PAST", List.of(), null, Instant.now().minusSeconds(60));
        var err = assertThrows(OperationFailure.class, () -> service.decide(auth, schoolId, verificationId, UUID.randomUUID().toString(), pastDecision));
        assertEquals(422, err.status);
    }

    @Test
    void reportsOverdueApprovedAsExpiredAndAllowsRenewalLinkingPrevious() {
        var overdue = submittedRow();
        overdue.state = VerificationState.APPROVED;
        overdue.validUntil = Instant.now().minusSeconds(3600);
        when(records.findById(verificationId)).thenReturn(Optional.of(overdue));

        var detail = service.detail(auth, enterpriseId, verificationId, false);
        assertEquals(VerificationState.EXPIRED, detail.state());
        assertTrue(detail.expired());

        when(records.findByEnterpriseOrgIdAndSchoolOrgIdAndStateAndValidUntilBefore(eq(enterpriseId), eq(schoolId), eq(VerificationState.APPROVED), any()))
            .thenReturn(List.of(overdue));
        when(records.existsByEnterpriseOrgIdAndSchoolOrgIdAndStateIn(eq(enterpriseId), eq(schoolId), anyList())).thenReturn(false);
        when(records.saveAndFlush(any())).thenAnswer(inv -> {
            EnterpriseVerification saved = inv.getArgument(0);
            if (saved.id == null) saved.id = "66666666-6666-4666-8666-666666666666";
            return saved;
        });

        var renewalInput = new VerificationInput(schoolId, verificationId, "0101248141", "Cong ty ABC",
            "123 Nguyen Trai", "Nguyen Van A", "hr@abc.test", "0901234567", List.of());
        var renewed = service.create(auth, enterpriseId, UUID.randomUUID().toString(), renewalInput);

        assertEquals(VerificationState.EXPIRED, overdue.state);
        assertEquals(VerificationState.DRAFT, renewed.state());
        assertEquals(verificationId, renewed.previousVerificationId());
        verify(history).save(argThat(entry -> verificationId.equals(entry.verificationId) && "TERM_EXPIRED".equals(entry.reasonCode)));
        verify(audit, never()).verificationChanged(any(), eq(verificationId), any(), any(), anyInt(), anyLong(), any(), any(), any());
    }

    private EnterpriseVerification submittedRow() {
        var row = new EnterpriseVerification();
        row.id = verificationId;
        row.enterpriseOrgId = enterpriseId;
        row.schoolOrgId = schoolId;
        row.state = VerificationState.SUBMITTED;
        row.submissionNo = 1;
        row.version = 1L;
        row.registrationCode = "0101248141";
        row.registeredName = "Cong ty ABC";
        row.address = "123 Nguyen Trai";
        row.contactName = "Nguyen Van A";
        row.contactEmail = "hr@abc.test";
        row.contactPhone = "0901234567";
        row.evidenceFileIdsJson = "[\"77777777-7777-4777-8777-777777777777\"]";
        row.missingFields = "[]";
        row.submitterId = actorId;
        return row;
    }
}
