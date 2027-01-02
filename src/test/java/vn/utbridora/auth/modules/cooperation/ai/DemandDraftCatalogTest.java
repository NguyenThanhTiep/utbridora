package vn.utbridora.auth.modules.cooperation.ai;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.*;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.modules.taxonomy.domain.*;
import vn.utbridora.auth.modules.taxonomy.repository.SkillRepository;
import vn.utbridora.auth.modules.cooperation.application.DemandReferenceService;
import vn.utbridora.auth.modules.cooperation.domain.Term;
import vn.utbridora.auth.modules.cooperation.integration.DemandMajorCatalogPort.MajorEntry;
import vn.utbridora.auth.modules.cooperation.persistence.TermRepository;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class DemandDraftCatalogTest {
    @Test void activeOwnerCatalogBeyondFirstUiPageAndScopeAreReused(){
        var skills=mock(SkillRepository.class);var references=mock(DemandReferenceService.class);var terms=mock(TermRepository.class);var actor=mock(Authentication.class);var scope=new DemandDraftModels.Scope("school","term","academic","skills",null,null);
        var list=new ArrayList<Skill>();for(int i=0;i<55;i++){var s=new Skill();s.skillCode="FIXTURE_"+i;s.name="Kỹ năng kiểm thử "+i;list.add(s);}var java=new Skill();java.skillCode="JAVA";java.name="Java";list.add(java);
        when(skills.findCatalog(isNull(),eq(false),eq(SkillStatus.ACTIVE),any(Pageable.class))).thenReturn(new PageImpl<>(list,PageRequest.of(0,1000),56));
        when(references.majors(actor,"org","school","term")).thenReturn(List.of(new MajorEntry("IT","Công nghệ thông tin","ACTIVE"),new MajorEntry("OLD","Khoa học máy tính","INACTIVE")));
        var term=new Term();term.id="term";term.schoolOrgId="school";when(terms.findByIdForRead("term")).thenReturn(Optional.of(term));
        var choices=new DemandDraftAccess.DemandReferenceServiceAdapter(references,skills,terms).read(actor,"org",scope);
        assertTrue(choices.complete());assertEquals(56,choices.skills().size());assertEquals(List.of("IT"),choices.majors().stream().map(c->c.code()).toList());
        var result=DemandDraftFacts.extract(DemandDraftNaturalTest.NATURAL,new DemandDraftAccess.Snapshot("actor","context",choices.skills(),choices.majors(),choices.complete()));assertEquals("JAVA",result.suggestions().getFirst().code());
        verify(skills).findCatalog(isNull(),eq(false),eq(SkillStatus.ACTIVE),argThat(p->p.getPageNumber()==0&&p.getPageSize()==1000));verify(references).majors(actor,"org","school","term");verifyNoMoreInteractions(skills,references);
    }
    @Test void partialCatalogCannotClaimAnUnknownSkillIsAbsent(){
        var c=DemandDraftNaturalTest.catalog();var r=DemandDraftFacts.extract(DemandDraftNaturalTest.NATURAL,new DemandDraftAccess.Snapshot(c.actor(),c.contextVersion(),c.skills(),c.majors(),false));assertTrue(r.notices().stream().anyMatch(n->n.contains("phần danh mục đã đọc")));assertFalse(r.notices().stream().anyMatch(n->n.startsWith("Chưa tìm thấy Spring Boot")));assertTrue(r.required().isEmpty());
    }
}
