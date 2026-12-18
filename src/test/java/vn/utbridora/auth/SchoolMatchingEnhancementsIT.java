package vn.utbridora.auth;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.*;
import org.testcontainers.containers.MySQLContainer;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.modules.cooperation.application.*;
import vn.utbridora.auth.modules.matching.application.*;
import vn.utbridora.auth.modules.matching.domain.AcademicMatching;
import vn.utbridora.auth.modules.student.application.*;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos;
import vn.utbridora.auth.operations.OperationFailure;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

/** Disposable database: school authority, reviewed intent, academic proofs and real SQL paging. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={"app.demo.local.enabled=true","DEMO_PASSWORD=School-matching-test-password-123",
    "app.bootstrap.admin.email=admin@example.test","app.bootstrap.admin.password=School-matching-admin-password-456","app.t5.placement-delivery.enabled=false"})
@ActiveProfiles("local")
class SchoolMatchingEnhancementsIT {
    static final MySQLContainer<?> MYSQL=new MySQLContainer<>("mysql:8.4").withDatabaseName("utbridora");
    static {MYSQL.start();}
    @DynamicPropertySource static void database(DynamicPropertyRegistry r) {r.add("spring.datasource.url",MYSQL::getJdbcUrl);r.add("spring.datasource.username",MYSQL::getUsername);r.add("spring.datasource.password",MYSQL::getPassword);}
    @Autowired JdbcTemplate jdbc;@Autowired AuthorizationPolicy core;@Autowired SchoolDelegationService delegations;
    @Autowired MatchingService matching;@Autowired SchoolMatchingCandidates candidates;@Autowired StudentEligibilityService eligibility;
    @Autowired CooperationService cooperations;@Autowired DemandService demands;@Autowired StudentProfileService profiles;@Autowired ProposalService proposals;
    @Autowired vn.utbridora.auth.modules.matching.api.SchoolMatchingController matchingApi;
    @Autowired vn.utbridora.auth.modules.student.api.StudentEligibilityController eligibilityApi;
    static String id(int n) {return "00000000-0000-4000-8000-"+String.format("%012d",n);}
    static String key() {return UUID.randomUUID().toString();}
    Authentication as(int n) {var auth=core.currentSubject(id(n)).orElseThrow();SecurityContextHolder.getContext().setAuthentication(auth);return auth;}
    @AfterEach void clear() {SecurityContextHolder.clearContext();}

    @Test void schoolAcademicCriteriaReviewPriorityScopedBrowsingAndStaleNomination() {
        var admin=core.currentSubject(jdbc.queryForObject("SELECT id FROM users WHERE email='admin@example.test'",String.class)).orElseThrow();
        SecurityContextHolder.getContext().setAuthentication(admin);
        var grant=delegations.bootstrap(admin,key(),new SchoolDelegationService.Bootstrap(id(2),id(11),id(21),
            List.of("matching:run:execute","matching:school:detail_read","matching:school:nominate","cooperation:school:review","t5:proposal:manage","student:eligibility:school:approve","student:preference:school:review","student_profile:school:read"),
            List.of("displayName","studentCode"),Instant.now().minusSeconds(60),Instant.now().plusSeconds(86400),"DEMO-MATCHING"));
        String demandId=jdbc.queryForObject("SELECT id FROM demands LIMIT 1",String.class);
        var sent=cooperations.submitWithCooperation(as(4),id(12),key(),new CooperationService.Submit(demandId,1L));
        var approved=cooperations.decide(as(2),id(11),sent.cooperation().cooperationId(),key(),new CooperationService.Decision(sent.cooperation().version(),"APPROVE",null,"TEST-COOP",List.of()));
        var demand=demands.list(as(4),id(12),null,null,false,0,25).content().getFirst();
        var current=profiles.read(as(6),id(21));var before=current.profile();var range=demand.data().required().dateRange();
        var input=new StudentProfileDtos.ProfileInput(current.profileVersion(),id(21),before.majorCode(),true,
            demand.data().required().skills().stream().map(s->new StudentProfileDtos.CanonicalSkillInput(s.skillCode(),5,BigDecimal.TEN,null)).toList(),List.of(),true,
            List.of(new StudentProfileDtos.DateRange(range.startDate().toString(),range.endDate().toString())),before.orientationCodes(),before.subjectCodes(),before.projects(),before.certificates(),before.cvFileId(),before.phone());
        profiles.save(as(6),key(),JSON.writeValueAsString(input));
        var request=new MatchingService.Evaluate(demandId,demand.version(),demand.criteriaVersion());
        var automaticWithoutAcademicData=matching.evaluate(as(2),key(),request);
        assertEquals(1,automaticWithoutAcademicData.summary().matched());
        assertEquals(0,automaticWithoutAcademicData.summary().missingData());
        var criteria=new AcademicMatching.Criteria(3,4,new BigDecimal("90"));
        String academicBody=JSON.writeValueAsString(Map.of("demandId",demandId,"expectedDemandVersion",demand.version(),"expectedCriteriaVersion",demand.criteriaVersion(),"academicCriteria",criteria));
        var missing=matchingApi.evaluate(as(2),id(11),key(),academicBody);
        assertEquals(1,missing.summary().missingData());assertEquals(0,missing.summary().matched());
        var record=eligibility.academicRecord(as(2),id(11),id(6),id(21));
        var changed=eligibilityApi.decide(as(2),key(),JSON.writeValueAsString(new StudentEligibilityService.EligibilityDecision(id(6),id(21),record.eligibility().version(),true,"ACADEMIC_DATA_CONFIRMED","TEST-TRANSCRIPT",new StudentEligibilityService.AcademicProgressInput(3,new BigDecimal("100.5")))));
        changed=eligibilityApi.decide(as(2),key(),JSON.writeValueAsString(new StudentEligibilityService.EligibilityDecision(id(6),id(21),changed.version(),true,"DEMO_ELIGIBLE","LEGACY-CLIENT")));
        assertEquals(3,eligibility.academicRecord(as(2),id(11),id(6),id(21)).academicProgress().studyYear());
        String evaluationKey=key();
        var matched=matching.evaluate(as(2),evaluationKey,request);
        assertEquals(matched,matching.evaluate(as(2),evaluationKey,request));
        assertEquals(1,matched.summary().matched());
        String run=matched.summary().run().matchRunId();
        var page=candidates.browse(as(2),id(11),run,"MATCH",0,1,"DEMO Student","ALL","NAME_ASC");
        assertEquals(1,page.results().totalElements());assertEquals(id(6),page.results().content().getFirst().studentUserId());
        assertEquals(3,page.annotations().get(id(6)).academicProgress().studyYear());
        assertNull(page.academicCriteria());
        assertEquals(0,page.reviewedMatchingCount());
        assertFalse(JSON.writeValueAsString(page).contains("DEMO Student")); // No identity copied into Matching DTO.
        String preference=key();
        jdbc.update("INSERT INTO student_preferences(preference_id,student_user_id,school_org_id,term_id,opportunity_id,intent_version,version,status,intent_created_at,reviewed_at,reviewed_by_user_id,created_at,updated_at) VALUES(?,?,?,?,?,1,1,'REVIEWED',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6),?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",preference,id(6),id(11),id(21),approved.cooperationId(),id(2));
        var reviewed=candidates.browse(as(2),id(11),run,"MATCH",0,1,"","REVIEWED","REVIEWED_FIRST");
        assertEquals(1,reviewed.reviewedMatchingCount());assertEquals(1,reviewed.results().totalElements());
        assertEquals(0,candidates.browse(as(2),id(11),run,"MATCH",1,1,"","REVIEWED","REVIEWED_FIRST").results().content().size());
        jdbc.update("UPDATE student_preferences SET status='WITHDRAWN',withdrawn_at=UTC_TIMESTAMP(6),reviewed_at=NULL,reviewed_by_user_id=NULL WHERE preference_id=?",preference);
        assertEquals(0,candidates.browse(as(2),id(11),run,"MATCH",0,1,"","REVIEWED","SCORE_FIRST").results().totalElements());
        assertEquals(404,assertThrows(OperationFailure.class,()->candidates.browse(as(2),id(12),run,"MATCH",0,25,"","ALL","NAME_ASC")).status);
        assertThrows(OperationFailure.class,()->candidates.browse(as(4),id(11),run,"MATCH",0,25,"","ALL","REVIEWED_FIRST"));
        jdbc.update("DELETE FROM school_delegation_permissions WHERE assignment_id=? AND permission_code='student:preference:school:review'",grant.id());
        assertFalse(candidates.browse(as(2),id(11),run,"MATCH",0,25,"","ALL","REVIEWED_FIRST").capabilities().canReviewPreferences());
        assertEquals(403,assertThrows(OperationFailure.class,()->candidates.browse(as(2),id(11),run,"MATCH",0,25,"","REVIEWED","SCORE_FIRST")).status);
        jdbc.update("DELETE FROM school_delegation_permissions WHERE assignment_id=? AND permission_code='student_profile:school:read'",grant.id());
        assertEquals(403,assertThrows(OperationFailure.class,()->candidates.browse(as(2),id(11),run,"MATCH",0,25,"DEMO","ALL","NAME_ASC")).status);
        var exact=proposals.nominationCandidates(as(2),approved.cooperationId(),run,"MATCH",0,25,List.of(id(6)));
        assertTrue(exact.candidates().content().getFirst().selectable());
        eligibility.decide(as(2),key(),new StudentEligibilityService.EligibilityDecision(id(6),id(21),changed.version(),true,"ACADEMIC_DATA_CONFIRMED","TEST-UPDATED-TRANSCRIPT",new StudentEligibilityService.AcademicProgressInput(2,new BigDecimal("40"))));
        assertEquals("PROFILE_STALE",assertThrows(OperationFailure.class,()->proposals.nominate(as(2),run,key(),new ProposalService.Nominate(List.of(id(6)),demand.version(),demand.criteriaVersion(),approved.version(),null))).code);
        var failed=matching.evaluateAcademic(as(2),id(11),key(),request,criteria);
        assertEquals(1,failed.summary().notMatched());
        assertEquals(1,matching.evaluate(as(2),key(),request).summary().matched()); // Unfiltered legacy behavior remains unchanged.

        // Two additional linked, self-declared profiles in this disposable DB exercise real paging.
        for(int n:List.of(8,9)) {
            jdbc.update("INSERT INTO users(id,email,password_hash,display_name,status,created_at,updated_at) SELECT ?,?,password_hash,?,'ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM users WHERE id=?",id(n),"academic-"+n+"@example.test","Academic student "+n,id(6));
            jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,created_at) VALUES(UUID(),?,?,'STUDENT',UTC_TIMESTAMP(6))",id(n),id(11));
            jdbc.update("INSERT INTO student_rosters(id,school_org_id,student_code,user_id,full_name,email,major_code,term_code,created_at) VALUES(?,?,?,?,?,?,'SE','DEMO-WEEK1',UTC_TIMESTAMP(6))",id(100+n),id(11),"ACADEMIC"+n,id(n),"Academic student "+n,"academic-"+n+"@example.test");
            jdbc.update("INSERT INTO student_term_eligibilities(id,student_roster_id,term_code,user_id,school_org_id,term_id,school_approved,created_at) VALUES(UUID(),?,'DEMO-WEEK1',?,?,?,false,UTC_TIMESTAMP(6))",id(100+n),id(n),id(11),id(21));
            profiles.save(as(n),key(),JSON.writeValueAsString(new StudentProfileDtos.ProfileInput(0,id(21),input.majorCode(),true,input.skills(),List.of(),true,input.availablePeriods(),List.of(),List.of(),List.of(),List.of(),null,null)));
        }
        assertEquals(3,matching.evaluate(as(2),key(),request).summary().matched());
        for(int n:List.of(8,9)) eligibility.decide(as(2),key(),new StudentEligibilityService.EligibilityDecision(id(n),id(21),1L,false,"ACADEMIC_DATA_CONFIRMED","DEMO-TRANSCRIPT",new StudentEligibilityService.AcademicProgressInput(4,new BigDecimal(n==8?"90":"120"))));
        var automatic=matching.evaluate(as(2),key(),request);
        assertEquals(3,automatic.summary().matched());assertEquals(0,automatic.summary().missingData());
        String automaticRun=automatic.summary().run().matchRunId();
        assertEquals(id(9),matching.details(as(2),automaticRun,"MATCH",0,1).results().content().getFirst().studentUserId());
        assertEquals(id(8),matching.details(as(2),automaticRun,"MATCH",1,1).results().content().getFirst().studentUserId());
        assertEquals(id(9),candidates.browse(as(2),id(11),automaticRun,"MATCH",0,1,"","ALL","SCORE_FIRST").results().content().getFirst().studentUserId());
        eligibility.decide(as(2),key(),new StudentEligibilityService.EligibilityDecision(id(9),id(21),2L,false,"ACADEMIC_DATA_CONFIRMED","DEMO-NEW-TRANSCRIPT",new StudentEligibilityService.AcademicProgressInput(1,BigDecimal.TEN)));
        assertEquals(id(9),matching.details(as(2),automaticRun,"MATCH",0,1).results().content().getFirst().studentUserId()); // Old runs keep their frozen facts.
        var rerun=matching.evaluate(as(2),key(),request);
        assertEquals(id(8),matching.details(as(2),rerun.summary().run().matchRunId(),"MATCH",0,1).results().content().getFirst().studentUserId());
    }
}
