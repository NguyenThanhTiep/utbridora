package vn.utbridora.auth.modules.student.application;

import java.nio.file.*;
import java.time.*;
import java.util.*;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.modules.student.port.StudentProfileSnapshotPort.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.modules.cooperation.domain.*;
import vn.utbridora.auth.modules.matching.domain.StrictClassifier;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

/** Build-time pure rule export. No JDBC, Spring context, HTTP or model execution. */
public class FixtureCoreExport {
    static Map<String,Object> map(Object... values){var m=new LinkedHashMap<String,Object>();for(int i=0;i<values.length;i+=2)m.put((String)values[i],values[i+1]);return m;}
    public static void main(String[] args)throws Exception {
        var root=JSON.readTree(Files.readString(Path.of(args[0])));var g=root.get("graph");var bridge=root.get("mysqlBridge");
        var profiles=new ArrayList<ProfileSnapshot>();var snapshots=new ArrayList<Object>();var sets=new ArrayList<Object>();
        var runs=new ArrayList<Object>();var results=new ArrayList<Object>();var demands=new ArrayList<Object>();
        for(var p:g.get("profiles")){
            var v=new ProfileInputParser().parse(p.get("data").toString());
            var skills=v.skills().stream().map(s->new SkillValue(s.skillCode(),s.level(),s.yearsPractice().stripTrailingZeros(),"SELF_DECLARED")).sorted(Comparator.comparing(SkillValue::skillCode)).toList();
            var periods=v.availablePeriods().stream().sorted(Comparator.comparing(x->x.startDate()+x.endDate())).toList();
            var relevant=new TreeMap<String,Object>();relevant.put("majorCode",v.majorCode());relevant.put("termId",v.termId());relevant.put("skillsDeclared",v.skillsDeclared());relevant.put("skills",skills);relevant.put("availabilityDeclared",v.availabilityDeclared());relevant.put("availablePeriods",periods);
            profiles.add(new ProfileSnapshot(p.get("id").asText(),p.get("studentUserId").asText(),p.get("schoolOrgId").asText(),v.termId(),v.majorCode(),v.skillsDeclared(),skills,v.availabilityDeclared(),periods,1,OperationLedger.payloadHash(relevant),"demo-v1",bridge.get("academicVersion").asText(),"skills-v2",Instant.parse(root.get("asOf").asText())));
        }
        long evaluated=0;
        for(var d:g.get("demands")){
            String did=d.get("id").asText();var spec=bridge.get("demands").get(did);var input=JSON.treeToValue(d.get("data"),DemandInput.class);DemandValidator.validate(input);
            String hash=DemandJson.criteriaHash(input);String setId=spec.get("datasetId").asText(),runId=spec.get("runId").asText();Instant captured=Instant.parse(spec.get("capturedAt").asText());
            var local=new ArrayList<ProfileSnapshot>();
            for(var p:profiles){if(!p.schoolOrgId().equals(d.get("schoolOrgId").asText()))continue;
                String sid=spec.get("profileSnapshotIds").get(p.studentUserId()).asText();
                local.add(new ProfileSnapshot(sid,p.studentUserId(),p.schoolOrgId(),p.termId(),p.majorCode(),p.skillsDeclared(),p.skills(),p.availabilityDeclared(),p.availablePeriods(),p.profileVersion(),p.relevantHash(),p.completenessVersion(),p.academicCatalogVersion(),p.taxonomyVersion(),captured));}
            local.sort(Comparator.comparing(ProfileSnapshot::studentUserId));
            String version=OperationLedger.payloadHash(local.stream().map(p->List.of(p.studentUserId(),p.profileVersion(),p.relevantHash())).toList());
            var set=new SnapshotSet(setId,d.get("schoolOrgId").asText(),d.get("termId").asText(),version,bridge.get("academicVersion").asText(),"skills-v2",captured,local.size());
            sets.add(set);snapshots.addAll(local.stream().map(p->map("datasetId",setId,"snapshot",p)).toList());
            for(var p:local){var result=StrictClassifier.evaluate(p,input.required(),input.preferred(),Map.of());results.add(map("runId",runId,"result",result));evaluated++;}
            var run=map("matchRunId",runId,"demandId",did,"demandVersion",d.get("version").asLong(),"criteriaVersion",1,"criteriaHash",hash,"datasetSnapshotId",setId,"profileSnapshotVersion",version,"taxonomyVersion","skills-v2","ruleVersion","strict-v1","scoringVersion","preferred-v1","state","COMPLETED","createdAt",captured,"completedAt",captured,"failureCode",null);
            runs.add(map("id",runId,"datasetId",setId,"demandId",did,"data",map("run",run,"termId",set.termId(),"schoolOrgId",set.schoolOrgId(),"enterpriseOrgId",d.get("enterpriseOrgId").asText())));
            var snapshot=new DemandCriteriaSnapshot(did,input.schoolOrgId(),d.get("enterpriseOrgId").asText(),input.termId(),input.quantity(),d.get("version").asLong(),1,"VALID",input.required(),input.preferred(),hash,input.academicCatalogVersion(),input.taxonomyVersion(),null,null,captured);
            demands.add(map("id",did,"criteriaHash",hash,"snapshot",snapshot));
        }
        var out=map("sets",sets,"snapshots",snapshots,"runs",runs,"results",results,"demands",demands,"matchingEvaluations",evaluated,"modelCalls",0,"provenance","LOCAL_SYNTHETIC_FIXTURE_PURE_RULES_NOT_RUNTIME_API_EXECUTION");
        Files.writeString(Path.of(args[1]),JSON.writeValueAsString(out),StandardOpenOption.CREATE_NEW);
        System.out.println("FIXTURE_CORE_EXPORT_PASS profiles="+profiles.size()+" matchingEvaluations="+evaluated+" modelCalls=0");
    }
}
