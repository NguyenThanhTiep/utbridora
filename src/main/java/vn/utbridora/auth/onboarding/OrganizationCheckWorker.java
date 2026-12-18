package vn.utbridora.auth.onboarding;

import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.modules.cooperation.application.TaxAssessmentEngine;
import vn.utbridora.auth.modules.cooperation.domain.TaxCodeValidator;
import vn.utbridora.auth.modules.cooperation.integration.TaxVerificationProperties;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

/** Remote I/O occurs outside database transactions; completion is fenced by a finite lease. */
@Component
@Import(OrganizationCheckWorker.Scheduling.class)
public class OrganizationCheckWorker implements AutoCloseable {
    @EnableScheduling
    @ConditionalOnProperty(name="app.onboarding.check-worker-enabled", havingValue="true", matchIfMissing=true)
    static class Scheduling {}

    private static final Logger log = LoggerFactory.getLogger(OrganizationCheckWorker.class);
    private final OrganizationCheckQueue queue;private final TaxAssessmentEngine tax;private final TaxVerificationProperties config;private final JdbcTemplate jdbc;private final boolean enabled;
    private final AtomicBoolean busy=new AtomicBoolean();
    private final ExecutorService executor=Executors.newSingleThreadExecutor(Thread.ofPlatform().daemon().name("organization-check-",0).factory());
    public OrganizationCheckWorker(OrganizationCheckQueue queue,TaxAssessmentEngine tax,TaxVerificationProperties config,JdbcTemplate jdbc,@Value("${app.onboarding.check-worker-enabled:true}") boolean enabled) {this.queue=queue;this.tax=tax;this.config=config;this.jdbc=jdbc;this.enabled=enabled;}
    @jakarta.annotation.PostConstruct void reportWorkerConfiguration() {
        log.info("Organization check worker enabled={}, taxMode={}", enabled, config.mode());
    }
    @Scheduled(fixedDelay=2000) public void tick() {
        if(!enabled || !busy.compareAndSet(false,true))return;
        try {executor.execute(()->{try {runOne();}finally {busy.set(false);}});}
        catch(RejectedExecutionException shutdown) {busy.set(false);}
    }
    @Override @jakarta.annotation.PreDestroy public void close() {executor.shutdownNow();}
    private void runOne() {
        try {
            var w=queue.claim();if(w==null)return;
            try {process(w);}catch(RuntimeException unavailable) {
                log.warn("Organization check attempt failed: jobId={}, attempt={}, failureType={}", w.job(), w.number(), unavailable.getClass().getSimpleName());
                queue.finish(w,List.of(),"CHECK_UNAVAILABLE","LEGACY_UNKNOWN");
            }
        }catch(RuntimeException unavailable) {
            log.debug("Organization check queue unavailable: failureType={}", unavailable.getClass().getSimpleName());
        }
    }
    void process(OrganizationCheckQueue.Work w) {
        var data=stored(w.input());var identity=data.get("identityKey");String code=identity.get("code").asString();
        boolean enterprise=identity.get("namespace").asString().equals("ENTERPRISE_REG_CODE"),operational=w.policy().startsWith("ORG-OPERATIONAL");
        String source=config.mode().equals("mock")?"MOCK":"LIVE";var now=Instant.now();
        List<Map<String,Object>> results=new ArrayList<>();
        boolean valid=!enterprise||TaxCodeValidator.validate(code).validEnterprise();
        results.add(outcome("STRUCTURE",valid?"PASS":"MISMATCH",valid?"STRUCTURE_VALID":"INVALID_TAX_CODE","MANUAL",null,now,code,null,null));
        String error=null;
        if(!enterprise) {
            results.add(outcome("LEGAL_IDENTITY","NEEDS_REVIEW","SCHOOL_REQUIRES_INDEPENDENT_REVIEW","MANUAL",null,now,code,null,null));
        } else if(operational && source.equals("MOCK")) {
            results.add(outcome("LEGAL_IDENTITY","UNAVAILABLE","SOURCE_MODE_MISMATCH","MOCK","mock",now,code,null,null));
        } else if(valid) {
            var assessment=tax.assess(code,data.get("registeredName").asString(),data.get("address").asString());
            source="mock".equals(assessment.provider())?"MOCK":"LIVE";
            boolean mismatch=operational&&source.equals("MOCK");
            String status=mismatch?"UNAVAILABLE":switch(assessment.lookupStatus()){case FOUND->assessment.taxpayerStatus()==vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort.TaxpayerStatus.ACTIVE?"PASS":"MISMATCH";case NOT_FOUND->"NEEDS_REVIEW";case UNAVAILABLE,SKIPPED->"UNAVAILABLE";};
            results.add(outcome("LEGAL_IDENTITY",status,mismatch?"SOURCE_MODE_MISMATCH":assessment.lookupStatus().name(),source,assessment.provider(),assessment.checkedAt(),assessment.normalizedTaxCode(),assessment.officialName(),assessment.officialAddress()));
            results.add(outcome("NAME_ADDRESS",assessment.nameMatch()==null?"UNAVAILABLE":assessment.mismatchedFields().isEmpty()?"PASS":"MISMATCH","NAME_ADDRESS_REQUIRES_REVIEW",source,assessment.provider(),assessment.checkedAt(),code,null,null));
            if(assessment.lookupStatus()==vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView.LookupStatus.UNAVAILABLE&&!mismatch)error="UPSTREAM_UNAVAILABLE";
        } else results.add(outcome("LEGAL_IDENTITY","NEEDS_REVIEW","INVALID_TAX_CODE","MANUAL",null,now,code,null,null));
        results.add(outcome("CONTACT","NEEDS_REVIEW","CONTACT_REQUIRES_INDEPENDENT_REVIEW","MANUAL",null,now,null,null,null));
        boolean clean=!data.get("evidence").isEmpty();
        for(var e:data.get("evidence"))clean&=jdbc.queryForObject("SELECT COUNT(*) FROM files f JOIN file_bindings b ON b.file_id=f.id WHERE f.id=? AND f.scan_status='CLEAN' AND f.deleted_at IS NULL AND b.binding_kind='ORGANIZATION_APPLICATION' AND b.resource_id=? AND b.purpose='VERIFICATION'",Long.class,e.get("fileId").asString(),w.application())==1;
        results.add(outcome("FILE_SAFETY",clean?"PASS":"NEEDS_REVIEW",clean?"ALL_FILES_CLEAN":"FILES_NOT_READY","MANUAL",null,now,null,null,null));
        results.add(outcome("REPRESENTATIVE_AUTHORITY","NEEDS_REVIEW","ADMIN_DECISION_REQUIRED","MANUAL",null,now,null,null,null));
        queue.finish(w,results,error,source);
    }
    private static Map<String,Object> outcome(String type,String outcome,String reason,String mode,String provider,Instant at,String code,String name,String address) {
        var r=new LinkedHashMap<String,Object>();r.put("checkType",type);r.put("outcome",outcome);r.put("reasonCode",reason);r.put("sourceMode",mode);r.put("provider",clip(provider,64));r.put("checkedAt",at);r.put("sourceReference",null);r.put("summary",reason);r.put("normalizedCode",clip(code,64));r.put("sourceName",clip(name,200));r.put("sourceAddress",clip(address,500));return r;
    }
    private static String clip(String s,int max) {if(s==null||s.isBlank())return null;return s.codePointCount(0,s.length())<=max?s:s.substring(0,s.offsetByCodePoints(0,max));}
}
