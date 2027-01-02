package vn.utbridora.auth.modules.cooperation.ai;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.modules.cooperation.application.DemandService;
import vn.utbridora.auth.modules.cooperation.domain.*;
import vn.utbridora.auth.modules.cooperation.integration.*;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.modules.cooperation.persistence.TermRepository;
import vn.utbridora.auth.modules.taxonomy.domain.SkillStatus;
import vn.utbridora.auth.modules.taxonomy.repository.SkillRepository;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import static vn.utbridora.auth.modules.cooperation.ai.DemandDraftModels.*;

/** The transaction and catalog locks end before the adapter constructs any prompt or calls HTTP. */
@Service
public class DemandDraftAccess {
    public record Choice(String code, String name) {}
    public record Snapshot(String actor, String contextVersion, List<Choice> skills, List<Choice> majors, boolean complete,
                           java.time.LocalDate termStart,java.time.LocalDate termEnd) {
        public Snapshot(String actor,String contextVersion,List<Choice> skills,List<Choice> majors,boolean complete){this(actor,contextVersion,skills,majors,complete,null,null);}
    }
    private final DemandService demands;
    private final DemandRepository repository;
    private final DemandReferencePort references;
    private final DemandReferenceServiceAdapter catalogs;
    public DemandDraftAccess(DemandService demands, DemandRepository repository, DemandReferencePort references,
                             DemandReferenceServiceAdapter catalogs) {
        this.demands=demands; this.repository=repository; this.references=references; this.catalogs=catalogs;
    }
    @Transactional
    public Snapshot load(Authentication actor, String enterprise, Scope scope) {
        demands.checkWorkspaceAccess(actor, enterprise); // current session + canonical demand-author permission
        if (scope==null) throw DemandFailure.invalid("scope", "Chọn trường và kỳ trước khi tạo gợi ý.");
        DemandValidator.uuid(scope.schoolOrgId(), "schoolOrgId"); DemandValidator.uuid(scope.termId(), "termId");
        if(scope.academicCatalogVersion()==null || scope.taxonomyVersion()==null
                || scope.academicCatalogVersion().length()>64 || scope.taxonomyVersion().length()>64)
            throw DemandFailure.invalid("scope", "Thiếu phiên bản danh mục.");
        if(scope.demandId()!=null) {
            String id=DemandValidator.uuid(scope.demandId(),"demandId");
            var d=repository.findLocked(id,enterprise).orElseThrow(()->new DemandFailure(404,"RESOURCE_NOT_FOUND","Không tìm thấy nhu cầu."));
            if(d.version()!=DemandValidator.version(scope.expectedVersion())) throw stale("VERSION_CONFLICT");
            if(!"DRAFT".equals(d.state()) || d.deletedAt()!=null || !repository.draftEditable(id)) throw stale("DEMAND_LOCKED");
            if(!d.data().schoolOrgId().equals(scope.schoolOrgId()) || !d.data().termId().equals(scope.termId())) throw stale("SCOPE_MISMATCH");
        } else if(scope.expectedVersion()!=null) throw DemandFailure.invalid("expectedVersion","Không có nhu cầu để kiểm tra phiên bản.");
        // Reference-only carrier; deliberately incomplete and never passed to a business writer.
        references.validate(enterprise,new DemandInput(scope.schoolOrgId(),scope.termId(),null,null,null,null,null,null,
            new RequiredCriteria(List.of(),List.of(),null),List.of(),scope.academicCatalogVersion(),scope.taxonomyVersion()));
        var choices=catalogs.read(actor,enterprise,scope);
        String user=((AppPrincipal)actor.getPrincipal()).userId();
        return new Snapshot(user, digest(user+"|"+enterprise+"|"+scope+"|"+choices), choices.skills(),choices.majors(),choices.complete(),choices.termStart(),choices.termEnd());
    }
    @Transactional
    public void check(Authentication actor,String enterprise,ContextCheck request) {
        if(request==null) throw DemandFailure.invalid("scope","Thiếu phạm vi kiểm tra.");
        var current=load(actor,enterprise,request.scope());
        if(!current.contextVersion().equals(request.contextVersion())) throw stale("CATALOG_CHANGED");
    }
    static DemandFailure stale(String code) {return new DemandFailure(409,code,"Phạm vi, phiên bản hoặc danh mục đã thay đổi. Tải lại gợi ý trước khi áp dụng.");}
    private static String digest(String text) {
        try {return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));}
        catch(java.security.NoSuchAlgorithmException e) {throw new IllegalStateException(e);}
    }
    /** Uses owner read APIs, never invents codes or copies a second catalog. */
    @Service
    public static class DemandReferenceServiceAdapter {
        public record Choices(List<Choice> skills,List<Choice> majors,boolean complete,String termStamp,java.time.LocalDate termStart,java.time.LocalDate termEnd) {
            public Choices(List<Choice> skills,List<Choice> majors,boolean complete,String termStamp){this(skills,majors,complete,termStamp,null,null);}
        }
        private final vn.utbridora.auth.modules.cooperation.application.DemandReferenceService references;
        private final SkillRepository skills;
        private final TermRepository terms;
        public DemandReferenceServiceAdapter(vn.utbridora.auth.modules.cooperation.application.DemandReferenceService references,SkillRepository skills,TermRepository terms) {this.references=references;this.skills=skills;this.terms=terms;}
        public Choices read(Authentication actor,String enterprise,Scope scope) {
            var page=skills.findCatalog(null,false,SkillStatus.ACTIVE,PageRequest.of(0,1000));
            var skillChoices=page.getContent().stream().map(s->new Choice(s.skillCode,s.name)).sorted(Comparator.comparing(Choice::code)).toList();
            var majors=references.majors(actor,enterprise,scope.schoolOrgId(),scope.termId()).stream()
                .filter(m->"ACTIVE".equals(m.status())).map(m->new Choice(m.code(),m.name())).sorted(Comparator.comparing(Choice::code)).toList();
            var term=terms.findByIdForRead(scope.termId()).orElseThrow(()->stale("SCOPE_MISMATCH"));
            return new Choices(skillChoices,majors,page.getTotalElements()<=1000,term.id+"|"+term.schoolOrgId+"|"+term.version+"|"+term.status+"|"+term.startDate+"|"+term.endDate,term.startDate,term.endDate);
        }
    }
}
