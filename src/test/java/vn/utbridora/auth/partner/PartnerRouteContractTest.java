package vn.utbridora.auth.partner;
import java.lang.reflect.Method;import java.nio.file.*;import java.util.*;import java.util.stream.*;
import org.junit.jupiter.api.*;import static org.junit.jupiter.api.Assertions.*;
import org.springframework.web.bind.annotation.*;import org.springframework.web.util.pattern.PathPatternParser;import org.springframework.http.server.PathContainer;
/** Structural route/verb compatibility only; authorization is exercised by isolated integration tests. */
class PartnerRouteContractTest {
    record Route(String method,String pattern){}
    List<Route> routes(){var out=new ArrayList<Route>();for(Class<?> type:List.of(PartnerController.class,PublicationCampaignController.class,vn.utbridora.auth.files.FileController.class)){String prefix=type.getAnnotation(RequestMapping.class).value()[0];for(Method m:type.getDeclaredMethods()){
        if(m.isAnnotationPresent(GetMapping.class))for(String p:m.getAnnotation(GetMapping.class).value())out.add(new Route("get",prefix+p));
        if(m.isAnnotationPresent(PostMapping.class)){var annotation=m.getAnnotation(PostMapping.class);if(annotation.value().length==0)out.add(new Route("post",prefix));else for(String p:annotation.value())out.add(new Route("post",prefix+p));}
        if(m.isAnnotationPresent(PutMapping.class))for(String p:m.getAnnotation(PutMapping.class).value())out.add(new Route("put",prefix+p));
    }}return out;}
    @TestFactory Stream<DynamicTest> all22DeltaAndInheritedProfileRoutesHaveTheApprovedVerb()throws Exception{
        var operations=PartnerJson.JSON.readTree(Files.readString(Path.of("docs/contracts/extensions/partner-directory-v1.1-delta-final/operations.json")));var inherited=PartnerJson.JSON.readTree(Files.readString(Path.of("docs/contracts/extensions/organization-network-v1/operations.json")));assertEquals(22,operations.size());var all=new ArrayList<tools.jackson.databind.JsonNode>();operations.forEach(all::add);
        inherited.forEach(o->{String id=o.get("operationId").asString();if(Set.of("networkCreateProfile","networkOwnProfile","networkSaveProfile","networkPreviewProfile","networkPublishProfile","networkUnpublishProfile","networkListPartners","networkPartnerDetail","networkReferences","networkFileMetadata","networkFileContent").contains(id))all.add(o);});
        var actual=routes();var parser=new PathPatternParser();return all.stream().map(o->DynamicTest.dynamicTest(o.get("operationId").asString(),()->{String path=o.get("path").asString().replaceAll("\\{[^}]+}","11111111-1111-4111-8111-111111111111"),verb=o.get("method").asString().toLowerCase(Locale.ROOT);assertTrue(actual.stream().anyMatch(r->r.method.equals(verb)&&parser.parse(r.pattern).matches(PathContainer.parsePath(path))),verb+" "+path); }));
    }
}
