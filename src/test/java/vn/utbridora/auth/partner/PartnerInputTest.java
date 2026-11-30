package vn.utbridora.auth.partner;

import java.nio.file.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;

class PartnerInputTest {
    @Test void approvedGoldenExamplesRemainCompatible()throws Exception{
        var examples=PartnerJson.JSON.readTree(Files.readString(Path.of("docs/contracts/extensions/partner-directory-v1.1-delta-final/examples.json"))).get("examples");
        assertTrue(examples.size()>10);
        for(var e:examples){String schema=e.get("schema").asString(),body=e.get("value").toString();
            if(e.get("valid").asBoolean())assertDoesNotThrow(()->PartnerJson.input(body,schema),e.get("id").asString());
            else assertThrows(OperationFailure.class,()->PartnerJson.input(body,schema),e.get("id").asString());
        }
    }
    @ParameterizedTest @ValueSource(strings={"{\"expectedVersion\":1,\"expectedVersion\":2}","{\"expectedVersion\":1.0}","{\"expectedVersion\":1e0}","{\"expectedVersion\":NaN}","{\"expectedVersion\":1,\"extra\":true}","{\"expectedVersion\":null}","{\"expectedVersion\":1} {}"})
    void rejectsAmbiguousOrCoercedCommand(String json){assertEquals(400,assertThrows(OperationFailure.class,()->PartnerJson.input(json,"NetVersion")).status);}
    @ParameterizedTest @ValueSource(strings={"+1"," 1","1 ","01","1.0","1e1","-1","2147483648"})
    void integerQueryIsExact(String value){var r=new MockHttpServletRequest();r.addParameter("page",value);assertThrows(OperationFailure.class,()->PartnerQuery.parse(r,PartnerQuery.DIRECTORY));}
    @Test void rejectsUnknownDuplicateInvalidPairAndDates(){
        for(var params:List.of(Map.of("email","private@example.test"),Map.of("sectorCode","X"),Map.of("acceptingConnections","TRUE"),Map.of("fromDate","2026-02-30"),Map.of("fromDate","+10000-01-01"),Map.of("fromDate","2026-02-02","toDate","2026-02-01"))){var r=new MockHttpServletRequest();params.forEach(r::addParameter);assertThrows(OperationFailure.class,()->PartnerQuery.parse(r,PartnerQuery.DIRECTORY));}
        var r=new MockHttpServletRequest();r.addParameter("name","first","second");assertThrows(OperationFailure.class,()->PartnerQuery.parse(r,PartnerQuery.DIRECTORY));
    }
    @Test void acceptsOpenDateBoundsAndCodePointLimitWithoutNewFilters(){
        var r=new MockHttpServletRequest();r.addParameter("name","  A\u0301 ");r.addParameter("fromDate","2026-01-01");r.addParameter("size","100");var q=PartnerQuery.parse(r,PartnerQuery.DIRECTORY);assertEquals("Á",q.values().get("name"));assertEquals(100,q.size());assertEquals(0,q.page());
    }
    @Test void acceptsPluralSelectionsAndKeepsLegacyScalarPairs(){
        var r=new MockHttpServletRequest();
        r.addParameter("organizationTypes","[\"UNIVERSITY\",\"ENTERPRISE\"]");
        r.addParameter("sectorRefs","[{\"namespace\":\"CATALOG\",\"code\":\"IT\"},{\"namespace\":\"OTHER\",\"code\":\"EDU\"}]");
        var filters=PartnerDirectoryFilters.from(PartnerQuery.parse(r,PartnerQuery.DIRECTORY).values());
        assertEquals(List.of("UNIVERSITY","ENTERPRISE"),filters.organizationTypes());
        assertEquals(List.of(new PartnerDirectoryFilters.Sector("CATALOG","IT"),new PartnerDirectoryFilters.Sector("OTHER","EDU")),filters.sectors());
        var legacy=new MockHttpServletRequest();legacy.addParameter("organizationType","ENTERPRISE");legacy.addParameter("sectorNamespace","CATALOG");legacy.addParameter("sectorCode","IT");
        var single=PartnerDirectoryFilters.from(PartnerQuery.parse(legacy,PartnerQuery.DIRECTORY).values());
        assertEquals(List.of("ENTERPRISE"),single.organizationTypes());assertEquals(List.of(filters.sectors().getFirst()),single.sectors());
    }
    @Test void rejectsMalformedPluralFiltersAndAmbiguousScalarMixes(){
        for(String invalid:List.of("[]","{}","[\"ADMIN\"]","[\"ENTERPRISE\",\"ENTERPRISE\"]","[\"ENTERPRISE\",false]","[\"ENTERPRISE\"] {}")){
            var r=new MockHttpServletRequest();r.addParameter("organizationTypes",invalid);assertThrows(OperationFailure.class,()->PartnerQuery.parse(r,PartnerQuery.DIRECTORY),invalid);
        }
        for(String invalid:List.of("[]","false","[null]","[{\"namespace\":\"A\"}]","[{\"namespace\":\"A\",\"code\":false}]","[{\"namespace\":\"A\",\"code\":\" \"}]","[{\"namespace\":\"A\",\"code\":\"IT\",\"extra\":true}]","[{\"namespace\":\"A\",\"code\":\"IT\"},{\"namespace\":\" A \",\"code\":\"IT\"}]")){
            var r=new MockHttpServletRequest();r.addParameter("sectorRefs",invalid);assertThrows(OperationFailure.class,()->PartnerQuery.parse(r,PartnerQuery.DIRECTORY),invalid);
        }
        var types=new MockHttpServletRequest();types.addParameter("organizationType","ENTERPRISE");types.addParameter("organizationTypes","[\"UNIVERSITY\"]");assertThrows(OperationFailure.class,()->PartnerQuery.parse(types,PartnerQuery.DIRECTORY));
        var sectors=new MockHttpServletRequest();sectors.addParameter("sectorNamespace","A");sectors.addParameter("sectorCode","IT");sectors.addParameter("sectorRefs","[{\"namespace\":\"B\",\"code\":\"IT\"}]");assertThrows(OperationFailure.class,()->PartnerQuery.parse(sectors,PartnerQuery.DIRECTORY));
        var duplicate=new MockHttpServletRequest();duplicate.addParameter("organizationTypes","[\"ENTERPRISE\"]","[\"UNIVERSITY\"]");assertThrows(OperationFailure.class,()->PartnerQuery.parse(duplicate,PartnerQuery.DIRECTORY));
    }
}
