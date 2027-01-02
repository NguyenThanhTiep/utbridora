package vn.utbridora.auth.modules.cooperation.application;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.*;
import org.mockito.ArgumentMatchers;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.modules.cooperation.port.*;
import vn.utbridora.auth.modules.student.port.*;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

/** Actual Java AI-06 invitation eligibility adapter, synthetic source lineage only; no AI dependency. */
class ScreeningAiSourceConsentTest {
    final String proposal=UUID.randomUUID().toString(),coop=UUID.randomUUID().toString(),org=UUID.randomUUID().toString(),school=UUID.randomUUID().toString(),term=UUID.randomUUID().toString(),student=UUID.randomUUID().toString(),shareId=UUID.randomUUID().toString(),consent=UUID.randomUUID().toString();
    final ProposalService proposals=mock(ProposalService.class);final JdbcTemplate jdbc=mock(JdbcTemplate.class);final StudentConsentPort consents=mock(StudentConsentPort.class);final SchoolSharingPolicyPort policies=mock(SchoolSharingPolicyPort.class);final StudentProfileProjectionPort profiles=mock(StudentProfileProjectionPort.class);
    final ScreeningSourceAdapter adapter=new ScreeningSourceAdapter(proposals,jdbc,consents,policies,profiles);
    final org.springframework.security.core.Authentication auth=UsernamePasswordAuthenticationToken.authenticated(new AppPrincipal(UUID.randomUUID().toString(),"synthetic@example.test","",0,List.of()),null,List.of());
    final Instant now=Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);ProfileShareService.Share share;
    @BeforeEach void init(){
        when(proposals.cooperationForItem(proposal)).thenReturn(new CooperationService.CooperationDto(coop,UUID.randomUUID().toString(),school,org,term,"APPROVED",1,1,now,"synthetic"));
        item("SHARED",shareId,now.plusSeconds(14400));
        when(jdbc.queryForObject(contains("internship_invitations"),eq(Integer.class),any(),eq(student))).thenReturn(1);
        when(jdbc.queryForMap(contains("FROM terms"),eq(term))).thenReturn(Map.of("status","ACTIVE","end_date",java.sql.Date.valueOf("2030-12-31")));
        share=new ProfileShareService.Share(shareId,1,consent,1,student,school,term,org,proposal,"INTERNSHIP_SELECTION",List.of("skills"),now.minusSeconds(60),now.plusSeconds(7200),null,"synthetic");
        when(jdbc.query(contains("FROM profile_shares"),ArgumentMatchers.<RowMapper<ProfileShareService.Share>>any(),eq(shareId),eq(proposal))).thenAnswer(i->share==null?List.of():List.of(share));
        when(policies.current(school,term)).thenReturn(new SchoolSharingPolicyPort.SchoolSharingPolicy(school,term,1,List.of("skills"),now,"synthetic"));
        when(consents.lockAndCheckForShare(any(),any())).thenReturn(new StudentConsentPort.GrantValidation(true,List.of("skills"),now.plusSeconds(3600),1L,"VALID"));
    }
    void item(String state,String share,Instant until){when(proposals.item(proposal)).thenReturn(new ProposalService.Item(proposal,"batch",student,coop,state,1,until,"invitation",share,null));}
    @Test void validSourceUsesEarliestConsentDeadlineAndReadsNoProfile(){var source=adapter.require(auth,proposal);assertEquals(coop,source.cooperationId());assertEquals(now.plusSeconds(3600),source.latestAllowedAt());verifyNoInteractions(profiles);}
    @Test void notSharedCannotBeSuggestedOrInvited(){item("DRAFT",null,now.plusSeconds(14400));assertThrows(OperationFailure.class,()->adapter.require(auth,proposal));verifyNoInteractions(consents,profiles);}
    @Test void missingShareDeniedBeforeConsentOrProfile(){share=null;assertThrows(OperationFailure.class,()->adapter.require(auth,proposal));verifyNoInteractions(consents,profiles);}
    @Test void expiredConsentCannotBeSuggestedOrInvited(){when(consents.lockAndCheckForShare(any(),any())).thenReturn(new StudentConsentPort.GrantValidation(false,List.of(),now.minusSeconds(1),2L,"EXPIRED"));assertThrows(OperationFailure.class,()->adapter.require(auth,proposal));verifyNoInteractions(profiles);}
    @Test void expiredReservationDenied(){item("SHARED",shareId,now.minusSeconds(1));assertThrows(OperationFailure.class,()->adapter.require(auth,proposal));verifyNoInteractions(consents,profiles);}
    @Test void revokedOrExpiredShareDenied(){for(boolean revoked:List.of(true,false)){share=new ProfileShareService.Share(shareId,1,consent,1,student,school,term,org,proposal,"INTERNSHIP_SELECTION",List.of("skills"),now.minusSeconds(120),revoked?now.plusSeconds(1000):now.minusSeconds(1),revoked?now.minusSeconds(1):null,"synthetic");assertThrows(OperationFailure.class,()->adapter.require(auth,proposal));}verifyNoInteractions(consents,profiles);}
}
