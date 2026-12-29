package vn.utbridora.auth;

import java.util.Comparator;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.organization.Organization;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;

class Qa29PortalOptionsIT extends Qa01Dec29Fixture {
    JsonNode options(T3OperationsIT.Browser actor) throws Exception {
        return expect(get(actor,"/cooperation/organizations",null),200);
    }

    @Test void PO01_schoolAndEnterpriseOptionsCoexistWithTheirOwnType() throws Exception {
        member(f.staff.id,f.enterprise,Role.ENTERPRISE);
        var rows=options(f.login(f.staff,null));
        assertEquals(2,rows.size());
        assertEquals(Set.of(f.school,f.enterprise),Set.copyOf(values(rows,"id")));
        for(var row:rows){
            var id=row.get("id").asString();
            assertEquals(id.equals(f.school)?"UNIVERSITY":"ENTERPRISE",row.get("type").asString());
            assertEquals(f.jdbc.queryForObject("SELECT name FROM organizations WHERE id=?",String.class,id),row.get("name").asString());
        }
    }

    @Test void PO02_studentAndStaffMembershipAtOneSchoolDoNotDuplicateOption() throws Exception {
        member(f.staff.id,f.school,Role.STUDENT);
        assertEquals(2,f.count("memberships","user_id",f.staff.id));
        var rows=options(f.login(f.staff,null));
        assertEquals(List.of(f.school),values(rows,"id"));
    }

    @Test void PO03_sameNameComparisonBreaksTiesById() throws Exception {
        var second=f.org(Organization.Type.UNIVERSITY);
        var third=f.org(Organization.Type.UNIVERSITY);
        member(f.staff.id,second,Role.SCHOOL_STAFF);
        member(f.staff.id,third,Role.SCHOOL_STAFF);
        f.jdbc.update("UPDATE organizations SET name='QA Alpha' WHERE id=?",f.school);
        f.jdbc.update("UPDATE organizations SET name='qa ALPHA' WHERE id=?",second);
        f.jdbc.update("UPDATE organizations SET name='QA Zulu' WHERE id=?",third);
        var actor=f.login(f.staff,null);
        var tied=List.of(f.school,second).stream().sorted(Comparator.naturalOrder()).toList();
        var rows=options(actor);
        assertEquals(List.of(tied.get(0),tied.get(1),third),values(rows,"id"));
        assertEquals(rows,options(actor));
    }

    @Test void PO04_revokingOnlyOneMembershipUpdatesSameSession() throws Exception {
        var second=f.org(Organization.Type.UNIVERSITY);
        var grant=member(f.staff.id,second,Role.SCHOOL_STAFF);
        var actor=f.login(f.staff,null);
        assertEquals(Set.of(f.school,second),Set.copyOf(values(options(actor),"id")));
        assertEquals(1,f.jdbc.update("UPDATE memberships SET active=false WHERE id=?",grant.id));
        assertEquals(List.of(f.school),values(options(actor),"id"));
    }

    @Test void PO05_suspendingOneOrganizationUpdatesSameSession() throws Exception {
        var second=f.org(Organization.Type.UNIVERSITY);
        member(f.staff.id,second,Role.SCHOOL_STAFF);
        var actor=f.login(f.staff,null);
        assertEquals(Set.of(f.school,second),Set.copyOf(values(options(actor),"id")));
        assertEquals(1,f.jdbc.update("UPDATE organizations SET status='SUSPENDED' WHERE id=?",second));
        assertEquals(List.of(f.school),values(options(actor),"id"));
    }
}
