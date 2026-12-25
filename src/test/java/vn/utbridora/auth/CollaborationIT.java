package vn.utbridora.auth;

import java.util.*;
import java.util.concurrent.*;
import java.io.*;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.beans.factory.annotation.Autowired;
import vn.utbridora.auth.user.*;
import vn.utbridora.auth.collaboration.CollaborationService;

/** Reuses reviewed synthetic T3 owner prerequisites and its regression tests.
 * Testcontainers DB only, never application demo data. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "app.bootstrap.admin.email=","app.bootstrap.admin.password=","app.t5.placement-delivery.enabled=false",
    "app.t3.week3.http.enabled=true","app.t3.case-closure-delivery.enabled=false","app.collaboration.enabled=true"})
class CollaborationIT extends T3OperationsIT {
    @Autowired CollaborationService collaboration;
    @Autowired vn.utbridora.auth.collaboration.CollaborationEvents events;
    @Autowired vn.utbridora.auth.authorization.AuthorizationPolicy ownerPolicy;
    @Autowired vn.utbridora.auth.files.FileScanService scans;
    @Autowired vn.utbridora.auth.files.FileScanner scanner;
    @Autowired vn.utbridora.auth.files.FileStorage storage;
    @Autowired vn.utbridora.auth.collaboration.CollaborationPageCursors pages;
    @Autowired org.springframework.transaction.PlatformTransactionManager chatTransactions;
    @Autowired vn.utbridora.auth.modules.internship.infrastructure.JdbcWorkspaceSession workspaceSession;
    String room,group,caseValue;Browser h,st,m;String mentorAssignment;
    @BeforeEach void chatFixture(TestInfo info)throws Exception{
        if(info.getTestMethod().orElseThrow().getDeclaringClass()!=CollaborationIT.class)return;
        caseValue=readyCase();h=login(hr,hrGrant);group=group(h,cohort(h),List.of(placement));
        mentorAssignment=grant("MENTOR",mentor.id,hr.id,hrGrant,null,group);st=login(student,null);m=login(mentor,mentorAssignment);
        room=field(ok(h.call("GET","/collaboration/conversations?ownerType=GROUP&ownerId="+group,null,null,false),200),"id");
    }
    String path(){return "/collaboration/conversations/"+room;}
    Map<String,Object> message(String text,String client,String reply,List<String> mentions){var input=new LinkedHashMap<String,Object>();input.put("clientMessageId",client);input.put("text",text);input.put("fileIds",List.of());input.put("resourceRef",null);input.put("replyToMessageId",reply);input.put("mentionUserIds",mentions);return input;}
    String postMessage(Browser b,String text)throws Exception{return ok(b.call("POST",path()+"/messages",message(text,id(),null,List.of()),id(),true),201);}
    tools.jackson.databind.JsonNode conversation(Browser b)throws Exception{return json.readTree(ok(b.call("GET","/collaboration/conversations?ownerType=GROUP&ownerId="+group,null,null,false),200));}

    @Test void membershipWriterWaitsAtCohortBeforeLockingAnyChildGroup()throws Exception{
        String parent=jdbc.queryForObject("SELECT cohort_id FROM internship_groups WHERE id=?",String.class,group);
        var tx=new org.springframework.transaction.support.TransactionTemplate(chatTransactions);
        try(var pool=Executors.newSingleThreadExecutor()){
            Future<?>[] writer=new Future<?>[1];
            tx.executeWithoutResult(status->{
                jdbc.queryForObject("SELECT id FROM internship_cohorts WHERE id=? FOR SHARE",String.class,parent);
                writer[0]=pool.submit(()->tx.executeWithoutResult(w->{var g=workspaceSession.group(UUID.fromString(group));assertNotNull(g);assertNotNull(workspaceSession.cohort(g.cohortId()));}));
                long deadline=System.nanoTime()+Duration.ofSeconds(10).toNanos();boolean waiting=false;
                while(System.nanoTime()<deadline){
                    waiting=jdbc.queryForList("SHOW PROCESSLIST").stream().anyMatch(p->Objects.toString(p.get("Info"),"").contains("FROM internship_cohorts WHERE id=")&&Objects.toString(p.get("Info"),"").contains("FOR UPDATE"));
                    if(waiting)break;
                    try{Thread.sleep(10);}catch(InterruptedException e){Thread.currentThread().interrupt();throw new AssertionError(e);}
                }
                assertTrue(waiting,"Writer must be waiting at the cohort boundary");
                // A writer using the old group -> cohort order already owns this
                // child exclusively and fails NOWAIT while an SSE reader holds root S.
                assertEquals(group,jdbc.queryForObject("SELECT id FROM internship_groups WHERE id=? FOR SHARE NOWAIT",String.class,group));
            });
            writer[0].get(15,TimeUnit.SECONDS);
        }
    }

    static final byte[] PDF="%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n".getBytes(java.nio.charset.StandardCharsets.UTF_8);
    String attachment(Browser b,String conversation)throws Exception{
        return attachment(b,conversation,PDF);
    }
    String attachment(Browser b,String conversation,byte[] bytes)throws Exception{
        String boundary="chat-"+id();var body=new ByteArrayOutputStream();
        for(var entry:Map.of("resourceType","CONVERSATION","resourceId",conversation,"purpose","CHAT_ATTACHMENT").entrySet())body.write(("--"+boundary+"\r\nContent-Disposition: form-data; name=\""+entry.getKey()+"\"\r\n\r\n"+entry.getValue()+"\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));
        body.write(("--"+boundary+"\r\nContent-Disposition: form-data; name=\"file\"; filename=\"private-student-name.pdf\"\r\nContent-Type: application/pdf\r\n\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));body.write(bytes);body.write(("\r\n--"+boundary+"--\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));
        var request=HttpRequest.newBuilder(URI.create("http://localhost:"+port+"/api/v1/files")).header("Content-Type","multipart/form-data; boundary="+boundary).header("X-CSRF-TOKEN",b.csrf).header("Idempotency-Key",id()).POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()));
        return field(ok(b.client.send(request.build(),HttpResponse.BodyHandlers.ofString()),202),"fileId");
    }
    void scanToClean(String file){try(var worker=new vn.utbridora.auth.files.FileScanWorker(scans,storage,scanner)){for(int i=0;i<20&& !"CLEAN".equals(jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,file));i++)assertTrue(worker.runOne());}assertEquals("CLEAN",jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,file));}
    HttpResponse<byte[]> download(Browser b,String file)throws Exception{return b.client.send(HttpRequest.newBuilder(URI.create("http://localhost:"+port+"/api/v1/files/"+file+"/content")).GET().build(),HttpResponse.BodyHandlers.ofByteArray());}
    Map<String,Long> publicationState(){
        var state=new LinkedHashMap<String,Long>();
        for(String table:List.of("collaboration_messages","collaboration_message_commands","collaboration_notifications","collaboration_recipient_events","collaboration_read_cursors"))state.put(table,count(table,"conversation_id",room));
        state.put("attachments",jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_message_files f JOIN collaboration_messages m ON m.id=f.message_id WHERE m.conversation_id=?",Long.class,room));
        state.put("mentions",jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_message_mentions f JOIN collaboration_messages m ON m.id=f.message_id WHERE m.conversation_id=?",Long.class,room));
        state.put("audit",jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs a JOIN collaboration_messages m ON m.id=a.resource_id WHERE a.action='COLLABORATION_MESSAGE_CREATED' AND m.conversation_id=?",Long.class,room));
        for(String column:List.of("latest_sequence","version"))state.put(column,jdbc.queryForObject("SELECT "+column+" FROM collaboration_conversations WHERE id=?",Long.class,room));
        return state;
    }

    @Test void rejectedChatAttachmentNeverPublishesPartialMessageOrBytes()throws Exception{
        String clean=attachment(st,room);scanToClean(clean);
        var sample=new ByteArrayOutputStream();sample.write(PDF);sample.write(vn.utbridora.auth.support.ClamdFixture.eicar());
        String rejected=attachment(st,room,sample.toByteArray());
        try(var worker=new vn.utbridora.auth.files.FileScanWorker(scans,storage,scanner)){assertTrue(worker.runOne());}
        assertEquals("REJECTED",jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,rejected));
        assertEquals("MALWARE_DETECTED",jdbc.queryForObject("SELECT scanner_reason_code FROM files WHERE id=?",String.class,rejected));
        assertEquals("REJECTED",field(ok(st.call("GET","/files/"+rejected+"/metadata",null,null,false),200),"scanStatus"));
        assertEquals(409,download(st,rejected).statusCode());assertEquals(404,download(h,rejected).statusCode());
        var input=message("Must not partially publish",id(),null,List.of(mentor.id));input.put("fileIds",List.of(clean,rejected));
        var before=publicationState();String key=id();
        for(int i=0;i<2;i++){
            var response=st.call("POST",path()+"/messages",input,key,true);assertEquals(409,response.statusCode(),response.body());assertEquals("FILE_NOT_CLEAN",field(response.body(),"errorCode"));
            assertEquals(before,publicationState());assertEquals(0,count("collaboration_message_files","file_id",clean));assertEquals(0,count("collaboration_message_files","file_id",rejected));
        }
        assertEquals(0,conversation(h).get("unreadCount").asLong());
        assertEquals(404,h.call("GET","/files/"+clean+"/metadata",null,null,false).statusCode());
        var valid=message(null,id(),null,List.of());valid.put("fileIds",List.of(clean));ok(st.call("POST",path()+"/messages",valid,id(),true),201);
        assertArrayEquals(PDF,download(h,clean).body());assertEquals(404,download(h,rejected).statusCode());
    }

    @Test void unavailableChatScannerKeepsDurablePendingAndRetryPublishesOnceAfterRecovery()throws Exception{
        String clean=attachment(st,room);scanToClean(clean);String deferred=attachment(st,room);
        // A separate worker exercises the real missing-provider adapter without stopping/configuring any running scanner.
        try(var unavailable=new vn.utbridora.auth.files.ClamdFileScanner("",3310);var worker=new vn.utbridora.auth.files.FileScanWorker(scans,storage,unavailable)){
            assertTrue(worker.runOne());assertFalse(worker.runOne(),"Durable retry must not ignore backoff");
        }
        assertEquals("PENDING",jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,deferred));
        assertEquals("SCANNER_UNAVAILABLE",jdbc.queryForObject("SELECT scanner_reason_code FROM files WHERE id=?",String.class,deferred));
        assertEquals(1,jdbc.queryForObject("SELECT scan_attempt FROM files WHERE id=?",Integer.class,deferred));
        assertNotNull(jdbc.queryForObject("SELECT scan_next_attempt_at FROM files WHERE id=?",Object.class,deferred));
        assertNull(jdbc.queryForObject("SELECT scan_lease_id FROM files WHERE id=?",Object.class,deferred));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='FILE_SCAN_COMPLETED' AND resource_id=?",Integer.class,deferred));
        assertEquals(409,download(st,deferred).statusCode());
        var input=message(null,id(),null,List.of());input.put("fileIds",List.of(clean,deferred));String key=id();var before=publicationState();
        assertEquals(409,st.call("POST",path()+"/messages",input,key,true).statusCode());assertEquals(before,publicationState());
        assertEquals(404,download(h,clean).statusCode());assertEquals(404,download(h,deferred).statusCode());
        var due=jdbc.queryForObject("SELECT scan_next_attempt_at FROM files WHERE id=?",java.time.LocalDateTime.class,deferred).toInstant(java.time.ZoneOffset.UTC);
        // Advance the trusted worker clock in this fixture; never write CLEAN/REJECTED directly in SQL.
        org.springframework.test.util.ReflectionTestUtils.setField(scans,"clock",java.time.Clock.fixed(due.plusSeconds(1),java.time.ZoneOffset.UTC));
        try(var worker=new vn.utbridora.auth.files.FileScanWorker(scans,storage,scanner)){assertTrue(worker.runOne());}
        finally{org.springframework.test.util.ReflectionTestUtils.setField(scans,"clock",java.time.Clock.systemUTC());}
        assertEquals("CLEAN",jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,deferred));
        assertEquals(2,jdbc.queryForObject("SELECT scan_attempt FROM files WHERE id=?",Integer.class,deferred));
        assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='FILE_SCAN_COMPLETED' AND resource_id=?",Integer.class,deferred));
        String sent=ok(st.call("POST",path()+"/messages",input,key,true),201);var published=publicationState();
        assertEquals(sent,ok(st.call("POST",path()+"/messages",input,key,true),201));assertEquals(published,publicationState());
        assertEquals(1,count("collaboration_messages","conversation_id",room));assertEquals(2,json.readTree(sent).get("fileIds").size());
        assertArrayEquals(PDF,download(h,clean).body());assertArrayEquals(PDF,download(h,deferred).body());
    }

    @Test void attachmentScanBindingAtomicPublishDownloadAndRevocation()throws Exception{
        String file=attachment(st,room);var input=message(null,id(),null,List.of());input.put("fileIds",List.of(file));
        assertEquals(404,h.call("GET","/files/"+file+"/metadata",null,null,false).statusCode());
        assertEquals(409,st.call("POST",path()+"/messages",input,id(),true).statusCode());assertEquals(0,count("collaboration_messages","conversation_id",room));
        scanToClean(file);
        var mixed=message(null,id(),null,List.of());mixed.put("fileIds",List.of(file,id()));
        assertEquals(422,st.call("POST",path()+"/messages",mixed,id(),true).statusCode());assertEquals(0,count("collaboration_message_files","file_id",file));assertEquals(0,conversation(st).get("latestSequence").asLong());
        String key=id(),sent=ok(st.call("POST",path()+"/messages",input,key,true),201);assertEquals(sent,ok(st.call("POST",path()+"/messages",input,key,true),201));
        assertEquals(file,json.readTree(sent).get("fileIds").get(0).asString());assertTrue(json.readTree(sent).get("text").isNull());
        assertArrayEquals(PDF,download(h,file).body());assertEquals(200,download(m,file).statusCode());assertEquals(404,download(login(otherStudent,null),file).statusCode());
        var metadata=ok(h.call("GET","/files/"+file+"/metadata",null,null,false),200);assertFalse(metadata.contains("private-student-name"));
        var stolen=message("cannot republish another uploader",id(),null,List.of());stolen.put("fileIds",List.of(file));assertEquals(422,h.call("POST",path()+"/messages",stolen,id(),true).statusCode());
        String foreign=id();jdbc.update("INSERT INTO internship_groups(id,cohort_id,code,version) SELECT ?,cohort_id,?,1 FROM internship_groups WHERE id=?",foreign,"FILE-"+foreign,group);tx.executeWithoutResult(status->collaboration.groupCreated(foreign));
        String foreignRoom=field(ok(h.call("GET","/collaboration/conversations?ownerType=GROUP&ownerId="+foreign,null,null,false),200),"id");
        jdbc.update("UPDATE internship_cohort_cases SET group_id=? WHERE case_id=?",foreign,caseValue);String wrong=attachment(h,foreignRoom);scanToClean(wrong);jdbc.update("UPDATE internship_cohort_cases SET group_id=? WHERE case_id=?",group,caseValue);
        var wrongInput=message("wrong binding",id(),null,List.of());wrongInput.put("fileIds",List.of(wrong));assertEquals(422,h.call("POST",path()+"/messages",wrongInput,id(),true).statusCode());
        jdbc.update("DELETE FROM internship_cohort_cases WHERE group_id=? AND case_id=?",group,caseValue);assertEquals(404,download(st,file).statusCode());
        jdbc.update("UPDATE internship_context_assignments SET active=false WHERE id=?",coordinatorGrant);assertEquals(404,download(h,file).statusCode());assertEquals(404,download(m,file).statusCode());
        assertEquals(1,count("collaboration_messages","conversation_id",room));
    }
    @Test void restCursorsBindSubjectGenerationOwnerKindFilterAndExpiry()throws Exception{
        postMessage(h,"one");postMessage(h,"two");String cursor=field(ok(st.call("GET",path()+"/messages?limit=1",null,null,false),200),"nextCursor");
        assertEquals(400,h.call("GET",path()+"/messages?cursor="+cursor,null,null,false).statusCode());assertEquals(400,st.call("GET",path()+"/members?cursor="+cursor,null,null,false).statusCode());
        String inbox=field(ok(st.call("GET","/notifications?limit=1",null,null,false),200),"nextCursor");assertEquals(400,st.call("GET","/notifications?unreadOnly=true&cursor="+inbox,null,null,false).statusCode());
        var auth=ownerPolicy.currentSubject(student.id).orElseThrow();jdbc.update("UPDATE users SET security_version=security_version+1 WHERE id=?",student.id);
        var changed=ownerPolicy.currentSubject(student.id).orElseThrow();assertEquals(400,assertThrows(vn.utbridora.auth.operations.OperationFailure.class,()->tx.execute(s->pages.anchor(changed,"MESSAGES",room,"",cursor))).status);
        jdbc.update("UPDATE collaboration_page_cursors SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 DAY) WHERE id=?",cursor);
        assertEquals(410,assertThrows(vn.utbridora.auth.operations.OperationFailure.class,()->tx.execute(s->pages.anchor(auth,"MESSAGES",room,"",cursor))).status);
    }
    @Test void groupsBeyondFirstHundredAndMembersArePagedWithinTheCurrentRoom()throws Exception{
        for(int i=0;i<104;i++){String id=id();jdbc.update("INSERT INTO internship_groups(id,cohort_id,code,version) SELECT ?,cohort_id,?,1 FROM internship_groups WHERE id=?",id,"PAGE-"+id,group);}
        Set<String> found=new HashSet<>();String cursor=null;int pageCount=0;do{var page=json.readTree(ok(h.call("GET","/collaboration/groups?limit=19"+(cursor==null?"":"&cursor="+cursor),null,null,false),200));for(var item:page.get("content"))assertTrue(found.add(item.get("id").asString()));cursor=page.get("nextCursor").isNull()?null:page.get("nextCursor").asString();assertTrue(++pageCount<10);}while(cursor!=null);assertEquals(105,found.size());
        var page=json.readTree(ok(h.call("GET",path()+"/members?limit=1",null,null,false),200));assertEquals(1,page.get("content").size());
        var firstMember=page.get("content").get(0);assertEquals(firstMember.get("staffRoles").size()==0,firstMember.get("displayLabel").isNull());
        String members=page.get("nextCursor").asString();assertEquals(400,st.call("GET",path()+"/members?cursor="+members,null,null,false).statusCode());assertEquals(2,json.readTree(ok(h.call("GET",path()+"/members?cursor="+members,null,null,false),200)).get("content").size());
    }
    @Test void chatMembershipAloneNeverReleasesNamesOutsideExistingProfilePolicy()throws Exception{
        var names = Map.of(student.id, "Nguyễn Minh Anh", hr.id, "Lê Ngọc Mai", mentor.id, "Trần Thanh Hiền");
        names.forEach((id, name) -> jdbc.update("UPDATE users SET display_name=? WHERE id=?", name, id));
        for (var viewer : List.of(h, st, m)) {
            var roster = json.readTree(ok(viewer.call("GET",path()+"/members",null,null,false),200)).get("content");
            assertEquals(names.size(), roster.size());
            for (var member : roster) {
                if(member.get("userId").asString().equals(student.id))assertTrue(member.get("displayLabel").isNull());
                else assertEquals(names.get(member.get("userId").asString()),member.get("displayLabel").asString());
                assertEquals(Set.of("userId", "displayLabel", "canMention", "staffRoles"),
                    new HashSet<>(member.propertyNames()));
            }
        }
        var outsider = login(otherStudent, null);
        assertEquals(404, outsider.call("GET",path()+"/members",null,null,false).statusCode());
        assertEquals(404, outsider.call("GET",path()+"/messages",null,null,false).statusCode());
        postMessage(st, "Cập nhật tiến độ");
        var messages = json.readTree(ok(h.call("GET",path()+"/messages",null,null,false),200)).get("content");
        assertTrue(messages.get(0).get("senderLabel").isNull());

        jdbc.update("DELETE FROM internship_cohort_cases WHERE group_id=? AND case_id=?",group,caseValue);
        assertEquals(404, st.call("GET",path()+"/members",null,null,false).statusCode());
        messages = json.readTree(ok(h.call("GET",path()+"/messages",null,null,false),200)).get("content");
        assertTrue(messages.get(0).get("senderLabel").isNull());
    }
    @Test void newGroupRosterKeepsNamePolicyCaseScopeAndCurrentStaffChain()throws Exception{
        String cohort=jdbc.queryForObject("SELECT cohort_id FROM internship_groups WHERE id=?",String.class,group);
        String secondPlacement=placement(otherStudent.id);activate(secondPlacement);consume(publish(secondPlacement));String secondCase=caseId(secondPlacement);
        long cohortVersion=jdbc.queryForObject("SELECT version FROM internship_cohorts WHERE id=?",Long.class,cohort);
        h.post("/t3/cohorts/"+cohort+"/members:batch",new vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime.BatchCases(cohortVersion,List.of(UUID.fromString(secondPlacement)),null,null));
        long groupVersion=jdbc.queryForObject("SELECT version FROM internship_groups WHERE id=?",Long.class,group);
        ok(h.call("POST","/t3/groups/"+group+"/members",Map.of("caseId",secondCase,"expectedCaseVersion",caseVersion(secondCase),"expectedGroupVersion",groupVersion),id(),true),201);
        String endpoint="/t3/groups/"+group+"/members";
        var roster=json.readTree(ok(h.call("GET",endpoint,null,null,false),200));
        assertEquals(2,roster.get("members").size());for(var member:roster.get("members"))assertTrue(member.get("studentName").isNull());
        assertNull(roster.get("userNames").get(student.id));assertNull(roster.get("userNames").get(otherStudent.id));
        jdbc.update("UPDATE internship_context_assignments SET case_id=? WHERE id=?",caseValue,mentorAssignment);
        var scoped=json.readTree(ok(m.call("GET",endpoint,null,null,false),200));assertEquals(1,scoped.get("members").size());
        assertEquals(caseValue,scoped.get("members").get(0).get("caseId").asString());assertEquals(0,scoped.get("unassigned").size());
        assertEquals(403,st.call("GET",endpoint,null,null,false).statusCode());
        jdbc.update("UPDATE internship_context_assignments SET active=false WHERE id=?",mentorAssignment);
        roster=json.readTree(ok(h.call("GET",endpoint,null,null,false),200));assertNull(roster.get("userNames").get(mentor.id));
    }
    @Test void studentSharesOnlyRosterNameUntilRevokedWithExistingCase() throws Exception {
        String academicName="Sinh viên kiểm thử chia sẻ tên";
        String termCode=jdbc.queryForObject("SELECT term_code FROM terms WHERE id=?",String.class,term);
        String rosterId=id();
        jdbc.update("""
            INSERT INTO student_rosters(id,school_org_id,student_code,user_id,full_name,email,major_code,term_code,created_at)
            VALUES(?,?,'TEST-NAME-SHARE',?,?,?,'TEST',?,UTC_TIMESTAMP(6))
            """,rosterId,school,student.id,academicName,student.email,termCode);
        jdbc.update("""
            INSERT INTO student_term_eligibilities(id,student_roster_id,term_code,user_id,school_org_id,term_id,created_at)
            VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6))
            """,id(),rosterId,termCode,student.id,school,term);
        String share="/t3/me/placements/"+placement+"/name-sharing";
        String roster="/t3/groups/"+group+"/members";
        String labels="/t3/case-labels?caseIds="+caseValue;
        var permission=Map.of("enabled",true,"expectedVersion",0);
        assertEquals(422,st.call("POST",share,permission,id(),true).statusCode());
        jdbc.update("INSERT INTO school_sharing_policies VALUES(?,?,1,JSON_ARRAY('displayName'),UTC_TIMESTAMP(6),?)",school,term,staff.id);
        assertFalse(json.readTree(ok(st.call("GET",share,null,null,false),200)).get("enabled").asBoolean());
        assertEquals(404,login(otherStudent,null).call("POST",share,permission,id(),true).statusCode());
        assertEquals(403,st.call("POST",share,permission,id(),false).statusCode());
        String key=id();
        var saved=json.readTree(ok(st.call("POST",share,permission,key,true),200));
        assertTrue(saved.get("enabled").asBoolean());
        assertEquals(saved,json.readTree(ok(st.call("POST",share,permission,key,true),200)));
        var member=json.readTree(ok(h.call("GET",roster,null,null,false),200)).get("members").get(0);
        assertEquals(academicName,member.get("studentName").asString());
        assertTrue(member.get("studentCode").isNull());
        assertEquals(academicName,json.readTree(ok(m.call("GET",labels,null,null,false),200)).get(0).get("displayName").asString());
        assertTrue(json.readTree(ok(st.call("GET",labels,null,null,false),200)).get(0).get("displayName").isNull());
        jdbc.update("UPDATE school_sharing_policies SET allowed_fields=JSON_ARRAY('skills') WHERE school_org_id=? AND term_id=?",school,term);
        assertFalse(ok(h.call("GET",roster,null,null,false),200).contains(academicName));
        assertEquals(409,st.call("POST",share,Map.of("enabled",false,"expectedVersion",0),id(),true).statusCode());
        assertFalse(json.readTree(ok(st.call("POST",share,Map.of("enabled",false,"expectedVersion",1),id(),true),200)).get("enabled").asBoolean());
        jdbc.update("UPDATE school_sharing_policies SET allowed_fields=JSON_ARRAY('displayName') WHERE school_org_id=? AND term_id=?",school,term);
        assertFalse(ok(h.call("GET",roster,null,null,false),200).contains(academicName));
    }
    @Test void onlyTheSenderCanSeeConfirmedReadersInTheCurrentGroup() throws Exception {
        var sent = json.readTree(postMessage(h, "Cập nhật tiến độ"));
        String readers = path() + "/messages/" + sent.get("id").asString() + "/readers";
        assertEquals(0, json.readTree(ok(h.call("GET", readers, null, null, false), 200)).size());
        ok(st.call("PUT", path()+"/read-cursor", Map.of("expectedVersion", 0, "throughSequence", sent.get("sequence").asLong()), null, true), 200);
        var seen = json.readTree(ok(h.call("GET", readers, null, null, false), 200));
        assertEquals(1, seen.size());
        assertEquals(student.id, seen.get(0).get("userId").asString());
        assertEquals(404, st.call("GET", readers, null, null, false).statusCode());
        jdbc.update("DELETE FROM internship_cohort_cases WHERE group_id=? AND case_id=?",group,caseValue);
        assertEquals(0, json.readTree(ok(h.call("GET", readers, null, null, false), 200)).size());
    }
    @Test void onlyAssignedStaffCanPinAndOnlyTheSenderCanRecall() throws Exception {
        var first = json.readTree(postMessage(h, "Nội dung cần ghim"));
        var second = json.readTree(postMessage(st, "Thông báo mới"));
        String firstId = first.get("id").asString(), secondId = second.get("id").asString();
        String firstPath = path() + "/messages/" + firstId, secondPath = path() + "/messages/" + secondId;
        assertEquals("HR", first.get("senderStaffRoles").get(0).asString());
        assertTrue(second.get("senderStaffRoles").isEmpty());
        var members = json.readTree(ok(st.call("GET",path()+"/members",null,null,false),200)).get("content");
        assertTrue(members.toString().contains("\"staffRoles\":[\"MENTOR\"]"));
        assertFalse(conversation(st).get("capabilities").toString().contains("PIN_MESSAGE"));
        assertEquals(403, st.call("PUT", firstPath+"/pin", null, null, true).statusCode());
        ok(h.call("PUT", firstPath+"/pin", null, null, true),204);
        assertEquals(403, st.call("DELETE", firstPath+"/pin", null, null, true).statusCode());
        ok(m.call("DELETE", firstPath+"/pin", null, null, true),204);
        assertTrue(conversation(st).get("pinnedMessage").isNull());
        ok(h.call("PUT", firstPath+"/pin", null, null, true),204);
        assertEquals(firstId, conversation(m).get("pinnedMessage").get("id").asString());
        assertEquals(409, m.call("PUT", secondPath+"/pin", null, null, true).statusCode());
        assertEquals(204, m.call("PUT", secondPath+"/pin?expectedPin="+firstId, null, null, true).statusCode());
        assertEquals(204, h.call("DELETE", firstPath+"/pin", null, null, true).statusCode());
        assertEquals(secondId, conversation(st).get("pinnedMessage").get("id").asString());
        var history = json.readTree(ok(st.call("GET",path()+"/messages?limit=1",null,null,false),200)).get("pinEvents");
        assertEquals(4, history.size());
        assertEquals(firstId, history.get(0).get("messageId").asString());
        assertTrue(history.get(0).get("pinned").asBoolean());
        assertFalse(history.get(1).get("pinned").asBoolean());
        assertEquals(secondId, history.get(3).get("messageId").asString());
        assertEquals(404, h.call("PUT", secondPath+"/recall", null, null, true).statusCode());
        long before = conversation(h).get("version").asLong();
        assertEquals(204, st.call("PUT", secondPath+"/recall", null, null, true).statusCode());
        assertEquals(204, st.call("PUT", secondPath+"/recall", null, null, true).statusCode());
        var current = conversation(st);
        assertTrue(current.get("pinnedMessage").isNull());
        assertEquals(before+1, current.get("version").asLong());
        var updates = json.readTree(ok(st.call("GET",path()+"/recalls?after="+before+"&through="+(before+1),null,null,false),200));
        assertEquals(secondId, updates.get(0).get("messageId").asString());
        var page = json.readTree(ok(st.call("GET",path()+"/messages?limit=1",null,null,false),200));
        assertEquals(3, page.get("pinEvents").size());
        var row = page.get("content").get(0);
        assertTrue(row.get("recalled").asBoolean());
        assertTrue(row.get("text").isNull());
        assertEquals(409, m.call("PUT", secondPath+"/pin", null, null, true).statusCode());
        assertEquals(404, login(otherStudent,null).call("PUT",firstPath+"/pin",null,null,true).statusCode());
    }
    @Test void resourceLinkStaysInCurrentGroupAndDoesNotCopyTargetContent()throws Exception{
        String task=m.post("/t3/tasks",task(group,List.of(caseValue)));String assignment=jdbc.queryForObject("SELECT id FROM internship_task_assignments WHERE task_id=?",String.class,field(task,"taskId"));
        var input=message("See task",id(),null,List.of());input.put("resourceRef",Map.of("resourceType","TASK_ASSIGNMENT","resourceId",assignment));var result=json.readTree(ok(h.call("POST",path()+"/messages",input,id(),true),201));assertEquals(assignment,result.get("resourceRef").get("resourceId").asString());assertEquals(2,result.get("resourceRef").size());
        input=message("Unknown target",id(),null,List.of());input.put("resourceRef",Map.of("resourceType","TASK_ASSIGNMENT","resourceId",id()));assertEquals(404,h.call("POST",path()+"/messages",input,id(),true).statusCode());assertEquals(1,count("collaboration_messages","conversation_id",room));
        jdbc.update("DELETE FROM internship_cohort_cases WHERE group_id=? AND case_id=?",group,caseValue);assertTrue(json.readTree(ok(h.call("GET",path()+"/messages",null,null,false),200)).get("content").get(0).get("resourceRef").isNull());
    }
    @Test void weeklyReportLinkIsRedactedAfterCaseMoves()throws Exception{
        var monday=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
        String report=field(ok(st.call("POST","/t3/reports",Map.of("caseId",caseValue,"weekStart",monday.toString(),"completedWork","Synthetic report source","difficulties","None","nextPlan","Continue","evidenceFileIds",List.of()),id(),true),201),"reportId");
        var input=message("Report link",id(),null,List.of());input.put("resourceRef",Map.of("resourceType","WEEKLY_REPORT","resourceId",report));assertEquals(report,json.readTree(ok(st.call("POST",path()+"/messages",input,id(),true),201)).get("resourceRef").get("resourceId").asString());
        jdbc.update("DELETE FROM internship_cohort_cases WHERE group_id=? AND case_id=?",group,caseValue);assertTrue(json.readTree(ok(h.call("GET",path()+"/messages",null,null,false),200)).get("content").get(0).get("resourceRef").isNull());
    }

    @Test void currentOwnerChainOnlyAndNoRoleOrHeaderBypass()throws Exception{
        for(UserAccount outsider:List.of(admin,staff,coordinator,otherStudent)){
            var b=login(outsider,hrGrant);assertEquals(404,b.call("GET",path()+"/messages",null,null,false).statusCode());
            assertEquals(404,b.call("POST",path()+"/messages",message("denied",id(),null,List.of()),id(),true).statusCode());
        }
        var scoped=user(Role.ENTERPRISE,enterprise);String limited=grant("HR",scoped.id,coordinator.id,coordinatorGrant,null,group);
        assertEquals(404,login(scoped,limited).call("GET",path()+"/messages",null,null,false).statusCode());
        jdbc.update("UPDATE internship_context_assignments SET case_id=? WHERE id=?",caseValue,mentorAssignment);
        assertEquals(404,m.call("GET",path()+"/messages",null,null,false).statusCode());
        assertEquals(403,st.call("POST",path()+"/messages",message("csrf",id(),null,List.of()),id(),false).statusCode());
        assertTrue(json.readTree(ok(st.call("GET","/collaboration/groups",null,null,false),200)).get("content").size()==1);
    }
    @Test void idempotencyCursorAndInboxAreDurableAndIndependent()throws Exception{
        String key=id(),client=id();var input=message("  durable text  ",client,null,List.of());
        String first=ok(h.call("POST",path()+"/messages",input,key,true),201);
        assertEquals(first,ok(h.call("POST",path()+"/messages",input,key,true),201));
        assertEquals(field(first,"id"),field(ok(h.call("POST",path()+"/messages",input,id(),true),201),"id"));
        assertEquals(409,h.call("POST",path()+"/messages",message("changed",client,null,List.of()),key,true).statusCode());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_messages WHERE conversation_id=?",Integer.class,room));
        var current=conversation(st);assertEquals(1,current.get("unreadCount").asLong());long version=current.get("version").asLong();
        String roomPath="/collaboration/conversations?ownerType=GROUP&ownerId="+group;
        assertEquals("0",h.call("GET",roomPath,null,null,false).headers().firstValue("X-Group-Peer-Read-Through").orElseThrow());
        var read=json.readTree(ok(st.call("PUT",path()+"/read-cursor",Map.of("expectedVersion",0,"throughSequence",1),null,true),200));
        assertEquals("1",h.call("GET",roomPath,null,null,false).headers().firstValue("X-Group-Peer-Read-Through").orElseThrow());
        assertEquals("0",st.call("GET",roomPath,null,null,false).headers().firstValue("X-Group-Peer-Read-Through").orElseThrow());
        assertEquals(version,read.get("version").asLong());assertEquals(1,read.get("readCursorVersion").asLong());assertEquals(0,read.get("unreadCount").asLong());
        assertEquals(200,st.call("PUT",path()+"/read-cursor",Map.of("expectedVersion",999,"throughSequence",0),null,true).statusCode());
        assertEquals(422,st.call("PUT",path()+"/read-cursor",Map.of("expectedVersion",1,"throughSequence",2),null,true).statusCode());
        postMessage(m,"second");assertEquals(409,st.call("PUT",path()+"/read-cursor",Map.of("expectedVersion",0,"throughSequence",2),null,true).statusCode());
        var notifications=json.readTree(ok(st.call("GET","/notifications",null,null,false),200)).get("content");assertEquals(2,notifications.size());
        var firstPage=st.call("GET","/notifications?limit=1",null,null,false);assertEquals("2",firstPage.headers().firstValue("X-Unread-Count").orElseThrow());
        String cursor=field(firstPage.body(),"nextCursor");var secondPage=json.readTree(ok(st.call("GET","/notifications?limit=1&cursor="+cursor,null,null,false),200));assertEquals(1,secondPage.get("content").size());assertTrue(secondPage.get("nextCursor").isNull());
        assertEquals(400,login(otherStudent,null).call("GET","/notifications?cursor="+cursor,null,null,false).statusCode());
        String n=notifications.get(0).get("id").asString();assertFalse(notifications.toString().contains("durable text"));
        assertEquals(200,st.call("POST","/notifications/"+n+"/read",Map.of("expectedVersion",0),id(),true).statusCode());
        assertEquals(404,login(otherStudent,null).call("POST","/notifications/"+n+"/read",Map.of("expectedVersion",0),id(),true).statusCode());
        var unreadPage=st.call("GET","/notifications?unreadOnly=true",null,null,false);assertEquals("1",unreadPage.headers().firstValue("X-Unread-Count").orElseThrow());assertEquals(1,json.readTree(unreadPage.body()).get("content").size());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='COLLABORATION_MESSAGE_CREATED' AND resource_id=?",Integer.class,field(first,"id")));
    }
    @Test void replyAndMentionsStayWithinCurrentRoomAndNoPartialWrite()throws Exception{
        String first=postMessage(h,"parent"),reply=field(first,"id");
        var valid=message("reply",id(),reply,List.of(mentor.id));ok(st.call("POST",path()+"/messages",valid,id(),true),201);
        long before=jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_messages WHERE conversation_id=?",Long.class,room);
        assertEquals(422,st.call("POST",path()+"/messages",message("foreign mention",id(),reply,List.of(otherStudent.id)),id(),true).statusCode());
        var unsupported=message("unknown file",id(),null,List.of());unsupported.put("fileIds",List.of(id()));
        assertEquals(422,st.call("POST",path()+"/messages",unsupported,id(),true).statusCode());
        String foreignGroup=id();jdbc.update("INSERT INTO internship_groups(id,cohort_id,code,version) SELECT ?,cohort_id,?,1 FROM internship_groups WHERE id=?",foreignGroup,"TEST-"+foreignGroup,group);
        tx.executeWithoutResult(status->collaboration.groupCreated(foreignGroup));
        String foreignRoom=field(ok(h.call("GET","/collaboration/conversations?ownerType=GROUP&ownerId="+foreignGroup,null,null,false),200),"id");
        // An explicit synthetic immutable row reproduces a known foreign-room reference.
        String foreignMessage=id();jdbc.update("INSERT INTO collaboration_messages(id,conversation_id,sequence,client_message_id,sender_id,text,payload_hash,created_at) VALUES(?,?,1,?,?,'foreign',?,UTC_TIMESTAMP(6))",foreignMessage,foreignRoom,id(),hr.id,"0".repeat(64));
        assertEquals(422,st.call("POST",path()+"/messages",message("foreign reply",id(),foreignMessage,List.of()),id(),true).statusCode());
        assertEquals(before,jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_messages WHERE conversation_id=?",Long.class,room));
        var page=json.readTree(ok(st.call("GET",path()+"/messages?limit=1",null,null,false),200));assertEquals(1,page.get("content").size());
        var older=json.readTree(ok(st.call("GET",path()+"/messages?limit=1&cursor="+page.get("nextCursor").asString(),null,null,false),200));assertEquals(reply,older.get("content").get(0).get("id").asString());
    }
    @Test void membershipMoveAndParentRevocationTakeEffectBeforeReplay()throws Exception{
        String client=id(),key=id();var input=message("before move",client,null,List.of());ok(st.call("POST",path()+"/messages",input,key,true),201);
        String target=id();jdbc.update("INSERT INTO internship_groups(id,cohort_id,code,version) SELECT ?,cohort_id,?,1 FROM internship_groups WHERE id=?",target,"TEST-"+target,group);
        tx.executeWithoutResult(status->collaboration.groupCreated(target));
        jdbc.update("UPDATE internship_cohort_cases SET group_id=? WHERE case_id=?",target,caseValue);
        assertEquals(404,st.call("GET",path()+"/messages",null,null,false).statusCode());
        assertEquals(404,st.call("POST",path()+"/messages",input,key,true).statusCode());
        jdbc.update("UPDATE internship_context_assignments SET active=false,version=version+1 WHERE id=?",coordinatorGrant);
        assertEquals(404,h.call("GET",path()+"/messages",null,null,false).statusCode());assertEquals(404,m.call("GET",path()+"/messages",null,null,false).statusCode());
    }
    @Test void concurrentRetriesAllocateOneSequenceAndOneRecipientFanout()throws Exception{
        var input=message("race",id(),null,List.of());String key=id();var pool=Executors.newFixedThreadPool(2);
        try{
            var one=pool.submit(()->h.call("POST",path()+"/messages",input,key,true));var two=pool.submit(()->h.call("POST",path()+"/messages",input,key,true));
            assertEquals(field(ok(one.get(30,TimeUnit.SECONDS),201),"id"),field(ok(two.get(30,TimeUnit.SECONDS),201),"id"));
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_messages WHERE conversation_id=?",Integer.class,room));
            assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_notifications WHERE conversation_id=?",Integer.class,room));
        }finally{pool.shutdownNow();}
    }
    @Test void preferenceGetIsReadOnlyAndWritesUseOwnVersion()throws Exception{
        var before=json.readTree(ok(st.call("GET","/notifications/preferences",null,null,false),200));assertEquals(0,before.get("version").asLong());
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_notification_preferences WHERE user_id=?",Integer.class,student.id));
        var input=Map.of("expectedVersion",0,"importantEmail",true,"chatDigest",true,"digestMinutes",15);
        ok(st.call("PUT","/notifications/preferences",input,null,true),200);
        assertEquals(409,st.call("PUT","/notifications/preferences",input,null,true).statusCode());
        assertEquals(0,json.readTree(ok(h.call("GET","/notifications/preferences",null,null,false),200)).get("version").asLong());
    }
    HttpResponse<InputStream> stream(Browser browser,String cursor)throws Exception{
        var request=HttpRequest.newBuilder(URI.create("http://localhost:"+port+"/api/v1/realtime/events")).timeout(Duration.ofSeconds(15)).header("Accept","text/event-stream");
        if(cursor!=null)request.header("Last-Event-ID",cursor);return browser.client.send(request.GET().build(),HttpResponse.BodyHandlers.ofInputStream());
    }
    String frame(BufferedReader reader)throws Exception{
        var result=CompletableFuture.supplyAsync(()->{try{String line;var value=new StringBuilder();while((line=reader.readLine())!=null){if(line.isEmpty()){if(value.indexOf("data:")>=0)return value.toString();value.setLength(0);}else value.append(line).append('\n');}return null;}catch(IOException e){return null;}});
        return result.get(8,TimeUnit.SECONDS);
    }
    @Test void replayCursorIsRecipientGenerationBoundAndExpiresWithoutLeakingPayload()throws Exception{
        postMessage(h,"private message must never be in stream");String event=jdbc.queryForObject("SELECT id FROM collaboration_recipient_events WHERE recipient_id=? AND conversation_id=?",String.class,student.id,room);
        for(var response:List.of(stream(st,id()),stream(login(otherStudent,null),event))){try(var body=response.body()){assertEquals(400,response.statusCode());assertFalse(new String(body.readAllBytes()).contains("private message"));}}
        jdbc.update("UPDATE collaboration_recipient_events SET created_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 8 DAY) WHERE id=?",event);
        var expired=stream(st,event);assertEquals(410,expired.statusCode());try(var response=expired.body()){assertTrue(new String(response.readAllBytes()).contains("CURSOR_EXPIRED"));}
        jdbc.update("UPDATE collaboration_recipient_events SET created_at=UTC_TIMESTAMP(6) WHERE id=?",event);
        var auth=ownerPolicy.currentSubject(student.id).orElseThrow();assertNotNull(events.start(auth,event));
        jdbc.update("UPDATE users SET security_version=security_version+1 WHERE id=?",student.id);
        var changed=ownerPolicy.currentSubject(student.id).orElseThrow();var failure=assertThrows(vn.utbridora.auth.operations.OperationFailure.class,()->events.start(changed,event));assertEquals(400,failure.status);
    }
    @Test void openSseDeliversCommittedMetadataReplaysAndClosesAfterOwnerRevocation()throws Exception{
        String cursor;
        var first=stream(st,null);assertEquals(200,first.statusCode());assertEquals("no",first.headers().firstValue("X-Accel-Buffering").orElseThrow());
        try(var body=first.body();var reader=new BufferedReader(new InputStreamReader(body,java.nio.charset.StandardCharsets.UTF_8))){
            postMessage(h,"sensitive body only via authorized REST");String raw=frame(reader);assertNotNull(raw);assertTrue(raw.contains("event:MESSAGE_CREATED"));assertFalse(raw.contains("sensitive body"));
            String data=raw.lines().filter(l->l.startsWith("data:")).findFirst().orElseThrow().substring(5);var event=json.readTree(data);assertEquals(room,event.get("resourceId").asString());assertEquals(6,event.size());cursor=event.get("id").asString();
        }
        postMessage(m,"second durable event");var replay=stream(st,cursor);assertEquals(200,replay.statusCode());
        try(var body=replay.body();var reader=new BufferedReader(new InputStreamReader(body,java.nio.charset.StandardCharsets.UTF_8))){
            String raw=frame(reader);assertNotNull(raw);assertFalse(raw.contains("second durable event"));assertFalse(raw.contains("id:"+cursor));
            jdbc.update("DELETE FROM internship_cohort_cases WHERE group_id=? AND case_id=?",group,caseValue);
            assertNull(frame(reader),"Open stream must close when the current owner no longer includes the student");
        }
    }
    @Test void openSseEndsAfterLogoutAndConnectionBudgetIsBounded()throws Exception{
        var first=stream(st,null);var second=stream(st,null);
        try(var one=first.body();var two=second.body()){
            assertEquals(200,first.statusCode());assertEquals(200,second.statusCode());var third=stream(st,null);try(var body=third.body()){assertEquals(429,third.statusCode());assertTrue(new String(body.readAllBytes()).contains("RATE_LIMITED"));}
            ok(st.call("POST","/auth/logout",null,null,true),200);
            try(var reader=new BufferedReader(new InputStreamReader(one,java.nio.charset.StandardCharsets.UTF_8))){assertNull(frame(reader));}
        }
    }
    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="frontend.e2e",matches="true")
    void browserWeeklyReportSharingChecksOwnerAndCaseMove()throws Exception{
        String cohort=jdbc.queryForObject("SELECT cohort_id FROM internship_groups WHERE id=?",String.class,group);
        String second=placement(otherStudent.id);activate(second);consume(publish(second));String secondCase=caseId(second);
        h.post("/t3/cohorts/"+cohort+"/members:batch",new vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime.BatchCases(3L,List.of(UUID.fromString(second)),null,null));
        ok(h.call("POST","/t3/groups/"+group+"/members",Map.of("caseId",secondCase,"expectedCaseVersion",caseVersion(secondCase),"expectedGroupVersion",2),id(),true),201);
        String target=id();jdbc.update("INSERT INTO internship_groups(id,cohort_id,code,version) VALUES(?,?,?,1)",target,cohort,"MOVE-"+target);tx.executeWithoutResult(status->collaboration.groupCreated(target));
        var monday=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
        String report=field(ok(st.call("POST","/t3/reports",Map.of("caseId",caseValue,"weekStart",monday.toString(),"completedWork","Private report source for owner only","difficulties","None","nextPlan","Continue","evidenceFileIds",List.of()),id(),true),201),"reportId");
        boolean windows=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");
        var builder=windows?new ProcessBuilder("cmd.exe","/c","npx.cmd playwright test tests/collaboration-report-runtime.spec.ts"):new ProcessBuilder("npx","playwright","test","tests/collaboration-report-runtime.spec.ts");
        builder.directory(new File("web-demo"));var env=builder.environment();env.put("API_PROXY_TARGET","http://localhost:"+port);env.put("E2E_PORT","5179");env.put("E2E_REPORT_FILE","../target/day2-close-report-browser.xml");
        env.put("REPORT_CHAT_E2E","true");env.put("REPORT_CHAT_PASSWORD",password);env.put("REPORT_CHAT_STUDENT_EMAIL",student.email);env.put("REPORT_CHAT_HR_EMAIL",hr.email);env.put("REPORT_CHAT_PEER_EMAIL",otherStudent.email);
        env.put("REPORT_CHAT_STUDENT_ID",student.id);env.put("REPORT_CHAT_HR_ID",hr.id);env.put("REPORT_CHAT_PEER_ID",otherStudent.id);env.put("REPORT_CHAT_HR_CONTEXT",hrGrant);env.put("REPORT_CHAT_CASE",caseValue);env.put("REPORT_CHAT_REPORT",report);
        env.put("REPORT_CHAT_GROUP",group);env.put("REPORT_CHAT_TARGET_GROUP",target);env.put("REPORT_CHAT_COHORT",cohort);env.put("REPORT_CHAT_ROOM",room);
        builder.redirectErrorStream(true).redirectOutput(new File("target/day2-close-report-browser.log"));var process=builder.start();
        try{if(!process.waitFor(150,TimeUnit.SECONDS)){process.destroyForcibly();fail("Isolated weekly report browser timed out");}assertEquals(0,process.exitValue(),"See target/day2-close-report-browser.log");assertEquals(1,count("collaboration_messages","conversation_id",room));assertEquals(1,count("collaboration_messages","resource_id",report));assertEquals(target,jdbc.queryForObject("SELECT group_id FROM internship_cohort_cases WHERE case_id=?",String.class,caseValue));}
        finally{if(process.isAlive())process.destroyForcibly();}
    }
    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="frontend.e2e",matches="true")
    void browserGroupChatUsesRealOwnerApisAndDurableSse()throws Exception{
        jdbc.update("UPDATE users SET display_name=? WHERE id=?", "Synthetic chat HR", hr.id);
        jdbc.update("UPDATE users SET display_name=? WHERE id=?", "Synthetic chat mentor", mentor.id);
        String task=m.post("/t3/tasks",task(group,List.of(caseValue)));String assignment=jdbc.queryForObject("SELECT id FROM internship_task_assignments WHERE task_id=?",String.class,field(task,"taskId"));
        boolean windows=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");
        var builder=windows?new ProcessBuilder("cmd.exe","/c","npx.cmd playwright test tests/collaboration-runtime.spec.ts"):new ProcessBuilder("npx","playwright","test","tests/collaboration-runtime.spec.ts");
        builder.directory(new File("web-demo"));var env=builder.environment();env.put("API_PROXY_TARGET","http://localhost:"+port);env.put("E2E_PORT","5178");env.put("E2E_REPORT_FILE","../target/collaboration-runtime-browser.xml");
        env.put("CHAT_E2E","true");env.put("CHAT_HR_EMAIL",hr.email);env.put("CHAT_STUDENT_EMAIL",student.email);env.put("CHAT_PASSWORD",password);env.put("CHAT_HR_ID",hr.id);env.put("CHAT_STUDENT_ID",student.id);env.put("CHAT_GROUP",group);
        env.put("CHAT_HR_CONTEXT",hrGrant);env.put("CHAT_ASSIGNMENT",assignment);
        builder.redirectErrorStream(true).redirectOutput(new File("target/collaboration-runtime-e2e.log"));var process=builder.start();
        var scanning=Executors.newSingleThreadScheduledExecutor();var worker=new vn.utbridora.auth.files.FileScanWorker(scans,storage,scanner);
        scanning.scheduleWithFixedDelay(()->{try{worker.runOne();}catch(RuntimeException error){throw new IllegalStateException("Isolated browser scan failed",error);}},0,250,TimeUnit.MILLISECONDS);
        try{if(!process.waitFor(150,TimeUnit.SECONDS)){process.destroyForcibly();fail("Isolated chat browser timed out");}assertEquals(0,process.exitValue(),"See target/collaboration-runtime-e2e.log");assertEquals(4,count("collaboration_messages","conversation_id",room));assertEquals(1,count("collaboration_messages","resource_id",assignment));}
        finally{scanning.shutdownNow();worker.close();if(process.isAlive())process.destroyForcibly();}
    }


    // UCCT-32 - TC07: Reject more than 20 attachments
    @Test
    void rejects21AttachmentsWithHttp400() throws Exception {
        var fileIds = java.util.stream.IntStream.range(0, 21)
            .mapToObj(i -> UUID.randomUUID().toString())
            .toList();

        var input = message(
            "Attachment boundary test",
            id(), null, List.of()
        );

        input.put("fileIds", fileIds);

        var before = publicationState();

        var response = st.call(
            "POST", path() + "/messages",
            input, id(), true
        );

        assertEquals(400, response.statusCode(), response.body());

        assertEquals(
            "SCHEMA_VALIDATION",
            field(response.body(), "errorCode")
        );

        assertEquals(before, publicationState());
    }

    // UCCT-32 - TC08: Reject more than 20 mentions
    @Test
    void rejects21MentionsWithHttp400() throws Exception {
        var mentionIds = java.util.stream.IntStream.range(0, 21)
            .mapToObj(i -> UUID.randomUUID().toString())
            .toList();

        var input = message(
            "Mention boundary test",
            id(), null, mentionIds
        );

        var before = publicationState();

        var response = st.call(
            "POST", path() + "/messages",
            input, id(), true
        );

        assertEquals(400, response.statusCode(), response.body());

        assertEquals(
            "SCHEMA_VALIDATION",
            field(response.body(), "errorCode")
        );

        assertEquals(before, publicationState());
    }

}
