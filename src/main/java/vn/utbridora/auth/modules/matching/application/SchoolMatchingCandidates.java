package vn.utbridora.auth.modules.matching.application;

import java.text.Collator;
import java.text.Normalizer;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.Page;
import vn.utbridora.auth.modules.matching.domain.StrictClassifier.MatchResult;
import vn.utbridora.auth.modules.matching.domain.AcademicMatching;
import vn.utbridora.auth.modules.matching.domain.AcademicPriority;
import vn.utbridora.auth.modules.student.port.SchoolMatchingStudentPort;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** School-only browsing. Filters and sorting apply before pagination; no identity is persisted. */
@Service
public class SchoolMatchingCandidates {
    public record Annotation(boolean reviewedPreference,SchoolMatchingStudentPort.AcademicProgress academicProgress) {}
    public record Capabilities(boolean canSearchNames,boolean canReviewPreferences,boolean canManageAcademics) {}
    public record Candidates(MatchingService.MatchRunRef run,Page<MatchResult> results,Map<String,Annotation> annotations,
        Capabilities capabilities,int reviewedMatchingCount,AcademicMatching.Criteria academicCriteria) {}
    private final JdbcTemplate jdbc;private final MatchingService matching;private final SchoolMatchingStudentPort students;private final AuditService audit;
    public SchoolMatchingCandidates(JdbcTemplate jdbc,MatchingService matching,SchoolMatchingStudentPort students,AuditService audit) {this.jdbc=jdbc;this.matching=matching;this.students=students;this.audit=audit;}
    @Transactional public Candidates browse(Authentication auth,String school,String runId,String status,int page,int size,String query,String reviewed,String sort) {
        uuid(school);page(page,size);
        if(!Set.of("MATCH","MISSING_DATA","NOT_MATCH").contains(status) || !Set.of("ALL","REVIEWED","OTHER").contains(reviewed) || !Set.of("REVIEWED_FIRST","SCORE_FIRST","NAME_ASC").contains(sort) || query==null || query.length()>100) throw failure(400,"SCHEMA_VALIDATION");
        var stored=matching.read(auth,runId,"matching:school:detail_read");
        if(!school.equals(stored.schoolOrgId())) throw failure(404,"RESOURCE_NOT_FOUND");
        var context=students.context(auth,school,stored.termId(),stored.run().demandId(),!query.isBlank() || sort.equals("NAME_ASC"));
        if((!query.isBlank() || sort.equals("NAME_ASC")) && !context.canSearchNames()) throw failure(403,"ACCESS_DENIED");
        if(!reviewed.equals("ALL") && !context.canReviewPreferences()) throw failure(403,"ACCESS_DENIED");
        var rows=jdbc.query("SELECT data_json FROM match_results WHERE run_id=? AND overall_status=?",(r,n)->JSON.readValue(r.getString(1),MatchResult.class),runId,status);
        var academicFacts=stored.academics()==null?Map.<String,SchoolMatchingStudentPort.AcademicProgress>of():stored.academics().students();
        var ordered=select(rows,context,query,reviewed,sort,academicFacts);
        int from=(int)Math.min((long)page*size,ordered.size());
        var content=List.copyOf(ordered.subList(from,Math.min(from+size,ordered.size())));
        var annotations=new LinkedHashMap<String,Annotation>();
        for(var row:content) annotations.put(row.studentUserId(),new Annotation(context.reviewedStudents().contains(row.studentUserId()),
            context.canManageAcademics() && stored.academics()!=null?stored.academics().students().get(row.studentUserId()):null));
        int reviewedCount=context.canReviewPreferences()?jdbc.queryForList("SELECT student_user_id FROM match_results WHERE run_id=? AND overall_status='MATCH'",String.class,runId).stream().mapToInt(id->context.reviewedStudents().contains(id)?1:0).sum():0;
        audit.workflow(actor(auth),"MATCH_DETAILS_VIEWED",runId,school,Map.of("schoolOrgId",school,"termId",stored.termId(),"page",page,"size",size));
        return new Candidates(stored.run(),new Page<>(content,page,size,ordered.size(),(ordered.size()+size-1)/size),annotations,
            new Capabilities(context.canSearchNames(),context.canReviewPreferences(),context.canManageAcademics()),reviewedCount,stored.academics()==null?null:stored.academics().criteria());
    }
    static List<MatchResult> select(List<MatchResult> rows,SchoolMatchingStudentPort.Context context,String query,String reviewed,String sort) {
        return select(rows,context,query,reviewed,sort,Map.of());
    }
    static List<MatchResult> select(List<MatchResult> rows,SchoolMatchingStudentPort.Context context,String query,String reviewed,String sort,Map<String,SchoolMatchingStudentPort.AcademicProgress> facts) {
        String needle=normalize(query);
        var collator=Collator.getInstance(Locale.forLanguageTag("vi"));collator.setStrength(Collator.PRIMARY);
        Comparator<MatchResult> byName=Comparator.comparing(r->{var identity=context.identities().get(r.studentUserId());return identity==null || identity.displayName()==null?"\uffff":identity.displayName();},collator);
        Comparator<MatchResult> byReview=Comparator.comparing(r->!context.reviewedStudents().contains(r.studentUserId()));
        Comparator<MatchResult> byScore=Comparator.comparing(r->"MATCH".equals(r.overallStatus())?r.fitScore():null,Comparator.nullsLast(Comparator.reverseOrder()));
        Comparator<MatchResult> order=sort.equals("NAME_ASC")?byName:sort.equals("SCORE_FIRST")?byScore.thenComparing(byReview):byReview.thenComparing(byScore);
        if(!sort.equals("NAME_ASC")) order=order.thenComparing(AcademicPriority.tieBreaker(facts));
        // Reviewed wishes do not rank students who fail, or lack, required criteria.
        if(!rows.isEmpty() && !"MATCH".equals(rows.getFirst().overallStatus()) && !sort.equals("NAME_ASC")) order=Comparator.comparing(MatchResult::studentUserId);
        return rows.stream().filter(r->reviewed.equals("ALL") || context.reviewedStudents().contains(r.studentUserId())==reviewed.equals("REVIEWED"))
            .filter(r->{if(needle.isEmpty()) return true;var identity=context.identities().get(r.studentUserId());return identity!=null && normalize(Objects.toString(identity.displayName(),"")+" "+Objects.toString(identity.studentCode(),"")).contains(needle);})
            .sorted(order.thenComparing(MatchResult::studentUserId)).toList();
    }
    private static String normalize(String text) {return Normalizer.normalize(text.trim().toLowerCase(Locale.ROOT),Normalizer.Form.NFD).replaceAll("\\p{M}","").replace('đ','d');}
}
