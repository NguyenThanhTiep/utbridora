package vn.utbridora.auth;

import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class Qa29TermReferenceIT extends Qa01Dec29Fixture {
    private final String endpoint="/terms";

    String list(String school) {return endpoint+"?schoolOrgId="+school;}

    @Test void TR01_listsNewestCreationFirstAndBreaksDateTiesById() throws Exception {
        var school=f.org(vn.utbridora.auth.organization.Organization.Type.UNIVERSITY);
        var staff=f.user(vn.utbridora.auth.user.Role.SCHOOL_STAFF,school);
        var actor=f.login(staff,null);
        var old=term(school,"ACTIVE",3,1);
        var a=term(school,"ACTIVE",3,2);
        var b=term(school,"CLOSED",3,2);
        var tied=List.of(a,b).stream().sorted().toList();
        var order=List.of(tied.get(0),tied.get(1),old);
        for(int page=0;page<3;page++){
            var data=expect(get(actor,list(school)+"&size=1&page="+page,null),200);
            assertEquals(3,data.get("totalElements").asInt());
            assertEquals(List.of(order.get(page)),values(data.get("content"),"termId"));
        }
    }

    @Test void TR02_detailKeepsSchoolBoundaryForStudent() throws Exception {
        var actor=f.login(f.student,null);
        var foreign=term(f.org(vn.utbridora.auth.organization.Organization.Type.UNIVERSITY),"ACTIVE",3,1);
        assertEquals(f.term,expect(get(actor,endpoint+"/"+f.term,null),200).get("termId").asString());
        rejection(get(actor,endpoint+"/"+foreign,null),404,"RESOURCE_NOT_FOUND");
    }

    @Test void TR03_invalidPageAndEmptyValidPageAreDistinct() throws Exception {
        var actor=f.login(f.staff,null);
        for(var query:List.of("page=-1","page=10001","size=0","size=101"))
            rejection(get(actor,list(f.school)+"&"+query,null),400,"INVALID_PAGINATION");
        var page=expect(get(actor,list(f.school)+"&page=3&size=1",null),200);
        assertEquals(0,page.get("content").size());
        assertEquals(1,page.get("totalElements").asInt());
    }

    @Test void TR04_detailsMirrorListAndDatabaseForActiveAndClosed() throws Exception {
        var actor=f.login(f.staff,null);
        var closed=term(f.school,"CLOSED",4,2);
        var content=expect(get(actor,list(f.school),null),200).get("content");
        assertEquals(2,content.size());
        for(var item:content){
            var id=item.get("termId").asString();
            assertEquals(item,expect(get(actor,endpoint+"/"+id,null),200));
            var db=f.jdbc.queryForMap("SELECT term_code,school_org_id,start_date,end_date,status,version FROM terms WHERE id=?",id);
            assertEquals(db.get("term_code"),item.get("termCode").asString());
            assertEquals(db.get("school_org_id"),item.get("schoolOrgId").asString());
            assertEquals(db.get("start_date").toString(),item.get("startDate").asString());
            assertEquals(db.get("end_date").toString(),item.get("endDate").asString());
            assertEquals(db.get("status"),item.get("status").asString());
            assertEquals(((Number)db.get("version")).longValue(),item.get("version").asLong());
        }
        assertTrue(values(content,"termId").contains(closed));
    }

    @Test void TR05_sameSessionLosesBothReadRoutesAfterMembershipRevocation() throws Exception {
        var actor=f.login(f.staff,null);
        expect(get(actor,list(f.school),null),200);
        expect(get(actor,endpoint+"/"+f.term,null),200);
        assertEquals(1,f.jdbc.update("UPDATE memberships SET active=false WHERE user_id=? AND organization_id=? AND role='SCHOOL_STAFF'",
            f.staff.id,f.school));
        rejection(get(actor,list(f.school),null),404,"RESOURCE_NOT_FOUND");
        rejection(get(actor,endpoint+"/"+f.term,null),404,"RESOURCE_NOT_FOUND");
    }
}
