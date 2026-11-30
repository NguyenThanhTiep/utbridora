package vn.utbridora.auth.partner;

import java.time.Instant;import java.util.*;import org.junit.jupiter.api.Test;import static org.junit.jupiter.api.Assertions.*;

class PartnerLegacyProjectionTest {
    @Test void runtimeAvailabilityMarkersNeverEscapeTheLegacyActionEnum(){
        var source=PartnerProfiles.blankDraft();source.put("summary","Giới thiệu mô phỏng");source.put("description","Nội dung mô phỏng đầy đủ");
        var core=new LinkedHashMap<String,Object>();for(String name:List.of("summary","description","conditions","locationCodes","sectorRefs","periods","workItems","mentorSupport"))core.put(name,source.get(name));
        var adapter=new PartnerProfiles(null,null,null,null,null,null,null);
        for(String action:List.of("CONNECTION_NOT_YET_AVAILABLE","SEND_CONNECTION","OPEN_CONNECTION","OPEN_T5","NO_ACTION")){
            var full=PartnerJson.obj("organizationId","11111111-1111-4111-8111-111111111111","organizationType","ENTERPRISE","legalName","Mô phỏng","organizationVersion",1,"publicationVersion",1,"core",core,"website",null,"expectedPlaces",null,"contacts",List.of(),"connectionAvailability","UNAVAILABLE","publishedAt",Instant.parse("2026-11-29T00:00:00Z"),"actions",List.of(action));
            var legacy=adapter.legacyProjection(full);PartnerJson.require(PartnerJson.tree(legacy),"NetPartner");assertEquals(List.of(action.equals("CONNECTION_NOT_YET_AVAILABLE")?"NO_ACTION":action),legacy.get("actions"));assertEquals(false,((Map<?,?>)legacy.get("data")).get("acceptingConnections"));
        }
    }
}
