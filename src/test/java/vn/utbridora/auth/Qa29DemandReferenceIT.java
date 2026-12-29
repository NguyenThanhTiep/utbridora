package vn.utbridora.auth;

import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.modules.cooperation.application.DemandReferenceService;
import vn.utbridora.auth.modules.cooperation.application.DemandService;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import vn.utbridora.auth.modules.cooperation.integration.DemandMajorCatalogPort;
import vn.utbridora.auth.modules.cooperation.integration.DemandMajorCatalogPort.Catalog;
import vn.utbridora.auth.modules.cooperation.persistence.TermRepository;
import vn.utbridora.auth.organization.Organization;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class Qa29DemandReferenceIT extends Qa01Dec29Fixture {
    private static final String BASE="/enterprise/demand-references";

    @Test void DR01_sameNameSchoolsRemainDistinctAcrossPages() throws Exception {
        var actor=f.login(f.hr,null);
        var other=f.org(Organization.Type.UNIVERSITY);
        f.jdbc.update("UPDATE organizations SET name='QA same name' WHERE id IN (?,?)",f.school,other);
        f.jdbc.update("""
            INSERT INTO enterprise_verifications(id,enterprise_org_id,school_org_id,state,submission_no,registration_code,
            registered_name,address,contact_name,contact_email,contact_phone,evidence_file_ids_json,missing_fields_json,
            decision_ref,submitter_id,submitted_at,reviewer_id,reviewed_at,version,created_at,updated_at)
            SELECT ?,enterprise_org_id,?,state,submission_no,registration_code,registered_name,address,contact_name,
            contact_email,contact_phone,evidence_file_ids_json,missing_fields_json,decision_ref,submitter_id,
            submitted_at,reviewer_id,reviewed_at,version,created_at,updated_at FROM enterprise_verifications
            WHERE enterprise_org_id=? AND school_org_id=?
            """,T3OperationsIT.id(),other,f.enterprise,f.school);
        var expected=List.of(f.school,other).stream().sorted().toList();
        for(int page=0;page<2;page++){
            var data=expect(get(actor,BASE+"/schools?approvedOnly=true&size=1&page="+page,f.enterprise),200);
            assertEquals(2,data.get("totalElements").asInt());
            assertEquals(List.of(expected.get(page)),values(data.get("content"),"schoolOrgId"));
        }
    }

    @Test void DR02_activeTermsPageByStartDateThenId() throws Exception {
        var actor=f.login(f.hr,null);
        var a=term(f.school,"ACTIVE",3,1);
        var b=term(f.school,"ACTIVE",3,2);
        term(f.school,"CLOSED",5,3);
        term(f.org(Organization.Type.UNIVERSITY),"ACTIVE",6,4);
        var tied=List.of(a,b).stream().sorted().toList();
        var order=List.of(tied.get(0),tied.get(1),f.term);
        for(int page=0;page<3;page++){
            var data=expect(get(actor,BASE+"/terms?schoolOrgId="+f.school+"&size=1&page="+page,f.enterprise),200);
            assertEquals(3,data.get("totalElements").asInt());
            assertEquals(List.of(order.get(page)),values(data.get("content"),"termId"));
        }
    }

    @Test void DR03_paginationRejectsOutsideTheContract() throws Exception {
        var actor=f.login(f.hr,null);
        for(var path:List.of(BASE+"/schools?",BASE+"/terms?schoolOrgId="+f.school+"&")){
            for(var query:List.of("page=-1","page=10001","size=0","size=101"))
                rejection(get(actor,path+query,f.enterprise),400,"INVALID_PAGINATION");
            expect(get(actor,path+"page=0&size=1",f.enterprise),200);
        }
    }

    @Test void DR04_realForeignOrClosedTermsCannotSupplyMajors() throws Exception {
        var actor=f.login(f.hr,null);
        var foreign=term(f.org(Organization.Type.UNIVERSITY),"ACTIVE",3,1);
        var closed=term(f.school,"CLOSED",4,2);
        for(var term:List.of(foreign,closed))
            rejection(get(actor,BASE+"/majors?schoolOrgId="+f.school+"&termId="+term,f.enterprise),404,"RESOURCE_NOT_FOUND");
    }

    @Test void DR05_wrongCatalogScopeIsADependencyFailure() {
        var demands=mock(DemandService.class);
        var terms=context.getBean(TermRepository.class);
        var catalogs=mock(DemandMajorCatalogPort.class);
        @SuppressWarnings("unchecked")
        ObjectProvider<DemandMajorCatalogPort> provider=mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(catalogs);
        var reader=new DemandReferenceService(demands,f.organizations,terms,provider);
        var actor=mock(Authentication.class);
        when(catalogs.read(f.enterprise,f.school,f.term)).thenReturn(
            new Catalog(T3OperationsIT.id(),f.term,"foreign",Set.of()),
            new Catalog(f.school,f.term,"current",Set.of("IT")));
        var error=assertThrows(DemandFailure.class,()->f.tx.execute(status->reader.academic(actor,f.enterprise,f.school,f.term)));
        assertEquals(503,error.status());
        assertEquals("DEPENDENCY_UNAVAILABLE",error.code());
        var current=f.tx.execute(status->reader.academic(actor,f.enterprise,f.school,f.term));
        assertEquals("current",current.academicCatalogVersion());
    }
}
