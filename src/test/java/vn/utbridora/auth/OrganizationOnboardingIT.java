package vn.utbridora.auth;

import java.io.*;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.*;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.containers.*;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.files.*;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.modules.cooperation.api.CooperationDtos.*;
import vn.utbridora.auth.modules.cooperation.application.CooperationService;
import vn.utbridora.auth.modules.cooperation.application.DemandService;
import vn.utbridora.auth.modules.cooperation.application.ProposalService;
import vn.utbridora.auth.modules.cooperation.application.VerificationService;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.modules.cooperation.domain.VerificationState;
import vn.utbridora.auth.modules.matching.application.MatchingService;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService;
import vn.utbridora.auth.onboarding.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.support.ClamdFixture;
import vn.utbridora.auth.tokens.*;
import tools.jackson.databind.JsonNode;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;
import static org.mockito.Mockito.when;

/** Tests execute once with this suite's configuration; fixtures contain no inherited tests. */
class OrganizationOnboardingIT extends OrganizationOnboardingFixture {
    @Autowired VerificationService verifications;
    @Autowired DemandService demands;
    @Autowired CooperationService cooperations;
    @Autowired ProposalService proposals;
    @Autowired StudentPreferenceService preferences;
    @Autowired MatchingService matching;

    @Test
    void schoolCanRunInternshipWorkflowAfterScopedPermissionSupplements() throws Exception {
        String ownerEmail = account();
        var maker = administrator();
        var checker = administrator();
        String school = activated(auth(ownerEmail), maker, true).get("targetOrganizationId").toString();
        String enterpriseEmail = account();
        String enterprise = activated(auth(enterpriseEmail), maker, false).get("targetOrganizationId").toString();
        var enterpriseOwner = auth(enterpriseEmail);
        var data = new VerificationInput(school, null, "0312282561", "Synthetic enterprise",
            "123 Synthetic Street", "Demo contact", "contact@example.test", "0901234567", List.of());
        var draft = verifications.create(enterpriseOwner, enterprise, key(), data);
        var evidence = files.upload(enterpriseOwner, key(), new ResourceRef(ResourceType.ENTERPRISE_VERIFICATION,
            draft.verificationId()), FilePurpose.VERIFICATION,
            new MockMultipartFile("file", "evidence.pdf", "application/pdf", PDF), enterprise);
        scanFiles(evidence.fileId());
        var withEvidence = new VerificationInput(school, null, data.registrationCode(), data.registeredName(),
            data.address(), data.contactName(), data.contactEmail(), data.contactPhone(), List.of(evidence.fileId()));
        var saved = verifications.update(enterpriseOwner, enterprise, draft.verificationId(), key(),
            new UpdateVerificationData(draft.version(), withEvidence));
        var submitted = verifications.submit(enterpriseOwner, enterprise, draft.verificationId(), key(),
            new SubmitVerification(saved.version()));
        assertEquals(VerificationState.SUBMITTED, submitted.state());

        String permission = "enterprise_verification:school:review";
        String mandateId = jdbc.queryForObject("SELECT id FROM organization_mandates WHERE organization_id=?",
            String.class, school);
        supplementSchoolPermission(maker, checker, school, mandateId, 1, permission);

        var owner = auth(ownerEmail);
        assertCode(404, "RESOURCE_NOT_FOUND", () -> verifications.list(owner, school, true, null, null, 0, 25));
        var today = LocalDate.ofInstant(now.get(), ZoneId.of("Asia/Ho_Chi_Minh"));
        var term = termManagement.create(owner, key(), input(encode(Map.of(
            "schoolOrgId", school, "termCode", "SYNTHETIC-VERIFY", "startDate", today.toString(),
            "endDate", today.plusMonths(1).toString(), "expectedMandateVersion", 2)), "TermInput"));
        String termId = term.get("id").toString();
        var catalog = new LinkedHashMap<String,Object>();
        catalog.put("expectedCatalogVersion", null);
        catalog.put("expectedTermVersion", 1);
        catalog.put("expectedMandateVersion", 2);
        catalog.put("entries", List.of(Map.of("kind", "MAJOR", "code", "IT", "name", "Information technology",
            "majorCodes", List.of(), "status", "ACTIVE")));
        var academic = catalogManagement.replace(owner, termId, key(), input(encode(catalog), "CatalogInput"));
        termManagement.update(owner, termId, key(), version(1), "ACTIVATE");

        String staffEmail = account();
        var staff = auth(staffEmail);
        var invitation = members.invite(owner, school, key(), input(encode(Map.of(
            "email", staffEmail, "role", "SCHOOL_STAFF", "expectedMandateVersion", 2)), "InviteMemberInput"));
        var acceptance = input("{\"token\":null,\"displayName\":null,\"newPassword\":null,\"expectedVersion\":1}", "AcceptMemberInput");
        members.respond(staff, invitation.get("id").toString(), acceptance, true);
        assertCode(404, "RESOURCE_NOT_FOUND", () -> verifications.detail(auth(staffEmail), school, submitted.verificationId(), true));
        mandateRoots.issue(owner, termId, key(), input(encode(Map.of(
            "subjectUserId", vn.utbridora.auth.operations.WorkflowValues.actor(staff), "expectedMandateVersion", 2,
            "permissionCodes", List.of(permission), "profileReadFields", List.of(), "validFrom", now.get().toString(),
            "validUntil", now.get().plusSeconds(86400).toString(), "decisionRef", "SYNTHETIC-VERIFICATION-REVIEWER")),
            "DelegationInput"));

        var reviewer = auth(staffEmail);
        assertEquals(List.of(submitted.verificationId()), verifications.list(reviewer, school, true, null,
            VerificationState.SUBMITTED, 0, 25).content().stream().map(VerificationView::verificationId).toList());
        var decision = new VerificationDecision(submitted.version(), DecisionType.APPROVE, null,
            "SYNTHETIC-VERIFICATION-APPROVAL", List.of());
        assertEquals(VerificationState.APPROVED,
            verifications.decide(reviewer, school, submitted.verificationId(), key(), decision).state());

        String taxonomyVersion = "skills-v" + jdbc.queryForObject(
            "SELECT taxonomy_version FROM taxonomy_catalog_state", Long.class);
        var demand = demands.create(enterpriseOwner, enterprise, key(), new DemandInput(school, termId,
            "Synthetic software testing internship", 1, "Write and run test cases", null, null,
            now.get().plusSeconds(86400), new RequiredCriteria(List.of("IT"), List.of(),
                new DateRange(today.plusDays(3), today.plusDays(20))), List.of(),
            academic.get("catalogVersion").toString(), taxonomyVersion));
        var cooperation = cooperations.submitWithCooperation(enterpriseOwner, enterprise, key(),
            new CooperationService.Submit(demand.demandId(), demand.version())).cooperation();
        assertEquals("SUBMITTED", cooperation.state());
        assertCode(404, "RESOURCE_NOT_FOUND",
            () -> cooperations.list(reviewer, school, true, termId, "SUBMITTED", 0, 25));

        String cooperationPermission = "cooperation:school:review";
        supplementSchoolPermission(maker, checker, school, mandateId, 2, cooperationPermission);
        assertCode(404, "RESOURCE_NOT_FOUND",
            () -> cooperations.reviewDetail(reviewer, school, cooperation.cooperationId(), true));
        mandateRoots.issue(auth(ownerEmail), termId, key(), input(encode(Map.of(
            "subjectUserId", vn.utbridora.auth.operations.WorkflowValues.actor(staff), "expectedMandateVersion", 3,
            "permissionCodes", List.of(cooperationPermission), "profileReadFields", List.of(),
            "validFrom", now.get().toString(), "validUntil", now.get().plusSeconds(86400).toString(),
            "decisionRef", "SYNTHETIC-COOPERATION-REVIEWER")), "DelegationInput"));
        var cooperationReviewer = auth(staffEmail);
        assertEquals(List.of(cooperation.cooperationId()), cooperations.list(cooperationReviewer, school, true,
            termId, "SUBMITTED", 0, 25).content().stream().map(CooperationService.CooperationDto::cooperationId).toList());
        var approval = new CooperationService.Decision(cooperation.version(), "APPROVE", null,
            "SYNTHETIC-COOPERATION-APPROVAL", List.of());
        var approved = cooperations.decide(cooperationReviewer, school, cooperation.cooperationId(), key(), approval);
        assertEquals("APPROVED", approved.state());
        String cooperationId = approved.cooperationId();
        assertCode(404, "RESOURCE_NOT_FOUND",
            () -> cooperations.publication(cooperationReviewer, school, cooperationId));
        assertCode(404, "RESOURCE_NOT_FOUND",
            () -> proposals.list(cooperationReviewer, cooperationId, null, 0, 25));

        String proposalPermission = "t5:proposal:manage";
        String publishPermission = "opportunity:school:publish";
        String preferencePermission = "student:preference:school:review";
        assertTrue(preferences.schoolScopes(cooperationReviewer, 0, 25).content().isEmpty());
        supplementSchoolPermission(maker, checker, school, mandateId, 3, proposalPermission, publishPermission,
            preferencePermission);
        assertCode(404, "RESOURCE_NOT_FOUND",
            () -> cooperations.publication(cooperationReviewer, school, cooperationId));
        assertCode(404, "RESOURCE_NOT_FOUND",
            () -> proposals.list(cooperationReviewer, cooperationId, null, 0, 25));
        assertCode(404, "RESOURCE_NOT_FOUND",
            () -> preferences.schoolList(cooperationReviewer, school, termId, "SUBMITTED", 0, 25));
        mandateRoots.issue(auth(ownerEmail), termId, key(), input(encode(Map.of(
            "subjectUserId", vn.utbridora.auth.operations.WorkflowValues.actor(staff), "expectedMandateVersion", 4,
            "permissionCodes", List.of(proposalPermission, publishPermission, preferencePermission),
            "profileReadFields", List.of(),
            "validFrom", now.get().toString(), "validUntil", now.get().plusSeconds(86400).toString(),
            "decisionRef", "SYNTHETIC-COOPERATION-PUBLISHER")), "DelegationInput"));
        var publisher = auth(staffEmail);
        assertTrue(proposals.list(publisher, cooperationId, null, 0, 25).content().isEmpty());
        assertNull(cooperations.publication(publisher, school, cooperationId).publishedAt());
        var start = now.get().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
        var end = start.plusSeconds(43200);
        var publication = cooperations.publish(publisher, school, cooperationId, key(),
            new CooperationService.Publication(start, end, approved.version()));
        assertEquals(start, publication.publishedAt());
        assertEquals(end, publication.closedAt());

        assertEquals(List.of(termId), preferences.schoolScopes(publisher, 0, 25).content().stream()
            .map(StudentPreferenceService.ReviewScope::termId).toList());
        String studentId = vn.utbridora.auth.operations.WorkflowValues.actor(auth(account()));
        String preferenceId = key();
        jdbc.update("""
            INSERT INTO student_preferences(preference_id,student_user_id,school_org_id,term_id,opportunity_id,
                intent_version,version,status,intent_created_at,created_at,updated_at)
            VALUES(?,?,?,?,?,1,1,'SUBMITTED',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
            """, preferenceId, studentId, school, termId, cooperationId);
        assertEquals(List.of(preferenceId), preferences.schoolList(publisher, school, termId, "SUBMITTED", 0, 25)
            .content().stream().map(StudentPreferenceService.PreferenceView::preferenceId).toList());
        var reviewed = preferences.review(publisher, key(), preferenceId,
            new StudentPreferenceService.ReviewPreference(1L, "SYNTHETIC_REVIEWED"));
        assertEquals("REVIEWED", reviewed.status());

        var nominationPermissions = List.of("matching:run:execute", "matching:school:detail_read",
            "matching:school:nominate", "student:eligibility:school:approve", "student_profile:share:school:manage",
            "placement:school:write");
        var unassignedEvaluation = new MatchingService.Evaluate(demand.demandId(), demand.version(),
            demand.criteriaVersion());
        assertCode(404, "RESOURCE_NOT_FOUND", () -> matching.evaluate(publisher, key(), unassignedEvaluation));
        supplementSchoolPermission(maker, checker, school, mandateId, 4, nominationPermissions.toArray(String[]::new));
        assertCode(404, "RESOURCE_NOT_FOUND", () -> matching.evaluate(publisher, key(), unassignedEvaluation));

        mandateRoots.issue(auth(ownerEmail), termId, key(), input(encode(Map.of(
            "subjectUserId", vn.utbridora.auth.operations.WorkflowValues.actor(staff), "expectedMandateVersion", 5,
            "permissionCodes", nominationPermissions, "profileReadFields", List.of(),
            "validFrom", now.get().toString(), "validUntil", now.get().plusSeconds(86400).toString(),
            "decisionRef", "SYNTHETIC-NOMINATION-ASSIGNMENT")), "DelegationInput"));
        var nomineeReviewer = auth(staffEmail);
        for (String permissionCode : nominationPermissions) {
            assertEquals(List.of(termId), delegationAccess.currentScopes(nomineeReviewer, permissionCode).stream()
                .map(vn.utbridora.auth.authorization.SchoolDelegationAccess.ConfirmationScope::termId).toList());
        }
        var criteria = demands.readForSchool(nomineeReviewer, demand.demandId(), null);
        var evaluation = matching.evaluate(nomineeReviewer, key(), new MatchingService.Evaluate(demand.demandId(),
            criteria.demandVersion(), criteria.criteriaVersion()));
        assertEquals("COMPLETED", evaluation.summary().run().state());
        var candidates = proposals.nominationCandidates(nomineeReviewer, cooperationId,
            evaluation.summary().run().matchRunId(), "MATCH", 0, 25);
        assertEquals(cooperationId, candidates.cooperationId());
    }

    private void supplementSchoolPermission(Authentication maker, Authentication checker, String school,
                                            String mandateId, long version, String... permissions) {
        var proposal = input(encode(Map.of(
            "plan", Map.of("action", "ADD_MANDATE_PERMISSIONS", "targetId", mandateId, "payload", Map.of(
                "expectedVersion", version, "permissionCodes", List.of(permissions), "profileReadFields", List.of(),
                "decisionRef", "SYNTHETIC-SUPPLEMENT-" + version)),
            "evidenceRefs", eventEvidence(school), "reason", "Synthetic correction for school review")), "NetSensitiveProposal");
        var pending = as(maker, () -> governance.propose(maker, key(), proposal));
        assertEquals("APPLIED", confirm(checker, pending).get("state"));
    }

    @Test
    void mandatePermissionSupplementRequiresTwoAdminsAndPreservesTheApprovedApplication() throws Exception {
        var representative = auth(account());
        var maker = administrator();
        var checker = administrator();
        var approved = activated(representative, maker, false);
        String organizationId = approved.get("targetOrganizationId").toString();
        String applicationId = approved.get("id").toString();
        String mandateId = jdbc.queryForObject(
            "SELECT id FROM organization_mandates WHERE organization_id=? AND state='ACTIVE'",
            String.class, organizationId);
        var original = jdbc.queryForMap(
            "SELECT valid_from,valid_until,decision_ref,permission_ceiling_json FROM organization_mandates WHERE id=?",
            mandateId);
        var payload = new LinkedHashMap<String,Object>();
        payload.put("expectedVersion", 1);
        payload.put("permissionCodes", List.of("partner:connection:manage"));
        payload.put("profileReadFields", List.of());
        payload.put("decisionRef", "SYNTHETIC-ADD-PARTNER-PERMISSION");
        var proposal = Map.of(
            "plan", Map.of("action", "ADD_MANDATE_PERMISSIONS", "targetId", mandateId, "payload", payload),
            "evidenceRefs", eventEvidence(organizationId), "reason", "Synthetic scope correction");
        assertCode(422, "MANDATE_PLAN_INVALID", () -> {
            payload.put("permissionCodes", List.of("t3:coordinator:confirm"));
            as(maker, () -> governance.propose(maker, key(), input(encode(proposal), "NetSensitiveProposal")));
        });
        payload.put("permissionCodes", List.of("partner:connection:manage"));
        var command = input(encode(proposal), "NetSensitiveProposal");
        String requestKey = key();
        var pending = as(maker, () -> governance.propose(maker, requestKey, command));
        var competing = as(maker, () -> governance.propose(maker, key(), command));
        assertEquals("PROPOSED", pending.get("state"));
        assertCode(403, "REVIEWER_CONFLICT", () -> confirm(maker, pending));
        assertEquals(original.get("permission_ceiling_json"), jdbc.queryForObject(
            "SELECT permission_ceiling_json FROM organization_mandates WHERE id=?", String.class, mandateId));

        assertEquals("APPLIED", confirm(checker, pending).get("state"));
        assertEquals("STALE", confirm(checker, competing).get("state"));
        var replay = as(maker, () -> governance.propose(maker, requestKey, command));
        assertEquals(pending.get("id"), replay.get("id"));
        assertEquals(1, jdbc.queryForObject("""
            SELECT COUNT(*) FROM organization_mandates
            WHERE id=? AND version=2 AND valid_from=? AND valid_until=? AND decision_ref=?
              AND JSON_CONTAINS(permission_ceiling_json, JSON_QUOTE('partner:connection:manage'))
              AND JSON_CONTAINS(permission_ceiling_json, ?)
            """, Integer.class, mandateId, original.get("valid_from"), original.get("valid_until"),
            original.get("decision_ref"), original.get("permission_ceiling_json")));
        assertEquals(1, jdbc.queryForObject("""
            SELECT COUNT(*) FROM organization_applications
            WHERE id=? AND state='APPROVED' AND version=? AND submission_no=?
            """, Integer.class, applicationId, approved.get("version"), approved.get("submissionNo")));
        assertEquals(1, jdbc.queryForObject("""
            SELECT COUNT(*) FROM audit_logs
            WHERE action='ORG_MANDATE_PERMISSIONS_ADDED' AND resource_id=?
            """, Integer.class, mandateId));
    }
    @Test void registrationProofSmtpRolelessLoginAndCsrf() throws Exception {
        String email=address(),token=issued(email);assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?",Integer.class,email));
        assertTrue(HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create("http://"+MAIL.getHost()+":"+MAIL.getMappedPort(8025)+"/api/v1/messages")).build(),HttpResponse.BodyHandlers.ofString()).body().contains(email));
        var input=input(encode(Map.of("token",token,"displayName","Synthetic applicant","newPassword",PASSWORD)),"VerifyEmailInput");identity.accept(input,null);
        var active=auth(email);String user=jdbc.queryForObject("SELECT id FROM users WHERE email=?",String.class,email);
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=?",Integer.class,user));assertEquals(true,identity.status(active).get("canCreateApplication"));
        assertCode(409,"TOKEN_ALREADY_USED",()->identity.accept(input,null));
        HttpClient client=HttpClient.newBuilder().cookieHandler(new CookieManager(null,CookiePolicy.ACCEPT_ALL)).build();
        JsonNode csrf=json(get(client,"/auth/csrf"));assertEquals(403,post(client,"/onboarding/registrations",encode(Map.of("email",address())),null).statusCode());
        assertEquals(200,post(client,"/auth/login",encode(Map.of("email",email,"password",PASSWORD)),csrf).statusCode());
        assertEquals(200,get(client,"/onboarding/status").statusCode());assertEquals(200,get(client,"/organization-applications").statusCode());
        var denied=get(HttpClient.newHttpClient(),"/organization-applications");assertEquals(401,denied.statusCode());assertEquals("SESSION_EXPIRED",json(denied).get("errorCode").asString());
    }

    @Test void ownerFilesRealScannerImmutableSnapshotAndIdempotency() throws Exception {
        var owner=auth(account());var other=auth(account());var create=createInput();String command=key();var a=apps.create(owner,command,create);assertEquals(a.get("id"),apps.create(owner,command,create).get("id"));
        String id=a.get("id").toString();assertCode(404,"RESOURCE_NOT_FOUND",()->apps.detail(other,id));
        var f1=files.upload(owner,key(),new ResourceRef(ResourceType.ORGANIZATION_APPLICATION,id),FilePurpose.VERIFICATION,new MockMultipartFile("file","registration.pdf","application/pdf",PDF));
        var f2=files.upload(owner,key(),new ResourceRef(ResourceType.ORGANIZATION_APPLICATION,id),FilePurpose.VERIFICATION,new MockMultipartFile("file","authority.pdf","application/pdf",PDF));
        assertCode(404,"RESOURCE_NOT_FOUND",()->files.metadata(other,f1.fileId()));
        var data=stored(encode(a.get("data"))).deepCopy();((tools.jackson.databind.node.ObjectNode)data).set("evidence",JSON.valueToTree(List.of(Map.of("fileId",f1.fileId(),"category","REGISTRATION"),Map.of("fileId",f2.fileId(),"category","REPRESENTATIVE_AUTHORITY"))));
        a=apps.update(owner,id,key(),input(encode(Map.of("expectedVersion",1,"data",wire(data))),"UpdateApplicationInput"));
        assertCode(409,"FILE_NOT_CLEAN",()->apps.transition(owner,id,key(),version(2),true));
        scanFiles(f1.fileId(),f2.fileId());
        assertEquals("CLEAN",files.metadata(owner,f1.fileId()).scanStatus().name());
        String submit=key();a=apps.transition(owner,id,submit,version(2),true);assertEquals("SUBMITTED",a.get("state"));assertEquals(a.get("id"),apps.transition(owner,id,submit,version(2),true).get("id"));
        assertCode(409,"STATE_CONFLICT",()->apps.update(owner,id,key(),input(encode(Map.of("expectedVersion",3,"data",wire(data))),"UpdateApplicationInput")));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM org_application_submissions WHERE application_id=?",Integer.class,id));
        String snapshot=jdbc.queryForObject("SELECT snapshot_json FROM org_application_submissions WHERE application_id=?",String.class,id);
        // Synthetic NEEDS_CHANGES fixture; the Admin decision endpoint belongs to batch 2.
        jdbc.update("UPDATE organization_applications SET state='NEEDS_CHANGES',version=version+1 WHERE id=?",id);
        ((tools.jackson.databind.node.ObjectNode)data).put("contactPhone","0909999999");
        apps.update(owner,id,key(),input(encode(Map.of("expectedVersion",4,"data",wire(data))),"UpdateApplicationInput"));
        apps.transition(owner,id,key(),version(5),true);assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM org_application_submissions WHERE application_id=?",Integer.class,id));
        apps.transition(owner,id,key(),version(6),false);assertEquals(snapshot,jdbc.queryForObject("SELECT snapshot_json FROM org_application_submissions WHERE application_id=? AND submission_no=1",String.class,id));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=?",Integer.class,a.get("ownerUserId")));
    }

    @Test void existingAccountProofPreservesCredentialsAndHistoricalClaim() {
        String email=account();var actor=auth(email);String user=jdbc.queryForObject("SELECT id FROM users WHERE email=?",String.class,email);
        jdbc.update("DELETE FROM org_email_proofs WHERE user_id=?",user);
        jdbc.update("UPDATE invitation_claims SET context_kind='LEGACY' WHERE email_canonical=?",email);
        var before=jdbc.queryForMap("SELECT * FROM invitation_claims WHERE email_canonical=?",email);String password=jdbc.queryForObject("SELECT password_hash FROM users WHERE id=?",String.class,user);
        now.set(now.get().plusSeconds(301));String command=key();identity.start(actor,command);identity.start(actor,command);var d=queue.claim(key());assertNotNull(d);String raw=cipher.decrypt(d.payload(),d.claimId(),d.generation(),d.id(),d.template());
        var in=new LinkedHashMap<String,Object>();in.put("token",raw);in.put("displayName",null);in.put("newPassword",null);
        assertCode(403,"ACCESS_DENIED",()->identity.accept(input(encode(in),"VerifyEmailInput"),auth(account())));
        identity.accept(input(encode(in),"VerifyEmailInput"),actor);
        assertEquals(password,jdbc.queryForObject("SELECT password_hash FROM users WHERE id=?",String.class,user));
        var after=jdbc.queryForMap("SELECT * FROM invitation_claims WHERE email_canonical=?",email);
        for(String field:List.of("context_kind","user_id","current_token_id","generation","claim_state"))assertEquals(before.get(field),after.get(field));
    }

    @Test void resendRevokesOldTokenAndExpiryDoesNotCreateAccount() {
        String email=address(),old=issued(email);now.set(now.get().plusSeconds(301));identity.issue(email,null,true);var d=queue.claim(key());String latest=cipher.decrypt(d.payload(),d.claimId(),d.generation(),d.id(),d.template());
        assertCode(409,"TOKEN_REVOKED",()->identity.accept(input(encode(Map.of("token",old,"displayName","Synthetic applicant","newPassword",PASSWORD)),"VerifyEmailInput"),null));
        now.set(now.get().plusSeconds(172801));assertCode(422,"TOKEN_EXPIRED",()->identity.accept(input(encode(Map.of("token",latest,"displayName","Synthetic applicant","newPassword",PASSWORD)),"VerifyEmailInput"),null));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?",Integer.class,email));
    }

    @Test void parallelAcceptCreatesExactlyOneIdentityAndProof() throws Exception {
        String email=address(),raw=issued(email);var in=input(encode(Map.of("token",raw,"displayName","Synthetic applicant","newPassword",PASSWORD)),"VerifyEmailInput");
        var start=new CountDownLatch(1);try(var executor=Executors.newFixedThreadPool(2)) {
            Callable<Integer> operation=()->{start.await();try{identity.accept(in,null);return 200;}catch(OperationFailure e){return e.status;}};
            var first=executor.submit(operation);var second=executor.submit(operation);start.countDown();assertEquals(Set.of(200,409),Set.of(first.get(30,TimeUnit.SECONDS),second.get(30,TimeUnit.SECONDS)));
        }
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?",Integer.class,email));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM org_email_proofs WHERE email_canonical=?",Integer.class,email));
    }

    @Test void taxContextIsBoundToVersionAndAttemptsAreAppendOnly() {
        var actor=auth(account());var a=apps.create(actor,key(),createInput());String id=a.get("id").toString();
        var first=checks.request(actor,id,key(),version(1));runCheck();assertEquals("COMPLETED",checks.current(actor,id).get("state"));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM network_check_attempts WHERE job_id=?",Integer.class,first.get("id")));
        var data=stored(encode(a.get("data")));apps.update(actor,id,key(),input(encode(Map.of("expectedVersion",1,"data",wire(data))),"UpdateApplicationInput"));
        assertCode(404,"RESOURCE_NOT_FOUND",()->checks.current(actor,id));checks.request(actor,id,key(),version(2));runCheck();
        assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM network_check_contexts WHERE application_id=?",Integer.class,id));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM network_check_attempts WHERE job_id=?",Integer.class,first.get("id")));
    }

    @Test void universityRegistrationQueuesIndependentReviewAndNeverCreatesOrganization() {
        var actor=auth(account());var create=(tools.jackson.databind.node.ObjectNode)createInput().deepCopy();create.put("organizationType","UNIVERSITY");
        ((tools.jackson.databind.node.ObjectNode)create.get("data").get("identityKey")).put("namespace","SCHOOL_AUTHORITY_CODE").put("code","SYNTHETIC-UTH");
        var a=apps.create(actor,key(),create);String id=a.get("id").toString();var data=stored(encode(a.get("data"))).deepCopy();
        var evidence=new ArrayList<Map<String,String>>();
        for(String category:List.of("REGISTRATION","REPRESENTATIVE_AUTHORITY")) {var f=files.upload(actor,key(),new ResourceRef(ResourceType.ORGANIZATION_APPLICATION,id),FilePurpose.VERIFICATION,new MockMultipartFile("file","evidence.pdf","application/pdf",PDF));evidence.add(Map.of("fileId",f.fileId(),"category",category));}
        ((tools.jackson.databind.node.ObjectNode)data).set("evidence",JSON.valueToTree(evidence));apps.update(actor,id,key(),input(encode(Map.of("expectedVersion",1,"data",wire(data))),"UpdateApplicationInput"));
        scanFiles(evidence.stream().map(e->e.get("fileId")).toArray(String[]::new));
        apps.transition(actor,id,key(),version(2),true);runCheck();String assessment=encode(checks.current(actor,id));assertTrue(assessment.contains("SCHOOL_REQUIRES_INDEPENDENT_REVIEW"));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM organizations WHERE name=?",Integer.class,data.get("registeredName").asString()));
    }

    @Test void missingProofAndCrossApplicationEvidenceCannotSubmit() {
        String email=account();var actor=auth(email);var first=apps.create(actor,key(),createInput());String firstId=first.get("id").toString();
        var next=(tools.jackson.databind.node.ObjectNode)createInput().deepCopy();((tools.jackson.databind.node.ObjectNode)next.get("data").get("identityKey")).put("code","0101248141");var second=apps.create(actor,key(),next);String secondId=second.get("id").toString();
        var f=files.upload(actor,key(),new ResourceRef(ResourceType.ORGANIZATION_APPLICATION,firstId),FilePurpose.VERIFICATION,new MockMultipartFile("file","registration.pdf","application/pdf",PDF));
        var data=(tools.jackson.databind.node.ObjectNode)stored(encode(second.get("data")));data.set("evidence",JSON.valueToTree(List.of(Map.of("fileId",f.fileId(),"category","REGISTRATION"))));
        assertCode(404,"RESOURCE_NOT_FOUND",()->apps.update(actor,secondId,key(),input(encode(Map.of("expectedVersion",1,"data",wire(data))),"UpdateApplicationInput")));
        assertEquals(1L,((Number)apps.detail(actor,secondId).get("version")).longValue());assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM org_application_evidence WHERE application_id=?",Integer.class,secondId));
        jdbc.update("DELETE FROM org_email_proofs WHERE email_canonical=?",email);assertCode(403,"EMAIL_PROOF_REQUIRED",()->apps.create(actor,key(),next));
        assertCode(403,"EMAIL_PROOF_REQUIRED",()->apps.transition(actor,firstId,key(),version(1),true));
    }

    @Test void expiredCheckLeasesAppendFourAttemptsAndFenceLateCompletions() {
        var actor=auth(account());var a=apps.create(actor,key(),createInput());String id=a.get("id").toString();var job=checks.request(actor,id,key(),version(1));
        var old=checkQueue.claim();assertNotNull(old);
        for(int attempt=1;attempt<=4;attempt++) {
            now.set(now.get().plusSeconds(121));assertNull(checkQueue.claim());
            checkQueue.finish(old,List.of(),null,"LIVE");
            if(attempt<4){now.set(now.get().plusSeconds(new int[]{30,120,600}[attempt-1]));var next=checkQueue.claim();assertNotNull(next);assertEquals(attempt+1,next.number());}
        }
        assertEquals("FAILED",checks.current(actor,id).get("state"));assertEquals(4,jdbc.queryForObject("SELECT COUNT(*) FROM network_check_attempts WHERE job_id=?",Integer.class,job.get("id")));
        assertEquals(4,jdbc.queryForObject("SELECT COUNT(*) FROM network_check_results r JOIN network_check_attempts a ON a.id=r.attempt_id WHERE a.job_id=? AND r.error_code='LEASE_EXPIRED'",Integer.class,job.get("id")));
    }

    @Test void sharedRollingRateLimitHasNoPerInstanceBypass() {
        var limits=new OnboardingLimits(jdbc,clock); // transactional proxy is used for production; this test wraps both instances explicitly.
        var tx=new org.springframework.transaction.support.TransactionTemplate(new org.springframework.jdbc.datasource.DataSourceTransactionManager(jdbc.getDataSource()));String scope=key();
        tx.execute(s->{limits.consume(List.of(new OnboardingLimits.Limit(scope,1,60)));return null;});
        assertCode(429,"RATE_LIMITED",()->tx.execute(s->{new OnboardingLimits(jdbc,clock).consume(List.of(new OnboardingLimits.Limit(scope,1,60)));return null;}));
        now.set(now.get().plusSeconds(61));tx.execute(s->{limits.consume(List.of(new OnboardingLimits.Limit(scope,1,60)));return null;});
    }

    @Test void draftExpiryAppendsHistoryWithoutGrantingOrDeletingEvidence() {
        var actor=auth(account());var a=apps.create(actor,key(),createInput());String id=a.get("id").toString();
        var f=files.upload(actor,key(),new ResourceRef(ResourceType.ORGANIZATION_APPLICATION,id),FilePurpose.VERIFICATION,new MockMultipartFile("file","registration.pdf","application/pdf",PDF));
        now.set(now.get().plus(Duration.ofDays(90)));
        new org.springframework.transaction.support.TransactionTemplate(transactions).execute(s->{new ApplicationExpiry(jdbc,audit,clock,true).tick();return null;});
        assertEquals("EXPIRED",apps.detail(actor,id).get("state"));assertEquals(2L,((Number)apps.detail(actor,id).get("version")).longValue());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM org_application_history WHERE application_id=? AND action='ORG_APPLICATION_EXPIRED'",Integer.class,id));
        assertEquals(f.fileId(),files.metadata(actor,f.fileId()).fileId());assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=?",Integer.class,a.get("ownerUserId")));
    }

    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="frontend.e2e",matches="true")
    void browserRegistrationAndApplicationWorkflow() throws Exception {
        String applicant=account(),newAddress=address();boolean windows=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");
        var builder=windows?new ProcessBuilder("cmd.exe","/c","npx.cmd playwright test tests/organization-onboarding-runtime.spec.ts"):new ProcessBuilder("npx","playwright","test","tests/organization-onboarding-runtime.spec.ts");
        builder.directory(new java.io.File("web-demo"));var env=builder.environment();env.put("API_PROXY_TARGET","http://localhost:"+port);env.put("E2E_PORT","5193");env.put("E2E_REPORT_FILE","../target/organization-onboarding-browser.xml");env.put("ORG_E2E","true");env.put("ORG_EMAIL",applicant);env.put("ORG_NEW_EMAIL",newAddress);env.put("ORG_PASSWORD",PASSWORD);env.put("ORG_MAILPIT","http://"+MAIL.getHost()+":"+MAIL.getMappedPort(8025));
        builder.redirectErrorStream(true).redirectOutput(new java.io.File("target/organization-onboarding-browser.log"));var process=builder.start();long deadline=System.nanoTime()+Duration.ofMinutes(4).toNanos();
        try(var scannerWorker=new FileScanWorker(scans,storage,scanner)) {
            while(process.isAlive()&&System.nanoTime()<deadline) {
                var d=queue.claim(key());if(d!=null) {
                    if(d.template().equals("ORG_EXISTING_LOGIN_V1"))mail.organizationLogin(d.email(),d.messageId());
                    else if(ActivationMailQueue.isOrganizationNotice(d.template()))mail.organizationStatus(d.email(),d.messageId());
                    else mail.organizationProof(d.email(),cipher.decrypt(d.payload(),d.claimId(),d.generation(),d.id(),d.template()),d.messageId());
                    queue.complete(d,null,false);
                }
                scannerWorker.runOne();var work=checkQueue.claim();if(work!=null)org.springframework.test.util.ReflectionTestUtils.invokeMethod(checkWorker,"process",work);Thread.sleep(150);
            }
        }finally{if(process.isAlive()){process.destroyForcibly();fail("Browser harness deadline exceeded; see target/organization-onboarding-browser.log");}}
        assertEquals(0,process.exitValue(),"See target/organization-onboarding-browser.log");
    }

    @Test void batchTwoApprovalIsAtomicAndIndependent() throws Exception {var owner=auth(account());var admin=administrator();var app=submitted(owner,false);String id=app.get("id").toString();assertCode(422,"CHECKLIST_INCOMPLETE",()->as(admin,()->review.decide(admin,id,key(),approval(app,false))));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM organization_identity_keys WHERE normalized_code=?",Integer.class,((Map<?,?>)((Map<?,?>)app.get("data")).get("identityKey")).get("code")));var ready=reviewed(admin,app);String command=key();var decision=approval(ready,false);var done=as(admin,()->review.decide(admin,id,command,decision));assertEquals("APPROVED",done.get("state"));String org=done.get("targetOrganizationId").toString();assertEquals("VERIFIED",jdbc.queryForObject("SELECT status FROM organizations WHERE id=?",String.class,org));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates WHERE organization_id=? AND state='ACTIVE'",Integer.class,org));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=? AND organization_id=? AND role='ENTERPRISE' AND active=true",Integer.class,app.get("ownerUserId"),org));assertEquals(done.get("id"),as(admin,()->review.decide(admin,id,command,decision)).get("id"));assertCode(401,"SESSION_EXPIRED",()->identity.status(owner));var fresh=auth(jdbc.queryForObject("SELECT email FROM users WHERE id=?",String.class,app.get("ownerUserId")));assertFalse(apps.detail(fresh,id).containsKey("internalNote"));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM enterprise_verifications WHERE enterprise_org_id=?",Integer.class,org));}

    @Test void batchTwoRequestInfoPreservesSubmissionAndRejectsSelfReview() throws Exception {var admin=administrator();var app=submitted(admin,false);assertCode(403,"REVIEWER_CONFLICT",()->as(admin,()->review.detail(admin,app.get("id").toString())));var reviewer=administrator();var request=(tools.jackson.databind.node.ObjectNode)approval(app,false).deepCopy();request.put("decision","REQUEST_INFO");request.put("reasonCode","ADDITIONAL_INFO_REQUIRED");request.set("mandatePlan",JSON.nullNode());request.set("missingFields",JSON.valueToTree(List.of("representativeBasis")));var result=as(reviewer,()->review.decide(reviewer,app.get("id").toString(),key(),request));assertEquals("NEEDS_CHANGES",result.get("state"));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM org_application_submissions WHERE application_id=?",Integer.class,app.get("id")));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates WHERE source_application_id=?",Integer.class,app.get("id")));}

    @Test void batchTwoSchoolSetupAndMemberConsentWithoutSeededBusinessRights() throws Exception {String ownerEmail=account();var owner=auth(ownerEmail);var admin=administrator();var app=reviewed(admin,submitted(owner,true));var done=as(admin,()->review.decide(admin,app.get("id").toString(),key(),approval(app,true)));String org=done.get("targetOrganizationId").toString();owner=auth(ownerEmail);var fresh=owner;var mandate=(Map<String,Object>)((List<?>)organizationAuthority.own(owner,0,25).get("content")).getFirst();var term=termManagement.create(owner,key(),input(encode(Map.of("schoolOrgId",org,"termCode","2027-ONE","startDate","2027-01-01","endDate","2027-06-30","expectedMandateVersion",mandate.get("version"))),"TermInput"));String termId=term.get("id").toString();assertCode(422,"CATALOG_REQUIRED",()->termManagement.update(fresh,termId,key(),version(1),"ACTIVATE"));var cat=new LinkedHashMap<String,Object>();cat.put("expectedCatalogVersion",null);cat.put("expectedTermVersion",1);cat.put("expectedMandateVersion",1);cat.put("entries",List.of(Map.of("kind","MAJOR","code","IT","name","Information technology","majorCodes",List.of(),"status","ACTIVE")));catalogManagement.replace(owner,termId,key(),input(encode(cat),"CatalogInput"));term=termManagement.update(owner,termId,key(),version(1),"ACTIVATE");assertEquals("ACTIVE",term.get("status"));String memberEmail=account();var member=auth(memberEmail);String memberId=vn.utbridora.auth.operations.WorkflowValues.actor(member);var invite=members.invite(owner,org,key(),input(encode(Map.of("email",memberEmail,"role","SCHOOL_STAFF","expectedMandateVersion",1)),"InviteMemberInput"));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=? AND organization_id=?",Integer.class,memberId,org));var accept=new LinkedHashMap<String,Object>();accept.put("token",null);accept.put("displayName",null);accept.put("newPassword",null);accept.put("expectedVersion",1);String hash=jdbc.queryForObject("SELECT password_hash FROM users WHERE id=?",String.class,memberId);members.respond(member,invite.get("id").toString(),input(encode(accept),"AcceptMemberInput"),true);assertEquals(hash,jdbc.queryForObject("SELECT password_hash FROM users WHERE id=?",String.class,memberId));var grant=Map.of("subjectUserId",memberId,"expectedMandateVersion",1,"permissionCodes",List.of("schoolRosterImport:manage"),"profileReadFields",List.of(),"validFrom",now.get().toString(),"validUntil",now.get().plusSeconds(86400).toString(),"decisionRef","SYNTHETIC-STAFF");var root=mandateRoots.issue(owner,termId,key(),input(encode(grant),"DelegationInput"));assertTrue(delegationAccess.currentAssignment(root.get("id").toString(),memberId,org,termId,"schoolRosterImport:manage"));assertFalse(delegationAccess.currentAssignment(root.get("id").toString(),memberId,org,termId,"student_profile:school:read"));jdbc.update("INSERT INTO organization_emergency_grants VALUES(?,?,?,?)",vn.utbridora.auth.operations.WorkflowValues.actor(admin),"organization:emergency:restrict",java.sql.Timestamp.from(now.get().plusSeconds(172800)),"SYNTHETIC-EXPLICIT-GRANT");var restriction=new LinkedHashMap<String,Object>();restriction.put("targetType","MANDATE");restriction.put("targetId",mandate.get("id"));restriction.put("expectedTargetVersion",1);restriction.put("reason","Synthetic ongoing mandate compromise with scoped evidence");restriction.put("evidenceRefs",eventEvidence(org));restriction.put("affectedReviewCaseId",null);as(admin,()->governance.restrict(admin,key(),input(encode(restriction),"NetEmergencyInput")));assertFalse(delegationAccess.currentAssignment(root.get("id").toString(),memberId,org,termId,"schoolRosterImport:manage"));}

    @Test void batchTwoDualSuspendHasNoSingleAdminBypass() throws Exception {String email=account();var owner=auth(email);var maker=administrator();var checker=administrator();var app=reviewed(maker,submitted(owner,false));var done=as(maker,()->review.decide(maker,app.get("id").toString(),key(),approval(app,false)));String org=done.get("targetOrganizationId").toString();var evidence=jdbc.queryForObject("SELECT id FROM audit_logs WHERE resource_id=? AND action='ORG_MANDATE_GRANTED'",String.class,jdbc.queryForObject("SELECT id FROM organization_mandates WHERE organization_id=?",String.class,org));var proposal=input(encode(Map.of("plan",Map.of("action","SUSPEND_ORGANIZATION","targetId",org,"payload",Map.of("expectedVersion",1,"reasonCode","POLICY_VIOLATION","decisionRef","SYNTHETIC-SUSPEND")),"evidenceRefs",List.of(new LinkedHashMap<String,Object>(){{put("referenceType","AUDIT_EVENT");put("referenceId",evidence);put("entrySequence",null);}}),"reason","Synthetic independent suspension")),"NetSensitiveProposal");var pending=as(maker,()->governance.propose(maker,key(),proposal));assertEquals("VERIFIED",jdbc.queryForObject("SELECT status FROM organizations WHERE id=?",String.class,org));var confirm=input(encode(Map.of("expectedVersion",1,"snapshotSha256",pending.get("snapshotSha256"),"decision","CONFIRM","reason","Independent synthetic review")),"NetSensitiveConfirm");assertCode(403,"REVIEWER_CONFLICT",()->as(maker,()->governance.confirm(maker,pending.get("id").toString(),key(),confirm)));var applied=as(checker,()->governance.confirm(checker,pending.get("id").toString(),key(),confirm));assertEquals("APPLIED",applied.get("state"));assertEquals("SUSPENDED",jdbc.queryForObject("SELECT status FROM organizations WHERE id=?",String.class,org));}

    @Test void batchTwoAuditFailureRollsBackApprovalAndProvisioning()throws Exception{var owner=auth(account());var admin=administrator();var a=reviewed(admin,submitted(owner,false));String id=a.get("id").toString();long count=jdbc.queryForObject("SELECT COUNT(*) FROM organizations",Long.class);jdbc.execute("ALTER TABLE audit_logs ADD CONSTRAINT ck_test_organization_audit CHECK(NOT(action='ORG_APPLICATION_DECIDED' AND resource_id='"+id+"'))");try{assertThrows(RuntimeException.class,()->as(admin,()->review.decide(admin,id,key(),approval(a,false))));assertEquals("SUBMITTED",apps.detail(owner,id).get("state"));assertEquals(count,jdbc.queryForObject("SELECT COUNT(*) FROM organizations",Long.class));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates WHERE source_application_id=?",Integer.class,id));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM org_application_history WHERE application_id=? AND action='ORG_APPLICATION_DECIDED'",Integer.class,id));}finally{jdbc.execute("ALTER TABLE audit_logs DROP CHECK ck_test_organization_audit");}assertEquals("APPROVED",as(admin,()->review.decide(admin,id,key(),approval(a,false))).get("state"));}

    @Test void batchTwoStaleAndExpiredDecisionsNeverApply()throws Exception{var maker=administrator();var checker=administrator();var done=activated(auth(account()),maker,false);String org=done.get("targetOrganizationId").toString();var p=suspendProposal(maker,org);jdbc.update("UPDATE organizations SET version=version+1 WHERE id=?",org);httpStaleConfirmation(checker,p);assertEquals("STALE",jdbc.queryForObject("SELECT state FROM network_sensitive_decisions WHERE id=?",String.class,p.get("id")));assertEquals("VERIFIED",jdbc.queryForObject("SELECT status FROM organizations WHERE id=?",String.class,org));var expired=suspendProposal(maker,org);now.set(now.get().plusSeconds(86400));assertEquals("EXPIRED",confirm(checker,expired).get("state"));assertEquals("VERIFIED",jdbc.queryForObject("SELECT status FROM organizations WHERE id=?",String.class,org));}

    @Test void batchTwoNewMemberSecretAndDeclineReleaseDoNotTakeOverIdentity()throws Exception{String ownerEmail=account();var admin=administrator();String org=activated(auth(ownerEmail),admin,false).get("targetOrganizationId").toString();var owner=auth(ownerEmail);String email=address();var invite=members.invite(owner,org,key(),input(encode(Map.of("email",email,"role","ENTERPRISE","expectedMandateVersion",1)),"InviteMemberInput"));ActivationMailQueue.Dispatch dispatch=null;for(int n=0;n<30;n++){var d=queue.claim(key());if(d==null)break;if(d.template().equals("ORG_MEMBER_INVITE_V1")&&d.email().equals(email)){dispatch=d;break;}queue.complete(d,null,false);}assertNotNull(dispatch);String token=cipher.decrypt(dispatch.payload(),dispatch.claimId(),dispatch.generation(),dispatch.id(),dispatch.template());mail.organizationMember(dispatch.email(),token,dispatch.messageId(),invite.get("id").toString());queue.complete(dispatch,null,false);var accepted=members.respond(null,invite.get("id").toString(),input(encode(Map.of("token",token,"displayName","Synthetic new member","newPassword",PASSWORD,"expectedVersion",1)),"AcceptMemberInput"),true);assertEquals("ACCEPTED",accepted.get("state"));String user=vn.utbridora.auth.operations.WorkflowValues.actor(auth(email));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=? AND organization_id=? AND active=true",Integer.class,user,org));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM org_email_proofs WHERE user_id=?",Integer.class,user));assertThrows(OperationFailure.class,()->members.respond(null,invite.get("id").toString(),input(encode(Map.of("token",token,"displayName","Synthetic new member","newPassword",PASSWORD,"expectedVersion",1)),"AcceptMemberInput"),true));String declinedEmail=address();var declined=members.invite(owner,org,key(),input(encode(Map.of("email",declinedEmail,"role","ENTERPRISE","expectedMandateVersion",1)),"InviteMemberInput"));var tokenRow=jdbc.queryForMap("SELECT o.* FROM activation_mail_outbox o JOIN org_member_invitations i ON i.token_id=o.token_id WHERE i.id=?",declined.get("id"));String raw=cipher.decrypt(new ActivationMailCipher.Encrypted((byte[])tokenRow.get("encrypted_payload"),(String)tokenRow.get("key_id"),(byte[])tokenRow.get("nonce"),(byte[])tokenRow.get("tag")),tokenRow.get("claim_id").toString(),((Number)tokenRow.get("generation")).longValue(),tokenRow.get("id").toString(),"ORG_MEMBER_INVITE_V1");members.respond(null,declined.get("id").toString(),input(encode(Map.of("token",raw,"expectedVersion",1)),"DeclineMemberInput"),false);assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?",Integer.class,declinedEmail));now.set(now.get().plusSeconds(301));identity.issue(declinedEmail,null,false);assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM one_time_tokens WHERE email=? AND purpose='ORG_EMAIL_VERIFY' AND revoked_at IS NULL",Integer.class,declinedEmail));}

    @Test void batchTwoEmergencyIsDenyOnlyOverdueAndDualLifted()throws Exception{String ownerEmail=account();var maker=administrator();var checker=administrator();String org=activated(auth(ownerEmail),maker,false).get("targetOrganizationId").toString();var request=input(encode(new LinkedHashMap<String,Object>(){{put("targetType","ORGANIZATION");put("targetId",org);put("expectedTargetVersion",1);put("reason","Synthetic ongoing security incident independently documented");put("evidenceRefs",eventEvidence(org));put("affectedReviewCaseId",null);}}),"NetEmergencyInput");assertCode(403,"EMERGENCY_CAPABILITY_REQUIRED",()->as(maker,()->governance.restrict(maker,key(),request)));for(var a:List.of(maker,checker))for(String permission:List.of("organization:emergency:restrict","organization:emergency:review"))jdbc.update("INSERT INTO organization_emergency_grants VALUES(?,?,?,?)",vn.utbridora.auth.operations.WorkflowValues.actor(a),permission,java.sql.Timestamp.from(now.get().plusSeconds(259200)),"SYNTHETIC-EXPLICIT-OPERATOR-GRANT");var restriction=as(maker,()->governance.restrict(maker,key(),request));assertEquals("VERIFIED",jdbc.queryForObject("SELECT status FROM organizations WHERE id=?",String.class,org));assertFalse(core.hasOrganization(auth(ownerEmail),org,vn.utbridora.auth.user.Role.ENTERPRISE,"cooperation:enterprise:create"));var secondRequest=(tools.jackson.databind.node.ObjectNode)request.deepCopy();secondRequest.put("reason","Synthetic separate incident; independently reviewed on time");var timely=as(maker,()->governance.restrict(maker,key(),secondRequest));as(checker,()->governance.reviewEmergency(checker,timely.get("id").toString(),key(),input(encode(Map.of("expectedVersion",1,"conclusion","CONFIRM_RESTRICTION","reason","Synthetic timely independent review")),"NetEmergencyReview")));now.set(now.get().plusSeconds(86401));governance.overdue();governance.overdue();var followup=as(checker,()->governance.reviewEmergency(checker,timely.get("id").toString(),key(),input(encode(Map.of("expectedVersion",2,"conclusion","REQUEST_LIFT","reason","Synthetic later follow-up after a timely first review")),"NetEmergencyReview")));assertEquals("REVIEWED",followup.get("reviewState"));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM network_decision_events WHERE restriction_id=? AND event_type='ORG_EMERGENCY_OVERDUE'",Integer.class,timely.get("id")));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM network_decision_events WHERE restriction_id=? AND event_type='ORG_EMERGENCY_OVERDUE'",Integer.class,restriction.get("id")));var current=as(checker,()->governance.readEmergency(checker,restriction.get("id").toString()));var reason=input(encode(Map.of("expectedVersion",current.get("version"),"conclusion","REQUEST_LIFT","reason","Synthetic incident resolved; independent review requests dual lift")),"NetEmergencyReview");as(checker,()->governance.reviewEmergency(checker,restriction.get("id").toString(),key(),reason));assertEquals("ACTIVE",jdbc.queryForObject("SELECT restriction_state FROM network_emergency_restrictions WHERE id=?",String.class,restriction.get("id")));long version=jdbc.queryForObject("SELECT version FROM network_emergency_restrictions WHERE id=?",Long.class,restriction.get("id"));var p=as(maker,()->governance.propose(maker,key(),input(encode(Map.of("plan",Map.of("action","LIFT_EMERGENCY_RESTRICTION","targetId",restriction.get("id"),"payload",Map.of("expectedVersion",version,"reason","Synthetic resolved incident")),"evidenceRefs",eventEvidence(org),"reason","Synthetic dual lift request")),"NetSensitiveProposal")));assertEquals("APPLIED",confirm(checker,p).get("state"));assertEquals("LIFTED",jdbc.queryForObject("SELECT restriction_state FROM network_emergency_restrictions WHERE id=?",String.class,restriction.get("id")));assertEquals("OVERDUE",jdbc.queryForObject("SELECT review_state FROM network_emergency_restrictions WHERE id=?",String.class,restriction.get("id")));assertFalse(core.hasOrganization(auth(ownerEmail),org,vn.utbridora.auth.user.Role.ENTERPRISE,"cooperation:enterprise:create"));var liftSecond=as(maker,()->governance.propose(maker,key(),input(encode(Map.of("plan",Map.of("action","LIFT_EMERGENCY_RESTRICTION","targetId",timely.get("id"),"payload",Map.of("expectedVersion",followup.get("version"),"reason","Synthetic resolved second incident")),"evidenceRefs",eventEvidence(org),"reason","Synthetic independent second lift")),"NetSensitiveProposal")));assertEquals("APPLIED",confirm(checker,liftSecond).get("state"));assertTrue(core.hasOrganization(auth(ownerEmail),org,vn.utbridora.auth.user.Role.ENTERPRISE,"cooperation:enterprise:create"));}

    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="org.operations.browser",matches="true")
    void batchTwoBrowserReviewAndSchoolSetup()throws Exception{
        when(clock.instant()).thenAnswer(i->Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS));
        String adminEmail=account();var administrator=auth(adminEmail);String adminId=vn.utbridora.auth.operations.WorkflowValues.actor(administrator);jdbc.update("INSERT INTO memberships(id,user_id,role,active,created_at,updated_at) VALUES(?,?,'ADMIN',true,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",key(),adminId);
        String desktopOwner=account(),mobileOwner=account(),invitee=account();var desktop=submitted(auth(desktopOwner),true);var mobile=submitted(auth(mobileOwner),true);
        boolean windows=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");var builder=windows?new ProcessBuilder("cmd.exe","/c","npx.cmd playwright test tests/organization-operations-runtime.spec.ts"):new ProcessBuilder("npx","playwright","test","tests/organization-operations-runtime.spec.ts");builder.directory(new File("web-demo"));var env=builder.environment();env.put("API_PROXY_TARGET","http://localhost:"+port);env.put("E2E_PORT","5194");env.put("E2E_REPORT_FILE","../target/organization-operations-browser.xml");env.put("ORG_OPERATIONS_E2E","true");env.put("ORG_ADMIN_EMAIL",adminEmail);env.put("ORG_DESKTOP_OWNER",desktopOwner);env.put("ORG_MOBILE_OWNER",mobileOwner);env.put("ORG_DESKTOP_APPLICATION",desktop.get("id").toString());env.put("ORG_MOBILE_APPLICATION",mobile.get("id").toString());env.put("ORG_MEMBER_EMAIL",invitee);env.put("ORG_PASSWORD",PASSWORD);builder.redirectErrorStream(true).redirectOutput(new File("target/organization-operations-browser.log"));var process=builder.start();try{assertTrue(process.waitFor(5,TimeUnit.MINUTES),"Browser harness deadline exceeded");assertEquals(0,process.exitValue(),"See target/organization-operations-browser.log");}finally{if(process.isAlive())process.destroyForcibly();}
    }

    @Test void batchTwoNomineeWithdrawalMakesProposalStaleThenReplacementAndRestoreAreAtomic()throws Exception{super.batchTwoNomineeWithdrawalMakesProposalStaleThenReplacementAndRestoreAreAtomic();}

    @Test void batchTwoIdentityChangeReservesOldAliasAndKeepsOrganizationId()throws Exception{String ownerEmail=account();var maker=administrator();var checker=administrator();String org=activated(auth(ownerEmail),maker,false).get("targetOrganizationId").toString();var owner=auth(ownerEmail);String oldKey=jdbc.queryForObject("SELECT normalized_code FROM organization_identity_keys WHERE organization_id=? AND state='CURRENT'",String.class,org);var draft=targetDraft(owner,org,"CHANGE_IDENTITY",null);String id=draft.get("id").toString();var data=(tools.jackson.databind.node.ObjectNode)stored(encode(draft.get("data")));((tools.jackson.databind.node.ObjectNode)data.get("identityKey")).put("code","UPDATED-"+key().toUpperCase(Locale.ROOT));draft=apps.update(owner,id,key(),input(encode(Map.of("expectedVersion",1,"data",wire(data))),"UpdateApplicationInput"));var changed=reviewed(maker,attachAndSubmit(owner,draft));String primary=jdbc.queryForObject("SELECT id FROM organization_mandates WHERE organization_id=? AND state='ACTIVE'",String.class,org);var revoke=as(maker,()->governance.propose(maker,key(),input(encode(Map.of("plan",Map.of("action","REVOKE_PRIMARY_MANDATE","targetId",primary,"payload",Map.of("expectedVersion",1,"reasonCode","AUTHORITY_WITHDRAWN","decisionRef","SYNTHETIC-REVOKE")),"evidenceRefs",eventEvidence(org),"reason","Synthetic withdrawn representative authority")),"NetSensitiveProposal")));confirm(checker,revoke);var blocked=applicationProposal(maker,changed);assertCode(422,"REPRESENTATIVE_AUTHORITY_REQUIRED",()->confirm(checker,blocked));as(maker,()->governance.cancel(maker,blocked.get("id").toString(),key(),input("{\"expectedVersion\":1,\"reason\":\"Synthetic authority changed; cancel stale proposal\"}","NetReason")));var recovery=reviewed(maker,attachAndSubmit(auth(ownerEmail),targetDraft(auth(ownerEmail),org,"JOIN_REPRESENTATIVE",null)));as(maker,()->review.decide(maker,recovery.get("id").toString(),key(),approval(recovery,false)));assertEquals("APPLIED",confirm(checker,applicationProposal(maker,changed)).get("state"));assertEquals("ALIAS",jdbc.queryForObject("SELECT state FROM organization_identity_keys WHERE normalized_code=? AND organization_id=?",String.class,oldKey,org));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM organization_identity_keys WHERE organization_id=? AND state='CURRENT'",Integer.class,org));assertCode(401,"SESSION_EXPIRED",()->apps.detail(owner,id));assertEquals(org,apps.detail(auth(ownerEmail),id).get("targetOrganizationId"));}

    @Test void batchTwoAccountAndMandateRestrictionsUseExactTargets()throws Exception{String firstEmail=account(),secondEmail=account();var admin=administrator();String firstOrg=activated(auth(firstEmail),admin,false).get("targetOrganizationId").toString(),secondOrg=activated(auth(secondEmail),admin,false).get("targetOrganizationId").toString();String user=vn.utbridora.auth.operations.WorkflowValues.actor(auth(firstEmail)),adminId=vn.utbridora.auth.operations.WorkflowValues.actor(admin),mandate=jdbc.queryForObject("SELECT id FROM organization_mandates WHERE organization_id=? AND state='ACTIVE'",String.class,firstOrg);jdbc.update("INSERT INTO organization_emergency_grants VALUES(?,?,?,?)",adminId,"organization:emergency:restrict",java.sql.Timestamp.from(now.get().plusSeconds(172800)),"SYNTHETIC-EXPLICIT-GRANT");for(String type:List.of("MANDATE","ACCOUNT")){String target=type.equals("ACCOUNT")?user:mandate;long version=type.equals("ACCOUNT")?jdbc.queryForObject("SELECT security_version FROM users WHERE id=?",Long.class,user):1;var in=new LinkedHashMap<String,Object>();in.put("targetType",type);in.put("targetId",target);in.put("expectedTargetVersion",version);in.put("reason","Synthetic ongoing incident confined to this exact target");in.put("evidenceRefs",eventEvidence(firstOrg));in.put("affectedReviewCaseId",null);var restriction=as(admin,()->governance.restrict(admin,key(),input(encode(in),"NetEmergencyInput")));assertEquals(type,restriction.get("targetType"));}assertFalse(core.isSelf(auth(firstEmail),user));assertTrue(core.hasOrganization(auth(secondEmail),secondOrg,vn.utbridora.auth.user.Role.ENTERPRISE,"cooperation:enterprise:create"));assertEquals("VERIFIED",jdbc.queryForObject("SELECT status FROM organizations WHERE id=?",String.class,firstOrg));assertEquals("ACTIVE",jdbc.queryForObject("SELECT state FROM organization_mandates WHERE id=?",String.class,mandate));}

    @Test void batchTwoConcurrentIndependentApprovalsHaveOneEffect()throws Exception{var owner=auth(account());var first=administrator();var second=administrator();var a=reviewed(first,submitted(owner,false));String id=a.get("id").toString();JsonNode decision=approval(a,false);var start=new CountDownLatch(1);try(var executor=Executors.newFixedThreadPool(2)){Callable<Integer> one=()->{start.await();try{as(first,()->review.decide(first,id,key(),decision));return 200;}catch(OperationFailure conflict){return conflict.status;}};Callable<Integer> two=()->{start.await();try{as(second,()->review.decide(second,id,key(),decision));return 200;}catch(OperationFailure conflict){return conflict.status;}};var left=executor.submit(one);var right=executor.submit(two);start.countDown();assertEquals(Set.of(200,409),Set.of(left.get(30,TimeUnit.SECONDS),right.get(30,TimeUnit.SECONDS)));}assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates WHERE source_application_id=?",Integer.class,id));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM org_application_history WHERE application_id=? AND action='ORG_APPLICATION_DECIDED'",Integer.class,id));}

    @Test void batchTwoNoticeFailureAndManualRetryKeepDecisionIndependent()throws Exception{var admin=administrator();var owner=auth(account());var a=submitted(owner,false);String notice=jdbc.queryForObject("SELECT id FROM org_notification_outbox WHERE application_id=? AND template_code='ORG_APPLICATION_SUBMITTED_V1'",String.class,a.get("id"));var first=queue.claim(key());assertNotNull(first);assertEquals(notice,first.id());queue.complete(first,"SMTP_TEMPORARY",false);assertEquals("SUBMITTED",apps.detail(owner,a.get("id").toString()).get("state"));now.set(now.get().plusSeconds(59));assertNull(queue.claim(key()));now.set(now.get().plusSeconds(1));var second=queue.claim(key());assertNotNull(second);queue.complete(second,"SMTP_PERMANENT",true);assertEquals("FAILED",jdbc.queryForObject("SELECT state FROM org_notification_outbox WHERE id=?",String.class,notice));long version=jdbc.queryForObject("SELECT version FROM org_notification_outbox WHERE id=?",Long.class,notice);as(admin,()->review.retryNotification(admin,notice,key(),version(version)));var retried=queue.claim(key());assertNotNull(retried);assertEquals(1,retried.attempt());queue.complete(retried,null,false);assertEquals("SENT",jdbc.queryForObject("SELECT state FROM org_notification_outbox WHERE id=?",String.class,notice));assertEquals(3,jdbc.queryForObject("SELECT COUNT(*) FROM org_notification_attempts WHERE notification_id=?",Integer.class,notice));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM org_notification_attempts WHERE notification_id=? AND retry_cycle=1 AND outcome='ACKNOWLEDGED'",Integer.class,notice));assertEquals("SUBMITTED",apps.detail(owner,a.get("id").toString()).get("state"));}
}
