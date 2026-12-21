package vn.utbridora.auth.partner;
import java.util.*;
import org.junit.jupiter.api.*;
import vn.utbridora.auth.onboarding.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
class AssistantAdminStatsTest {
    final OrganizationReview applications=mock(OrganizationReview.class);final OrganizationGovernance decisions=mock(OrganizationGovernance.class);final NetworkReviewCases cases=mock(NetworkReviewCases.class);
    final AssistantAdminStats service=new AssistantAdminStats(applications,decisions,cases);
    final AppPrincipal p=new AppPrincipal(AssistantStatsAccessTest.id(1),"admin@synthetic.test",null,1,List.of());
    static Map<String,Object> page(List<?> content,long total,int page){return Map.of("content",content,"totalElements",total,"page",page);}
    @BeforeEach void queues(){when(applications.list(any(),eq("SUBMITTED"),eq(0),eq(1))).thenReturn(page(List.of(),2,0));when(cases.list(any(),eq(true),anyString(),eq(0),eq(1))).thenReturn(page(List.of(),3,0));when(decisions.list(any(),eq(0),eq(100))).thenReturn(page(List.of(Map.of("state","PROPOSED")),1,0));}
    @Test void usesOnlyCanonicalVisibleTotals(){var r=service.answer(p);assertTrue(r.coverage().complete());assertTrue(r.reply().contains("được đọc: 2"));assertTrue(r.reply().contains("được đọc: 6"));verify(decisions).list(any(),eq(0),eq(100));}
    @Test void missingPermissionLeavesThatQueueUnknownInsteadOfZero(){when(applications.list(any(),anyString(),anyInt(),anyInt())).thenThrow(new OperationFailure(403,"ACCESS_DENIED","synthetic",null));var r=service.answer(p);assertFalse(r.coverage().complete());assertFalse(r.reply().contains("Hồ sơ tổ chức"));assertTrue(r.reply().contains("chưa đầy đủ"));}
    @Test void secondPageIsReadBeforeConcludingTheDecisionCount(){var first=new ArrayList<Map<String,Object>>();for(int i=0;i<100;i++)first.add(Map.of("state","CONFIRMED"));when(decisions.list(any(),eq(0),eq(100))).thenReturn(page(first,145,0));var second=new ArrayList<Map<String,Object>>();for(int i=0;i<45;i++)second.add(Map.of("state","PROPOSED"));when(decisions.list(any(),eq(1),eq(100))).thenReturn(page(second,145,1));var r=service.answer(p);assertTrue(r.coverage().complete());assertEquals(145L,r.coverage().evaluatedRecords());assertTrue(r.reply().contains("145 bản ghi đã đọc: 45"));}
    @Test void unavailableQueueIsNotMisrepresentedAsNoPendingItems(){when(cases.list(any(),eq(true),anyString(),anyInt(),anyInt())).thenThrow(new OperationFailure(503,"UNAVAILABLE","synthetic",null));assertThrows(OperationFailure.class,()->service.answer(p));}
}
