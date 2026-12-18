package vn.utbridora.auth.collaboration;

import java.time.Instant;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.files.FileResourcePolicy;
import static vn.utbridora.auth.operations.WorkflowValues.*;

@Component @ConditionalOnProperty(name="app.collaboration.enabled",havingValue="true")
public class ConversationFilePolicy implements FileResourcePolicy {
    private final JdbcTemplate jdbc;private final GroupConversationOwner owners;
    public ConversationFilePolicy(JdbcTemplate jdbc,GroupConversationOwner owners){this.jdbc=jdbc;this.owners=owners;}
    @Override public ResourceType resourceType(){return ResourceType.CONVERSATION;}
    @Override public Grant check(ActorContext actor,ResourceRef resource,FilePurpose purpose,Action action,Instant now){
        if(purpose!=FilePurpose.CHAT_ATTACHMENT)return Grant.deny();
        var rows=jdbc.queryForList("SELECT owner_type,owner_id,version FROM collaboration_conversations WHERE id=?",resource.resourceId());
        if(rows.isEmpty())return Grant.deny();var row=rows.getFirst();
        var access=owners.require(actor.authentication(),row.get("owner_type").toString(),row.get("owner_id").toString());
        if(action==Action.UPLOAD&&!access.canSend())throw failure(409,"STATE_CONFLICT");
        return Grant.owner(((Number)row.get("version")).longValue(),access.schoolOrgId(),true);
    }
    @Override public boolean mayReadFile(ActorContext actor,String file,String uploader,ResourceRef resource,FilePurpose purpose){
        // Before publish only the uploader sees an orphan; after publish current owner members may read.
        return actor.actorId().equals(uploader)||jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_message_files f JOIN collaboration_messages m ON m.id=f.message_id WHERE f.file_id=? AND m.conversation_id=?",Integer.class,file,resource.resourceId())>0;
    }
}
