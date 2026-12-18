package vn.utbridora.auth;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.*;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.modules.cooperation.application.*;
import vn.utbridora.auth.modules.student.application.StudentConsentService;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;
import static vn.utbridora.auth.EnterpriseProposalIT.id;
import static vn.utbridora.auth.EnterpriseProposalIT.key;

/** Reuses the reviewed fixture by composition, without duplicating its inherited test suite. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "app.demo.local.enabled=true","DEMO_PASSWORD=Synthetic-week3-test-password-123",
    "app.bootstrap.admin.email=admin@example.test","app.bootstrap.admin.password=Synthetic-week3-admin-password-456",
    "app.t5.placement-delivery.enabled=false","logging.level.org.springframework.jdbc=WARN"})
@ActiveProfiles("local") @TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ConversationIdentityIT {
    @DynamicPropertySource static void database(DynamicPropertyRegistry properties){EnterpriseProposalIT.database(properties);}
    @Autowired ApplicationContext context;
    @Autowired vn.utbridora.auth.collaboration.ConversationIdentityProjection identity;
    @org.springframework.test.context.bean.override.mockito.MockitoBean(name="placementClock") java.time.Clock clock;
    @LocalServerPort int port;
    EnterpriseProposalIT f;
    @BeforeAll void setup()throws Exception{f=new EnterpriseProposalIT();context.getAutowireCapableBeanFactory().autowireBean(f);f.port=port;f.placementClock=clock;f.setup();}
    @BeforeEach void fixture(){f.fixture();}
    @AfterEach void cleanup(){f.cleanup();}

    @Test void liveDisplayNameConsentAndDenialDoesNotPoisonCallerTransaction()throws Exception{
        String alias=f.jdbc.queryForObject("SELECT display_name FROM users WHERE id=?",String.class,id(6));
        f.jdbc.update("UPDATE users SET display_name='STUDENT_ACCOUNT_ALIAS' WHERE id=?",id(6));
        try{
            var response=f.http(f.school,"PUT","/school/terms/"+id(21)+"/profile-sharing-policy",JSON.writeValueAsString(new SchoolSharingPolicyService.Update(0L,List.of("displayName"))),id(11),key(),true);assertEquals(200,response.statusCode(),response.body());
            var invitation=f.proposals.invite(f.as(2),f.f.proposalId(),key(),new ProposalService.Invite(1L,null));
            f.proposals.decide(f.as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("ACCEPT",1L,null,null));
            long lineage=f.jdbc.queryForObject("SELECT COALESCE(MAX(version),0) FROM student_consent_lineages WHERE student_user_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(21),id(12));
            var consent=f.consents.grant(f.as(6),key(),new StudentConsentService.GrantConsent(invitation.invitationId(),"INTERNSHIP_SELECTION",List.of("displayName"),Instant.now().plusSeconds(3600),"demo-consent-v1",1L,lineage));
            var share=f.shares.grant(f.as(2),f.f.proposalId(),key(),new ProfileShareService.GrantProfileShare(f.f.proposalId(),consent.consentId(),consent.consentVersion(),3L,List.of("displayName"),consent.expiresAt()));
            var viewer=f.as(4);var tx=new TransactionTemplate(f.transactions);
            String academicName=f.jdbc.queryForObject("SELECT full_name FROM student_rosters WHERE user_id=? AND school_org_id=?",String.class,id(6),id(11));
            assertNotEquals("STUDENT_ACCOUNT_ALIAS",academicName);
            assertEquals(academicName,tx.execute(status->identity.read(viewer,id(12),id(6),id(21),share.shareId())));
            f.consents.revoke(f.as(6),consent.consentId(),key(),new StudentConsentService.Revoke(consent.lineageVersion(),"STUDENT_REVOKED"));
            tx.executeWithoutResult(status->{
                assertEquals(403,assertThrows(OperationFailure.class,()->identity.read(viewer,id(12),id(6),id(21),share.shareId())).status);
                f.jdbc.update("INSERT INTO collaboration_notification_preferences(user_id,important_email,chat_digest,version) VALUES(?,true,false,1)",id(4));
            });
            assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_notification_preferences WHERE user_id=?",Integer.class,id(4)));
        }finally{f.jdbc.update("UPDATE users SET display_name=? WHERE id=?",alias,id(6));f.jdbc.update("DELETE FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",id(11),id(21));f.jdbc.update("DELETE FROM collaboration_notification_preferences WHERE user_id=?",id(4));}
    }
}
