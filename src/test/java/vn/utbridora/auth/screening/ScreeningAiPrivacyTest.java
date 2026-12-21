package vn.utbridora.auth.screening;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.security.core.Authentication;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ScreeningAiPrivacyTest {
    @Test void actualPublicResultProjectionNeverContainsPrivateAssessorData(){
        var store=mock(ScreeningStore.class);var service=new ScreeningResults(store,mock(ScreeningProgression.class));var auth=mock(Authentication.class);
        Map<String,Object> plan=Map.of("id","plan"),c=new HashMap<>(Map.of("id","case","state","RESULT_PUBLISHED","published_result_id","result","version",2L,"proposal_item_id","proposal"));
        var r=new HashMap<String,Object>(Map.of("id","result","outcome","PASS","feedback","Phản hồi công khai","revision",1L,"published_at",java.sql.Timestamp.from(Instant.now()),"version",1L,"internal_note","PRIVATE_ASSESSOR_SENTINEL"));
        when(store.isLive(auth,plan,c)).thenReturn(true);when(store.allRoundsPassed(auth,plan,"proposal")).thenReturn(true);
        var result=service.publicView(c,r,plan,auth);assertFalse(result.containsKey("internalNote"));assertFalse(result.toString().contains("PRIVATE_ASSESSOR_SENTINEL"));assertEquals("Phản hồi công khai",result.get("feedback"));
        assertEquals("PRIVATE_ASSESSOR_SENTINEL",service.staffView(c,r,plan,auth).get("internalNote"));
    }
    @Test void aiDtosHaveNoAnswerKeyCandidateOrOutcomeSlots(){for(var type:List.of(ScreeningAiModels.Response.class,ScreeningAiModels.ContentResponse.class,ScreeningAiModels.RoundDraft.class)){var fields=Arrays.stream(type.getRecordComponents()).map(java.lang.reflect.RecordComponent::getName).toList();for(String forbidden:List.of("answerKey","internalNote","studentUserId","outcome","feedback","candidateAnswer"))assertFalse(fields.contains(forbidden));}}
}
