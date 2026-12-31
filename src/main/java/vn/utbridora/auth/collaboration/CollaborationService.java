package vn.utbridora.auth.collaboration;

import java.time.*;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.contracts.GroupConversationLifecyclePort;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.collaboration.CollaborationInputs.*;

/** Durable owner-scoped text chat. No SMTP or provider work in business TX. */
@Service @ConditionalOnProperty(name="app.collaboration.enabled",havingValue="true")
public class CollaborationService implements GroupConversationLifecyclePort {
    public record Owner(String ownerType,String ownerId) {}
    public record Conversation(String id,Owner owner,String state,long version,long latestSequence,long lastReadSequence,long readCursorVersion,long unreadCount,List<String> capabilities,Message pinnedMessage,long lastRecallVersion) {}
    public record ConversationSnapshot(Conversation conversation, long peerReadThrough) {}
    public record Message(String id,String conversationId,long sequence,String clientMessageId,String senderId,String senderLabel,String text,List<String> fileIds,Instant createdAt,Object resourceRef,String replyToMessageId,List<String> mentionUserIds,boolean recalled,List<GroupConversationOwner.StaffRole> senderStaffRoles) {}
    public record Recall(String messageId, long version) {}
    public record Page<T>(List<T> content,String nextCursor) {}
    public record PinEvent(long version, String messageId, String actorId, boolean pinned, long afterSequence, Instant createdAt) {}
    public record MessagePage(List<Message> content, String nextCursor, List<PinEvent> pinEvents) {}
    public record Group(String id,String label) {}
    public record Preferences(boolean importantEmail,boolean chatDigest,int digestMinutes,long version) {}
    public record Notification(String id,String type,String resourceType,String resourceId,String safeTitle,Instant createdAt,Instant readAt,long version) {}
    private final JdbcTemplate jdbc;private final GroupConversationOwner owners;private final vn.utbridora.auth.audit.AuditService audit;
    private final CollaborationPageCursors pages;private final GroupConversationIdentity identities;private final ConversationResources resources;
    private final org.springframework.beans.factory.ObjectProvider<vn.utbridora.auth.files.FileReadPort> files;
    public CollaborationService(JdbcTemplate jdbc,GroupConversationOwner owners,vn.utbridora.auth.audit.AuditService audit,CollaborationPageCursors pages,GroupConversationIdentity identities,ConversationResources resources,org.springframework.beans.factory.ObjectProvider<vn.utbridora.auth.files.FileReadPort> files) {this.jdbc=jdbc;this.owners=owners;this.audit=audit;this.pages=pages;this.identities=identities;this.resources=resources;this.files=files;}
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public void groupCreated(String groupId) {
        if(jdbc.queryForObject("SELECT COUNT(*) FROM internship_groups WHERE id=?",Integer.class,groupId)!=1)throw failure(404,"RESOURCE_NOT_FOUND");
        jdbc.update("INSERT IGNORE INTO collaboration_conversations(id,owner_type,owner_id,created_at) VALUES(?,'GROUP',?,UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),groupId);
    }
    @Transactional public Page<Group> groups(Authentication auth,String cursor,int limit) {
        bounds(limit);owners.requireSubject(auth);String anchor=pages.anchor(auth,"GROUPS","SELF","",cursor);
        var ids=owners.candidateGroups(auth,anchor,101);var result=new ArrayList<Group>();String user=actor(auth),last=null;int scanned=0;
        for(String id:ids){if(scanned==100||result.size()==limit)break;scanned++;last=id;var a=owners.resolve(id);if(a.members().stream().anyMatch(m->m.userId().equals(user)))result.add(new Group(id,a.label()));}
        return new Page<>(result,scanned<ids.size()?pages.next(auth,"GROUPS","SELF","",last):null);
    }
    @Transactional public ConversationSnapshot conversation(Authentication auth,String type,UUID ownerId) {
        if(type==null || !Set.of("GROUP","SCREENING_CASE","FREELANCE_AGREEMENT","FREELANCE_APPLICATION").contains(type))throw failure(400,"SCHEMA_VALIDATION");owners.require(auth,type,ownerId.toString());
        var rows=jdbc.queryForList("SELECT id FROM collaboration_conversations WHERE owner_type=? AND owner_id=?",String.class,type,ownerId.toString());
        if(rows.isEmpty())throw failure(503,"DEPENDENCY_UNAVAILABLE");
        var conversation=row(rows.getFirst());
        var access=access(auth,conversation);
        return new ConversationSnapshot(view(auth,conversation,access), peerReadThrough(actor(auth),rows.getFirst(),access));
    }
    private long peerReadThrough(String viewer, String conversation, GroupConversationOwner.Access access) {
        if (!"GROUP".equals(access.ownerType())) return 0;
        var peers=new HashSet<String>();
        for (var member:access.members()) if (!member.userId().equals(viewer)) peers.add(member.userId());
        return jdbc.queryForList("SELECT user_id,through_sequence FROM collaboration_read_cursors WHERE conversation_id=? AND user_id<>? FOR SHARE",conversation,viewer)
            .stream().filter(cursor->peers.contains(cursor.get("user_id"))).mapToLong(cursor->number(cursor,"through_sequence")).max().orElse(0);
    }
    public record MessageReader(String userId, String displayLabel) {}

    @Transactional public List<MessageReader> messageReaders(Authentication auth, UUID conversationId, UUID messageId) {
        String viewer = actor(auth);
        var conversation = row(conversationId.toString());
        var scope = access(auth, conversation);
        var messages = jdbc.queryForList(
            "SELECT sequence FROM collaboration_messages WHERE id=? AND conversation_id=? AND sender_id=? AND recalled_version IS NULL",
            Long.class, messageId.toString(), conversationId.toString(), viewer);
        if (!"GROUP".equals(scope.ownerType()) || messages.isEmpty()) throw failure(404, "RESOURCE_NOT_FOUND");
        var readers = new HashSet<>(jdbc.queryForList(
            "SELECT user_id FROM collaboration_read_cursors WHERE conversation_id=? AND through_sequence>=? AND user_id<>? FOR SHARE",
            String.class, conversationId.toString(), messages.getFirst(), viewer));
        readers.retainAll(scope.members().stream().map(GroupConversationOwner.Member::userId).toList());
        var labels = identities.labels(auth, scope, readers);
        return scope.members().stream().filter(member -> readers.contains(member.userId()))
            .map(member -> new MessageReader(member.userId(), labels.get(member.userId()))).toList();
    }
    private Map<String,Object> row(String id) {
        var refs=jdbc.queryForList("SELECT owner_type,owner_id FROM collaboration_conversations WHERE id=?",id);if(refs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");owners.lockBoundary(refs.getFirst().get("owner_type").toString(),refs.getFirst().get("owner_id").toString());
        var rows=jdbc.queryForList("SELECT * FROM collaboration_conversations WHERE id=? FOR UPDATE",id);
        if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");return rows.getFirst();
    }
    private GroupConversationOwner.Access access(Authentication auth,Map<String,Object> c) {
        return owners.require(auth,c.get("owner_type").toString(),c.get("owner_id").toString());
    }
    private Conversation view(Authentication auth,Map<String,Object> c) {
        return view(auth,c,access(auth,c));
    }
    private Conversation view(Authentication auth,Map<String,Object> c,GroupConversationOwner.Access a) {
        String id=c.get("id").toString(),user=actor(auth);
        var cursors=jdbc.queryForList("SELECT through_sequence,version FROM collaboration_read_cursors WHERE conversation_id=? AND user_id=? FOR SHARE",id,user);
        long cursor=cursors.isEmpty()?0:number(cursors.getFirst(),"through_sequence"),version=cursors.isEmpty()?0:number(cursors.getFirst(),"version");
        long unread=jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_messages WHERE conversation_id=? AND sequence>? AND sender_id<>? AND recalled_version IS NULL FOR SHARE",Long.class,id,cursor,user);
        var capabilities = new ArrayList<>(List.of("READ"));
        if (a.canSend()) capabilities.addAll(List.of("SEND_TEXT","SEND_FILE","REPLY","MENTION"));
        if ("GROUP".equals(a.ownerType())) {
            capabilities.add("RECALL_OWN_MESSAGE");
            if (a.canPin(user)) capabilities.add("PIN_MESSAGE");
        }
        Message pinned = c.get("pinned_message_id") instanceof String pinnedId ? messageById(auth, a, pinnedId) : null;
        return new Conversation(id,new Owner(a.ownerType(),a.ownerId()),a.canSend()?"OPEN":"READ_ONLY",number(c,"version"),number(c,"latest_sequence"),cursor,version,unread,capabilities,pinned,number(c,"last_recall_version"));
    }

    @Transactional public List<Recall> recalls(Authentication auth, UUID conversationId, long after, long through) {
        var c = row(conversationId.toString());
        access(auth, c);
        if (after < 0 || through < after || through > number(c, "version")) throw failure(400, "SCHEMA_VALIDATION");
        return jdbc.query("""
            SELECT id, recalled_version FROM collaboration_messages
            WHERE conversation_id=? AND recalled_version>? AND recalled_version<=?
            ORDER BY recalled_version LIMIT 100 FOR SHARE
            """, (rs, index) -> new Recall(rs.getString("id"), rs.getLong("recalled_version")), conversationId.toString(), after, through);
    }

    @Transactional public void changePin(Authentication auth, UUID conversationId, UUID messageId, boolean pin, UUID expectedPin) {
        var c = row(conversationId.toString());
        var scope = access(auth, c);
        if (!scope.canPin(actor(auth))) throw failure(403, "ACCESS_DENIED");
        String target = messageId.toString();
        String currentPin = (String)c.get("pinned_message_id");
        if (pin) {
            var message = actionMessage(conversationId, messageId);
            if (message.get("recalled_version") != null) throw failure(409, "STATE_CONFLICT");
            if (target.equals(currentPin)) return;
            if (!Objects.equals(currentPin, Objects.toString(expectedPin, null))) throw failure(409, "VERSION_CONFLICT");
        } else if (!target.equals(currentPin)) return;
        long version = number(c, "version") + 1;
        jdbc.update("UPDATE collaboration_conversations SET pinned_message_id=?, version=? WHERE id=?", pin ? target : null, version, conversationId.toString());
        jdbc.update("""
            INSERT INTO collaboration_pin_events(conversation_id, version, message_id, actor_id, is_pin, after_sequence, created_at)
            VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(6))
            """, conversationId.toString(), version, target, actor(auth), pin, number(c, "latest_sequence"));
        messageChanged(auth, scope, conversationId, messageId, version, pin ? "COLLABORATION_MESSAGE_PINNED" : "COLLABORATION_MESSAGE_UNPINNED");
    }

    @Transactional public void recall(Authentication auth, UUID conversationId, UUID messageId) {
        var c = row(conversationId.toString());
        var scope = access(auth, c);
        var message = actionMessage(conversationId, messageId);
        if (!"GROUP".equals(scope.ownerType()) || !actor(auth).equals(message.get("sender_id"))) throw failure(404, "RESOURCE_NOT_FOUND");
        if (message.get("recalled_version") != null) return;
        long version = number(c, "version") + 1;
        jdbc.update("UPDATE collaboration_messages SET recalled_version=?, text=NULL, resource_type=NULL, resource_id=NULL, reply_to_message_id=NULL WHERE id=?", version, messageId.toString());
        jdbc.update("DELETE FROM collaboration_message_files WHERE message_id=?", messageId.toString());
        jdbc.update("DELETE FROM collaboration_message_mentions WHERE message_id=?", messageId.toString());
        jdbc.update("UPDATE collaboration_conversations SET version=?, last_recall_version=?, pinned_message_id=IF(pinned_message_id=?,NULL,pinned_message_id) WHERE id=?", version, version, messageId.toString(), conversationId.toString());
        messageChanged(auth, scope, conversationId, messageId, version, "COLLABORATION_MESSAGE_RECALLED");
    }

    private Map<String,Object> actionMessage(UUID conversationId, UUID messageId) {
        var rows = jdbc.queryForList("SELECT sender_id,recalled_version FROM collaboration_messages WHERE id=? AND conversation_id=? FOR UPDATE", messageId.toString(), conversationId.toString());
        if (rows.isEmpty()) throw failure(404, "RESOURCE_NOT_FOUND");
        return rows.getFirst();
    }

    private void messageChanged(Authentication auth, GroupConversationOwner.Access scope, UUID conversationId, UUID messageId, long version, String action) {
        audit.workflow(actor(auth), action, messageId.toString(), scope.schoolOrgId(), Map.of("conversationId", conversationId.toString(), "version", version));
        String event = UUID.randomUUID().toString();
        for (var member : scope.members()) {
            jdbc.update("""
                INSERT INTO collaboration_recipient_events(id,event_id,recipient_id,recipient_security_version,conversation_id,event_type,resource_version,created_at)
                SELECT ?,?,?,security_version,?,'RESOURCE_CHANGED',?,UTC_TIMESTAMP(6) FROM users WHERE id=?
                """, UUID.randomUUID().toString(), event, member.userId(), conversationId.toString(), version, member.userId());
        }
    }
    @Transactional public Page<GroupConversationOwner.Member> members(Authentication auth,UUID id,String cursor,int limit) {
        bounds(limit);var a=access(auth,row(id.toString()));String after=pages.anchor(auth,"MEMBERS",id.toString(),"",cursor);
        var list=a.members().stream().filter(m->after==null||m.userId().compareTo(after)>0).limit(limit+1L).toList();boolean more=list.size()>limit;var content=list.stream().limit(limit).toList();
        var labels=identities.labels(auth,a,content.stream().map(GroupConversationOwner.Member::userId).collect(java.util.stream.Collectors.toSet()));
        return new Page<>(content.stream().map(m->new GroupConversationOwner.Member(m.userId(),labels.get(m.userId()),m.canMention(),m.staffRoles())).toList(),more?pages.next(auth,"MEMBERS",id.toString(),"",content.getLast().userId()):null);
    }
    @Transactional public MessagePage messages(Authentication auth,UUID id,String before,int limit) {
        bounds(limit);var c=row(id.toString());var a=access(auth,c);String anchor=pages.anchor(auth,"MESSAGES",id.toString(),"",before);long end=anchor==null?Long.MAX_VALUE:Long.parseLong(anchor);
        var rows=jdbc.queryForList("SELECT * FROM collaboration_messages WHERE conversation_id=? AND sequence<? ORDER BY sequence DESC LIMIT ? FOR SHARE",id.toString(),end,limit+1);
        boolean more=rows.size()>limit;if(more)rows.removeLast();
        var labels=identities.labels(auth,a,rows.stream().map(r->r.get("sender_id").toString()).collect(java.util.stream.Collectors.toSet()));
        long start = rows.isEmpty() ? end : number(rows.getLast(), "sequence");
        var pinEvents = "GROUP".equals(a.ownerType()) && start < end ? pinEvents(id, start, end) : List.<PinEvent>of();
        return new MessagePage(rows.stream().map(r->message(r,a,labels)).toList(),
            more?pages.next(auth,"MESSAGES",id.toString(),"",Long.toString(start)):null, pinEvents);
    }

    private List<PinEvent> pinEvents(UUID conversationId, long start, long end) {
        return jdbc.query("""
            SELECT e.version, e.message_id, e.actor_id, e.is_pin, e.after_sequence, e.created_at
            FROM collaboration_pin_events e
            JOIN collaboration_messages m ON m.id=e.message_id
            WHERE e.conversation_id=? AND e.after_sequence>=? AND e.after_sequence<? AND m.recalled_version IS NULL
            ORDER BY e.after_sequence, e.version FOR SHARE
            """, (rs, index) -> new PinEvent(rs.getLong("version"), rs.getString("message_id"), rs.getString("actor_id"),
                rs.getBoolean("is_pin"), rs.getLong("after_sequence"), rs.getTimestamp("created_at").toInstant()),
            conversationId.toString(), start, end);
    }
    @Transactional public Message send(Authentication auth,UUID id,String key,MessageInput input) {
        if(key==null||!key.matches("[A-Za-z0-9_.:-]{8,128}"))throw failure(400,"SCHEMA_VALIDATION");
        var c=row(id.toString());var a=access(auth,c);String user=actor(auth);
        String hash=OperationLedger.payloadHash(input);
        // Owner references can establish an RR snapshot before waiting for the room lock.
        // Receipts and mutable room state must use current reads after that serialization point.
        var commands=jdbc.queryForList("SELECT payload_hash,message_id FROM collaboration_message_commands WHERE conversation_id=? AND sender_id=? AND operation_key=? FOR SHARE",id.toString(),user,key);
        if(!commands.isEmpty()){if(!commands.getFirst().get("payload_hash").equals(hash))throw failure(409,"IDEMPOTENCY_CONFLICT");return messageById(auth,a,commands.getFirst().get("message_id").toString());}
        var replay=jdbc.queryForList("SELECT * FROM collaboration_messages WHERE conversation_id=? AND sender_id=? AND client_message_id=? FOR SHARE",id.toString(),user,input.clientMessageId().toString());
        if(!replay.isEmpty()){
            var r=replay.getFirst();if(!r.get("payload_hash").equals(hash))throw failure(409,"IDEMPOTENCY_CONFLICT");
            receipt(id.toString(),user,key,hash,r.get("id").toString());return messageById(auth,a,r.get("id").toString());
        }
        if(!a.canSend())throw failure(409,"STATE_CONFLICT");
        resources.require(a,input.resourceRef());
        if(!input.fileIds().isEmpty()){
            var provider=files.getIfAvailable();if(provider==null)throw failure(503,"DEPENDENCY_UNAVAILABLE");
            for(UUID file:input.fileIds()){
                if(jdbc.queryForObject("SELECT COUNT(*) FROM files WHERE id=? AND owner_user_id=? AND deleted_at IS NULL",Integer.class,file.toString(),user)!=1)throw failure(422,"FILE_BINDING_INVALID");
                provider.requireCleanBound(file.toString(),new vn.utbridora.auth.files.FileContracts.ResourceRef(vn.utbridora.auth.files.FileContracts.ResourceType.CONVERSATION,id.toString()),vn.utbridora.auth.files.FileContracts.FilePurpose.CHAT_ATTACHMENT,vn.utbridora.auth.contracts.ActorContext.fromAuthenticatedWorkflow(auth,a.schoolOrgId()));
            }
        }
        var allowed=a.members().stream().map(GroupConversationOwner.Member::userId).collect(java.util.stream.Collectors.toSet());
        if(input.mentionUserIds().stream().anyMatch(x->!allowed.contains(x.toString())))throw failure(422,"BUSINESS_VALIDATION");
        if(input.replyToMessageId()!=null&&jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_messages WHERE id=? AND conversation_id=? AND recalled_version IS NULL FOR SHARE",Integer.class,input.replyToMessageId().toString(),id.toString())!=1)throw failure(422,"BUSINESS_VALIDATION");
        if(jdbc.queryForList("SELECT id FROM collaboration_messages WHERE conversation_id=? AND sender_id=? AND created_at>DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) LIMIT 30 FOR SHARE",String.class,id.toString(),user).size()>=30)throw new vn.utbridora.auth.operations.OperationFailure(429,"RATE_LIMITED","Vui lòng thử lại sau.",60);
        long sequence=number(c,"latest_sequence")+1,version=number(c,"version")+1;
        if(sequence>9_007_199_254_740_991L||version>9_007_199_254_740_991L)throw failure(409,"VERSION_CONFLICT");
        String messageId=UUID.randomUUID().toString(),event=UUID.randomUUID().toString();
        jdbc.update("INSERT INTO collaboration_messages(id,conversation_id,sequence,client_message_id,sender_id,text,reply_to_message_id,payload_hash,created_at) VALUES(?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))",messageId,id.toString(),sequence,input.clientMessageId().toString(),user,input.text(),input.replyToMessageId()==null?null:input.replyToMessageId().toString(),hash);
        if(input.resourceRef()!=null)jdbc.update("UPDATE collaboration_messages SET resource_type=?,resource_id=? WHERE id=?",input.resourceRef().resourceType(),input.resourceRef().resourceId().toString(),messageId);
        for(UUID file:input.fileIds())jdbc.update("INSERT INTO collaboration_message_files VALUES(?,?)",messageId,file.toString());
        for(UUID mentioned:input.mentionUserIds())jdbc.update("INSERT INTO collaboration_message_mentions VALUES(?,?)",messageId,mentioned.toString());
        jdbc.update("UPDATE collaboration_conversations SET latest_sequence=?,version=? WHERE id=?",sequence,version,id.toString());receipt(id.toString(),user,key,hash,messageId);
        audit.workflow(user,"COLLABORATION_MESSAGE_CREATED",messageId,a.schoolOrgId(),Map.of("conversationId",id.toString(),"sequence",sequence,"version",version));
        for(var member:a.members()){
            jdbc.update("INSERT INTO collaboration_recipient_events(id,event_id,recipient_id,recipient_security_version,conversation_id,event_type,resource_version,created_at) SELECT ?,?,?,security_version,?,'MESSAGE_CREATED',?,UTC_TIMESTAMP(6) FROM users WHERE id=?",UUID.randomUUID().toString(),event,member.userId(),id.toString(),version,member.userId());
            if(!member.userId().equals(user))jdbc.update("INSERT INTO collaboration_notifications(id,event_id,recipient_id,conversation_id,safe_title,created_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),event,member.userId(),id.toString(),input.mentionUserIds().stream().anyMatch(x->x.toString().equals(member.userId()))?"Bạn được nhắc trong trao đổi nhóm":"Có tin nhắn mới trong nhóm");
        }
        return messageById(auth,a,messageId);
    }
    private void receipt(String c,String user,String key,String hash,String message) {jdbc.update("INSERT INTO collaboration_message_commands VALUES(?,?,?,?,?)",c,user,key,hash,message);}
    @Transactional public Conversation read(Authentication auth,UUID id,ReadInput input) {
        var c=row(id.toString());access(auth,c);String user=actor(auth);
        if(input.throughSequence()>number(c,"latest_sequence"))throw failure(422,"BUSINESS_VALIDATION");
        var current=view(auth,c);if(input.throughSequence()<=current.lastReadSequence())return current;
        if(input.expectedVersion()!=current.readCursorVersion())throw failure(409,"VERSION_CONFLICT");
        jdbc.update("INSERT INTO collaboration_read_cursors(conversation_id,user_id,through_sequence,version,updated_at) VALUES(?,?,?,?,UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE through_sequence=VALUES(through_sequence),version=VALUES(version),updated_at=VALUES(updated_at)",id.toString(),user,input.throughSequence(),current.readCursorVersion()+1);
        jdbc.update("INSERT INTO collaboration_recipient_events(id,event_id,recipient_id,recipient_security_version,conversation_id,event_type,resource_version,created_at) VALUES(?,?,?,?,?,'READ_CHANGED',?,UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),UUID.randomUUID().toString(),user,((vn.utbridora.auth.security.AppPrincipal)auth.getPrincipal()).securityVersion(),id.toString(),current.readCursorVersion()+1);
        audit.workflow(user,"COLLABORATION_CURSOR_ADVANCED",id.toString(),access(auth,c).schoolOrgId(),Map.of("throughSequence",input.throughSequence(),"version",current.readCursorVersion()+1));
        return view(auth,c);
    }
    public record Inbox(Page<Notification> page,long unreadCount) {}
    @Transactional public Inbox notifications(Authentication auth,String before,int limit,boolean unreadOnly) {
        bounds(limit);
        owners.requireSubject(auth);String user=actor(auth);var result=new ArrayList<Notification>();
        String anchor=pages.anchor(auth,"INBOX","SELF",unreadOnly?"UNREAD":"ALL",before);
        // Fetch only caller-owned generic metadata. Resource access is still checked when opened.
        String noSelfMeetingInvite=" AND NOT (resource_type='MEETING' AND safe_title='Bạn có lời mời họp mới' AND EXISTS (SELECT 1 FROM workspace_meetings wm WHERE wm.id=resource_id AND wm.organizer_id=recipient_id))";
        long unread=jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_notifications WHERE recipient_id=? AND read_at IS NULL"+noSelfMeetingInvite,Long.class,user);
        var args=new ArrayList<Object>();args.add(user);String filter=(unreadOnly?" AND read_at IS NULL":"")+noSelfMeetingInvite;
        if(anchor!=null){var values=anchor.split("\\|",-1);var at=LocalDateTime.ofInstant(Instant.parse(values[0]),ZoneOffset.UTC);filter+=" AND (created_at<? OR (created_at=? AND id<?))";args.add(at);args.add(at);args.add(values[1]);}
        args.add(limit+1);var rows=jdbc.queryForList("SELECT * FROM collaboration_notifications WHERE recipient_id=?"+filter+" ORDER BY created_at DESC,id DESC LIMIT ?",args.toArray());
        boolean more=rows.size()>limit;if(more)rows.removeLast();
        for(var r:rows)result.add(notification(r));return new Inbox(new Page<>(result,more?pages.next(auth,"INBOX","SELF",unreadOnly?"UNREAD":"ALL",time(rows.getLast().get("created_at"))+"|"+rows.getLast().get("id")):null),unread);
    }
    @Transactional public Notification notificationRead(Authentication auth,UUID id,VersionInput input) {
        owners.requireSubject(auth);var rows=jdbc.queryForList("SELECT * FROM collaboration_notifications WHERE id=? AND recipient_id=? FOR UPDATE",id.toString(),actor(auth));
        if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");var row=rows.getFirst();
        if(row.get("read_at")==null){if(input.expectedVersion()!=number(row,"version"))throw failure(409,"VERSION_CONFLICT");jdbc.update("UPDATE collaboration_notifications SET read_at=UTC_TIMESTAMP(6),version=version+1 WHERE id=?",id.toString());}
        return notification(jdbc.queryForMap("SELECT * FROM collaboration_notifications WHERE id=?",id.toString()));
    }
    @Transactional public Preferences preferences(Authentication auth) {owners.requireSubject(auth);return preference(actor(auth));}
    private Preferences preference(String user){var rows=jdbc.queryForList("SELECT * FROM collaboration_notification_preferences WHERE user_id=?",user);return rows.isEmpty()?new Preferences(true,false,15,0):new Preferences((Boolean)rows.getFirst().get("important_email"),(Boolean)rows.getFirst().get("chat_digest"),15,number(rows.getFirst(),"version"));}
    @Transactional public Preferences preferences(Authentication auth,PreferenceInput input) {
        owners.requireSubject(auth);String user=actor(auth);
        // Lock the existing user row to serialize a first insert and later preference CAS.
        jdbc.queryForObject("SELECT id FROM users WHERE id=? FOR UPDATE",String.class,user);var before=preference(user);
        if(before.version()!=input.expectedVersion())throw failure(409,"VERSION_CONFLICT");
        jdbc.update("INSERT INTO collaboration_notification_preferences VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE important_email=VALUES(important_email),chat_digest=VALUES(chat_digest),version=VALUES(version)",user,input.importantEmail(),input.chatDigest(),before.version()+1);
        audit.workflow(user,"COLLABORATION_PREFERENCE_CHANGED",user,null,Map.of("version",before.version()+1));return preference(user);
    }
    private Notification notification(Map<String,Object> r) {return new Notification(r.get("id").toString(),r.get("notification_type").toString(),r.get("resource_type").toString(),r.get("resource_id")==null?r.get("conversation_id").toString():r.get("resource_id").toString(),r.get("safe_title").toString(),time(r.get("created_at")),time(r.get("read_at")),number(r,"version"));}
    private Message messageById(Authentication auth,GroupConversationOwner.Access a,String id) {var row=jdbc.queryForMap("SELECT * FROM collaboration_messages WHERE id=? FOR SHARE",id);return message(row,a,identities.labels(auth,a,Set.of(row.get("sender_id").toString())));}
    private Message message(Map<String,Object> r,GroupConversationOwner.Access a,Map<String,String> labels) {
        var link=r.get("resource_type")==null?null:new ResourceLink(r.get("resource_type").toString(),UUID.fromString(r.get("resource_id").toString()));
        String senderId = r.get("sender_id").toString();
        var roles = a.members().stream().filter(member -> member.userId().equals(senderId))
            .map(GroupConversationOwner.Member::staffRoles).findFirst().orElse(List.of());
        return new Message(r.get("id").toString(),r.get("conversation_id").toString(),number(r,"sequence"),r.get("client_message_id").toString(),senderId,labels.get(senderId),(String)r.get("text"),jdbc.queryForList("SELECT file_id FROM collaboration_message_files WHERE message_id=? ORDER BY file_id FOR SHARE",String.class,r.get("id")),time(r.get("created_at")),resources.visible(a,link),(String)r.get("reply_to_message_id"),jdbc.queryForList("SELECT user_id FROM collaboration_message_mentions WHERE message_id=? ORDER BY user_id FOR SHARE",String.class,r.get("id")),r.get("recalled_version")!=null,roles);
    }
    private static long number(Map<String,Object> row,String key){return ((Number)row.get(key)).longValue();}
    private static Instant time(Object value){return value==null?null:value instanceof LocalDateTime t?t.toInstant(ZoneOffset.UTC):((java.sql.Timestamp)value).toInstant();}
    private static void bounds(int limit){if(limit<1||limit>100)throw failure(400,"SCHEMA_VALIDATION");}
}
