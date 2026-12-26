package vn.utbridora.auth.bootstrap;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.time.*;
import java.util.*;
import java.util.function.Supplier;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.files.*;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.onboarding.*;
import vn.utbridora.auth.partner.*;
import vn.utbridora.auth.tokens.ActivationMailCipher;
import static vn.utbridora.auth.partner.PartnerJson.obj;

/** Explicit, private local demonstration. All authority, file, preview and release effects use owner services. */
@Component @Profile("local")
@ConditionalOnProperty(name="app.demo.partner.enabled",havingValue="true")
public class PartnerDemoBootstrap {
    public static final String SCOPE="PARTNER_DEMO_20261130";
    JdbcTemplate jdbc;DataSource dataSource;AuthorizationPolicy core;
    OnboardingIdentity identity;ActivationMailCipher cipher;
    OrganizationApplications applications;OrganizationReview review;
    PartnerProfiles profiles;PartnerConnections connections;
    FileService files;FileScanService scans;FileStorage storage;FileScanner scanner;
    Clock clock;
    @Value("${app.demo.partner.expected-server-uuid:}") String expectedServer;
    @Value("${app.bootstrap.admin.email:}") String adminEmail;
    @Autowired void wire(JdbcTemplate jdbc,DataSource dataSource,AuthorizationPolicy core,
                         OnboardingIdentity identity,ActivationMailCipher cipher,
                         OrganizationApplications applications,OrganizationReview review,
                         PartnerProfiles profiles,PartnerConnections connections,
                         FileService files,FileScanService scans,FileStorage storage,FileScanner scanner,
                         @Qualifier("onboardingClock") Clock clock){
        this.jdbc=jdbc;this.dataSource=dataSource;this.core=core;
        this.identity=identity;this.cipher=cipher;
        this.applications=applications;this.review=review;
        this.profiles=profiles;this.connections=connections;
        this.files=files;this.scans=scans;this.storage=storage;this.scanner=scanner;
        this.clock=clock;
    }
    private record Org(String id,String name,String type,String user){}
    private String key(){return UUID.randomUUID().toString();}
    private JsonNode input(Object value,String schema){return OrganizationJson.input(OrganizationJson.encode(value),schema);}
    private JsonNode partner(Object value,String schema){return PartnerJson.input(PartnerJson.encode(value),schema);}
    private Authentication actor(String user){return core.currentSubject(user).orElseThrow();}
    private <T>T as(Authentication actor,Supplier<T> work){var previous=SecurityContextHolder.getContext();var context=SecurityContextHolder.createEmptyContext();context.setAuthentication(actor);SecurityContextHolder.setContext(context);try{return work.get();}finally{SecurityContextHolder.setContext(previous);}}

    public void requireScope(){
        if(expectedServer.isBlank()||!expectedServer.equals(jdbc.queryForObject("SELECT @@server_uuid",String.class)))throw new IllegalStateException("Partner demo requires the pinned isolated database server");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='partner_demo_scope'",Integer.class)!=1)throw new IllegalStateException("No isolated partner-demo ownership marker");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM partner_demo_scope WHERE id=1 AND scope_id=? AND server_uuid=?",Integer.class,SCOPE,expectedServer)!=1)throw new IllegalStateException("Partner demo ownership mismatch");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM portable_demo_receipts WHERE fixture_id=? AND state='DONE'",Integer.class,SyntheticDatasetImporter.ID)!=1)throw new IllegalStateException("Expected completed import of original 2000-student dataset");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM org_verification_policies WHERE policy_version='ORG-DEMO-1' AND data_mode='DEMO'",Integer.class)!=1)throw new IllegalStateException("Demo policy absent");
    }
    @EventListener(ApplicationReadyEvent.class)
    public void prepare()throws Exception {
        requireScope();
        // A dedicated connection owns the advisory lock while individual service transactions commit.
        try(Connection lock=dataSource.getConnection();var statement=lock.createStatement()){
            try(var result=statement.executeQuery("SELECT GET_LOCK('PARTNER_DEMO_20261130',0)")){result.next();if(result.getInt(1)!=1)throw new IllegalStateException("Another demo initializer owns the lock");}
            try{prepareLocked();}finally{statement.executeQuery("SELECT RELEASE_LOCK('PARTNER_DEMO_20261130')").close();}
        }
        PartnerDemoDockerRuntime.prepared();
    }
    private void prepareLocked()throws Exception {
        boolean stepsExist=jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='partner_demo_steps'",Integer.class)==1;
        if(stepsExist&&done("ALL_DONE")){
            System.out.println("PARTNER_DEMO_ALREADY_PREPARED_NO_CHANGE");
            return;
        }
        if(jdbc.queryForObject("SELECT COUNT(*) FROM student_profiles",Integer.class)!=2000
                ||jdbc.queryForObject("SELECT COUNT(*) FROM organizations",Integer.class)!=35){
            throw new IllegalStateException("Expected original 2000-student dataset");
        }
        jdbc.execute("CREATE TABLE IF NOT EXISTS partner_demo_steps(step_key VARCHAR(100) PRIMARY KEY,payload JSON NOT NULL,completed_at DATETIME(6) NOT NULL)");
        String admin=jdbc.queryForObject("SELECT id FROM users WHERE email=?",String.class,adminEmail);
        var admins=jdbc.queryForList("SELECT user_id FROM memberships WHERE user_id=? AND role='ADMIN' AND organization_id IS NULL AND active=true",String.class,admin);if(admins.size()!=1)throw new IllegalStateException("An independent local bootstrap Admin is required");
        var all=new ArrayList<Org>();
        for(var row:jdbc.queryForList("SELECT id,name,type FROM organizations ORDER BY CASE WHEN type='UNIVERSITY' THEN 0 ELSE 1 END,name,id")){
            String org=row.get("id").toString(),type=row.get("type").toString();
            String owner=jdbc.queryForList("SELECT u.id FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.organization_id=? AND m.role=? AND m.active=true AND u.email LIKE '%@demo.utbridora.test' ORDER BY u.email,u.id",String.class,org,type.equals("UNIVERSITY")?"SCHOOL_STAFF":"ENTERPRISE").stream().findFirst().orElseThrow();
            all.add(new Org(org,row.get("name").toString(),type,owner));
        }
        var selected=new ArrayList<Org>();selected.addAll(all.stream().filter(o->o.type.equals("UNIVERSITY")).limit(4).toList());selected.addAll(all.stream().filter(o->o.type.equals("ENTERPRISE")).limit(21).toList());
        // Provenance only: never updates status/mandate/publication here. The decisions below do that.
        if(!done("PROVENANCE")){
            if(jdbc.queryForObject("SELECT COUNT(*) FROM organizations WHERE status<>'PENDING' OR data_mode<>'LEGACY'",Integer.class)!=0)throw new IllegalStateException("Unreviewed data changes before demo initialization");
            jdbc.update("UPDATE organizations SET data_mode='DEMO' WHERE status='PENDING' AND data_mode='LEGACY'");
            references();mark("PROVENANCE",obj("source","Synthetic dataset plus explicit isolated demo preparation; not legal or historical verification"));
        }
        for(int i=0;i<selected.size();i++){var org=selected.get(i);if(done("ORG:"+org.id))continue;prepareOrganization(org,admin,i);mark("ORG:"+org.id,obj("id",org.id,"mode","DEMO","early",i<18,"accepting",i%5!=4));System.out.println("PARTNER_DEMO_ORG_READY "+(i+1)+"/25");}
        String early=jdbc.queryForObject("SELECT u.id FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.role='STUDENT' ORDER BY u.email LIMIT 1",String.class);proof(early);
        var pending=all.stream().filter(o->selected.stream().noneMatch(s->s.id.equals(o.id))).findFirst().orElseThrow();proof(pending.user);draftApplication(pending);
        if(!done("CONNECTIONS")){prepareConnections(selected);mark("CONNECTIONS",obj("source","Current services, no retrospective business history"));}
        var output=obj("scope",SCOPE,"synthetic",true,"students",2000,"datasetAccounts",2080,"organizations",35,"verifiedDemo",25,"pending",10,"earlyPublications",18,"fullPublications",25,"earlyViewerEmail",email(early),"unverifiedRepresentativeEmail",email(pending.user),"unverifiedOrganizationId",pending.id,"verifiedRepresentativeEmail",email(selected.getFirst().user),"verifiedOrganizationId",selected.getFirst().id,"verifiedEnterpriseEmail",email(selected.get(4).user),"verifiedEnterpriseId",selected.get(4).id,"realMailSent",false,"liveTaxCalls",0,"historyMetricsManufactured",false);
        mark("ALL_DONE",output);System.out.println("PARTNER_DEMO_READY 25_DEMO_VERIFIED_10_PENDING_18_EARLY_25_FULL");
    }
    private String email(String user){return jdbc.queryForObject("SELECT email FROM users WHERE id=?",String.class,user);}
    private boolean done(String step){return jdbc.queryForObject("SELECT COUNT(*) FROM partner_demo_steps WHERE step_key=?",Integer.class,step)==1;}
    private void mark(String step,Object payload){jdbc.update("INSERT INTO partner_demo_steps VALUES(?,?,UTC_TIMESTAMP(6))",step,PartnerJson.encode(payload));}
    private void proof(String user){
        if(identity.hasProof(user))return;var auth=actor(user);as(auth,()->identity.start(auth,key()));
        var row=jdbc.queryForMap("SELECT o.* FROM activation_mail_outbox o JOIN invitation_claims c ON c.id=o.claim_id WHERE c.email_canonical=? AND o.template_code='ORG_EMAIL_VERIFY_V1' AND o.state='QUEUED' ORDER BY o.created_at DESC LIMIT 1",email(user));
        String raw=cipher.decrypt(new ActivationMailCipher.Encrypted((byte[])row.get("encrypted_payload"),row.get("key_id").toString(),(byte[])row.get("nonce"),(byte[])row.get("tag")),row.get("claim_id").toString(),((Number)row.get("generation")).longValue(),row.get("id").toString(),"ORG_EMAIL_VERIFY_V1");
        as(auth,()->identity.accept(input(obj("token",raw,"displayName",null,"newPassword",null),"VerifyEmailInput"),auth));
    }
    private Map<String,Object> draftApplication(Org org){
        var existing=jdbc.queryForList("SELECT id FROM organization_applications WHERE owner_user_id=? AND target_organization_id=? AND policy_version='ORG-DEMO-1'",String.class,org.user,org.id);
        if(!existing.isEmpty())return applications.detail(actor(org.user),existing.getFirst());
        var data=obj("registeredName",org.name,"identityKey",obj("namespace",org.type.equals("UNIVERSITY")?"SCHOOL_AUTHORITY_CODE":"ENTERPRISE_REG_CODE","code","DEMO-"+org.id.toUpperCase(Locale.ROOT)),"address","Địa chỉ mô phỏng trong bộ demo UT.Bridora","website",null,"contactName","Đại diện mô phỏng","contactEmail",email(org.user),"contactPhone","0900000000","representativeBasis","Ủy quyền MÔ PHỎNG, không phải văn bản pháp lý thật","evidence",List.of(),"policyVersion","ORG-DEMO-1","representationConsent",true);
        var auth=actor(org.user);return as(auth,()->applications.create(auth,key(),input(obj("purpose","JOIN_REPRESENTATIVE","organizationType",org.type,"targetOrganizationId",org.id,"previousApplicationId",null,"nomineeEmail",null,"data",data),"CreateApplicationInput")));
    }
    @SuppressWarnings("unchecked") private void prepareOrganization(Org org,String admin,int index)throws Exception {
        proof(org.user);var app=draftApplication(org);String id=app.get("id").toString();
        if(app.get("state").equals("DRAFT")){
            var data=new LinkedHashMap<>((Map<String,Object>)app.get("data"));var evidence=new ArrayList<Map<String,String>>();
            if(data.get("evidence") instanceof List<?> prior&&!prior.isEmpty())for(var item:prior)evidence.add((Map<String,String>)item);
            else for(String category:List.of("REGISTRATION","REPRESENTATIVE_AUTHORITY")){var owner=actor(org.user);var f=as(owner,()->files.upload(owner,key(),new ResourceRef(ResourceType.ORGANIZATION_APPLICATION,id),FilePurpose.VERIFICATION,new PartnerDemoMedia.Upload("DEMO-"+category+".pdf","application/pdf",("%PDF-1.7\nMÔ PHỎNG - NOT LEGAL EVIDENCE - "+org.id+"\n%%EOF").getBytes(StandardCharsets.UTF_8))));evidence.add(Map.of("fileId",f.fileId(),"category",category));}
            for(var item:evidence)scan(item.get("fileId"));data.put("evidence",evidence);
            var owner=actor(org.user);var current=applications.detail(owner,id);var saved=as(owner,()->applications.update(owner,id,key(),input(obj("expectedVersion",current.get("version"),"data",data),"UpdateApplicationInput")));
            app=as(owner,()->applications.transition(owner,id,key(),input(obj("expectedVersion",saved.get("version")),"VersionInput"),true));
        }
        if(!app.get("state").equals("APPROVED")){
            var checklist=List.of("IDENTITY_MATCH","REPRESENTATIVE_AUTHORITY","CONTACT_CONFIRMED","EVIDENCE_CLEAN","DUPLICATE_RESOLVED").stream().map(c->obj("code",c,"result","PASS","sourceReference","DEMO/MOCK ONLY: synthetic local fixture, not operational verification","checkedAt",clock.instant().toString())).toList();
            var adminActor=actor(admin);var current=app;
            var reviewed=as(adminActor,()->review.review(adminActor,id,key(),input(obj("expectedVersion",current.get("version"),"resolvedOrganizationId",org.id,"expectedOrganizationVersion",orgVersion(org.id),"checks",checklist,"internalNote","Explicit local demo simulation; not a genuine legal finding"),"ReviewInput")));
            var after=(Map<String,Object>)reviewed.get("application");
            var mandate=obj("validFrom",clock.instant().minusSeconds(30).toString(),"validUntil",clock.instant().plusSeconds(180L*86400).toString(),"schoolPermissionCeiling",List.of(),"profileFieldCeiling",List.of(),"revokePreviousMembership",false,"partnerPermissionCeiling",List.of("partner:profile:manage","partner:directory:read","partner:connection:manage"));
            as(adminActor,()->review.decide(adminActor,id,key(),input(obj("expectedVersion",after.get("version"),"submissionNo",after.get("submissionNo"),"expectedOrganizationVersion",orgVersion(org.id),"decision","APPROVE","decisionRef","DEMO-20261130-"+org.id,"reasonCode","EVIDENCE_ACCEPTED","missingFields",List.of(),"mandatePlan",mandate),"DecisionInput")));
        }
        var owner=actor(org.user);String profile;
        var roots=jdbc.queryForList("SELECT id FROM partner_profiles WHERE organization_id=?",String.class,org.id);
        if(roots.isEmpty()){var created=as(owner,()->profiles.create(owner,org.id,key()));profile=created.get("profileId").toString();}else profile=roots.getFirst();
        if(jdbc.queryForObject("SELECT COUNT(*) FROM partner_profiles WHERE id=? AND published_version IS NOT NULL",Integer.class,profile)>0)return;
        String logo=uploadMedia(org,profile,index,true),cover=uploadMedia(org,profile,index,false);
        String[] sectors={"SOFTWARE","ENGINEERING","LOGISTICS","BUSINESS","EDUCATION"};String[] work={"Phát triển phần mềm và dữ liệu","Kỹ thuật và tự động hóa","Vận hành và chuỗi cung ứng","Kinh doanh và truyền thông","Đào tạo và nghiên cứu ứng dụng"};
        var data=new LinkedHashMap<>(PartnerProfiles.blankDraft());data.put("summary","MÔ PHỎNG · "+work[index%5]+" — tìm đối tác đồng hành trong đào tạo và thực tập.");data.put("description","Hồ sơ giới thiệu tổng hợp của "+org.name+" trong môi trường demo UT.Bridora. Nội dung giúp trải nghiệm khám phá và kết nối; không phải lời giới thiệu được tổ chức thật xác nhận. Chương trình chú trọng người hướng dẫn, mục tiêu học tập và trao đổi hai chiều.");data.put("conditions","MÔ PHỎNG: thống nhất kế hoạch trước khi triển khai, có người phụ trách, tôn trọng quyền riêng tư và phản hồi định kỳ.");data.put("workItems",List.of(work[index%5],index%2==0?"Thực tập có hướng dẫn":"Chuyên đề và dự án học tập"));data.put("locationCodes",List.of(index%2==0?"DEMO-HCM":"DEMO-HN"));data.put("sectorRefs",List.of(obj("namespace","DEMO-SECTORS-1","code",sectors[index%5])));data.put("periods",List.of(obj("startDate",LocalDate.now(clock).plusDays(14).toString(),"endDate",LocalDate.now(clock).plusMonths(6).toString())));data.put("mentorSupport","Có người hướng dẫn trong tình huống mô phỏng");data.put("website","https://organization-"+(index+1)+".example.test");data.put("expectedPlaces",10+index);data.put("contacts",List.of(obj("label","Liên hệ mô phỏng","kind","EMAIL","value",email(org.user))));data.put("acceptingConnections",index%5!=4);data.put("logoFileId",logo);data.put("coverFileId",cover);
        var own=as(owner,()->profiles.own(owner,org.id,false));as(owner,()->profiles.save(owner,org.id,key(),partner(obj("expectedVersion",own.get("draftVersion"),"data",data),"NetProfileDraftInput")));
        var current=as(owner,()->profiles.own(owner,org.id,false));var selections=new ArrayList<Map<String,Object>>();selections.add(obj("audience",PartnerProfiles.FULL,"groups",List.of("CORE","WEBSITE","EXPECTED_PLACES"),"metricKeys",List.of()));if(index<18)selections.add(obj("audience",PartnerProfiles.EARLY,"groups",index%2==0?List.of("CORE","WEBSITE"):List.of("CORE"),"metricKeys",List.of()));
        var receipt=as(owner,()->profiles.preview(owner,org.id,partner(obj("source","DRAFT","expectedDraftVersion",current.get("draftVersion"),"expectedPublicationVersion",current.get("publishedVersion"),"expectedReleaseVersion",current.get("releaseVersion"),"expectedOrganizationVersion",current.get("organizationVersion"),"selections",selections),"PreviewInput")));
        as(owner,()->profiles.confirm(owner,org.id,key(),partner(obj("expectedVersion",receipt.get("draftVersion"),"expectedPublicationVersion",receipt.get("publicationVersion"),"expectedReleaseVersion",receipt.get("releaseVersion"),"expectedOrganizationVersion",receipt.get("organizationVersion"),"previewId",receipt.get("previewId"),"previewSha256",receipt.get("previewSha256"),"confirmContentRights",true,"confirmAudienceNotice",true),"PublishInput"),true));
    }
    private long orgVersion(String org){return jdbc.queryForObject("SELECT version FROM organizations WHERE id=?",Long.class,org);}
    private String uploadMedia(Org org,String profile,int index,boolean logo)throws Exception {var owner=actor(org.user);var bytes=PartnerDemoMedia.png(index,logo);var f=as(owner,()->files.upload(owner,key(),new ResourceRef(ResourceType.PARTNER_PROFILE,profile),FilePurpose.PARTNER_MEDIA,new PartnerDemoMedia.Upload(logo?"demo-logo.png":"demo-cover.png","image/png",bytes),org.id));scan(f.fileId());return f.fileId();}
    private void scan(String file)throws Exception {try(var worker=new FileScanWorker(scans,storage,scanner)){for(int n=0;n<150;n++){String status=jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,file);if(status.equals("CLEAN"))return;if(status.equals("REJECTED"))throw new IllegalStateException("Demo evidence rejected by scanner");if(!worker.runOne())Thread.sleep(100);}}throw new IllegalStateException("Demo scanner did not finish; CLEAN is never manufactured");}
    private void references(){
        for(var item:List.of(new String[]{"LOCATION","DEMO-LOCATIONS-1","DEMO-HCM","TP. Hồ Chí Minh · mô phỏng"},new String[]{"LOCATION","DEMO-LOCATIONS-1","DEMO-HN","Hà Nội · mô phỏng"},new String[]{"SECTOR","DEMO-SECTORS-1","SOFTWARE","Phần mềm & dữ liệu · mô phỏng"},new String[]{"SECTOR","DEMO-SECTORS-1","ENGINEERING","Kỹ thuật · mô phỏng"},new String[]{"SECTOR","DEMO-SECTORS-1","LOGISTICS","Logistics · mô phỏng"},new String[]{"SECTOR","DEMO-SECTORS-1","BUSINESS","Kinh doanh · mô phỏng"},new String[]{"SECTOR","DEMO-SECTORS-1","EDUCATION","Đào tạo · mô phỏng"}))jdbc.update("INSERT INTO partner_reference_catalog(id,kind,namespace,code,label,source_label,source_version,organization_id,early_allowed,active) VALUES(?,?,?,?,?,'Danh mục minh họa DEMO, không phải mapping ngành chính thức','DEMO-1',NULL,true,true)",key(),item[0],item[1],item[2],item[3]);
    }
    private void prepareConnections(List<Org> selected){
        var schools=selected.stream().filter(o->o.type.equals("UNIVERSITY")).toList();var enterprises=selected.stream().filter(o->o.type.equals("ENTERPRISE")&&selected.indexOf(o)%5!=4).toList();
        for(int i=0;i<4;i++){Org school=schools.get(i),enterprise=enterprises.get(i);if(jdbc.queryForObject("SELECT COUNT(*) FROM network_connections WHERE school_id=? AND enterprise_id=?",Integer.class,school.id,enterprise.id)>0)continue;var sender=actor(school.user);var body=obj("purpose","Trao đổi kế hoạch thực tập MÔ PHỎNG","message","Đây là đề nghị demo do bộ chuẩn bị dữ liệu tạo qua service; không gửi tới tổ chức thật.","workItems",List.of("Thực tập có hướng dẫn"),"sectorRefs",List.of(),"period",obj("startDate",LocalDate.now(clock).plusDays(14).toString(),"endDate",LocalDate.now(clock).plusMonths(6).toString()),"expectedPlaces",12,"location","Địa điểm mô phỏng");var sent=as(sender,()->connections.send(sender,school.id,key(),partner(obj("receiverOrganizationId",enterprise.id,"expectedSenderPublicationVersion",1,"expectedReceiverPublicationVersion",1,"data",body),"NetConnectionSend")));if(i==0)continue;String decision=i==1?"REQUEST_INFO":i==2?"ACCEPT":"DECLINE";var receiver=actor(enterprise.user);as(receiver,()->connections.command(receiver,enterprise.id,sent.get("id").toString(),key(),"RESPONSE",partner(obj("expectedVersion",sent.get("version"),"decision",decision,"reason","Phản hồi MÔ PHỎNG theo kịch bản demo"),"NetConnectionReply")));}
    }
}
