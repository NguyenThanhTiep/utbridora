package vn.utbridora.auth.collaboration;

import java.util.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

public final class CollaborationInputs {
    private CollaborationInputs() {}
    public record ResourceLink(String resourceType,UUID resourceId) {
        public ResourceLink {if(resourceType==null||resourceId==null||!Set.of("TASK_ASSIGNMENT","WEEKLY_REPORT","MEETING","SCREENING_CASE","FREELANCE_AGREEMENT","FREELANCE_DELIVERY").contains(resourceType))throw failure(400,"SCHEMA_VALIDATION");}
    }
    public record MessageInput(UUID clientMessageId,String text,List<UUID> fileIds,ResourceLink resourceRef,UUID replyToMessageId,List<UUID> mentionUserIds) {
        public MessageInput {
            if(clientMessageId==null||fileIds==null||fileIds.size()>20||fileIds.stream().anyMatch(Objects::isNull)||new HashSet<>(fileIds).size()!=fileIds.size()
                ||(text==null||text.isBlank())&&fileIds.isEmpty()||text!=null&&text.codePointCount(0,text.length())>4000||mentionUserIds==null
                ||mentionUserIds.size()>20||mentionUserIds.stream().anyMatch(Objects::isNull)||new HashSet<>(mentionUserIds).size()!=mentionUserIds.size())throw failure(400,"SCHEMA_VALIDATION");
            if(text!=null&&text.isBlank())text=null;
            fileIds=fileIds.stream().sorted().toList();mentionUserIds=mentionUserIds.stream().sorted().toList();
        }
    }
    public record ReadInput(Long expectedVersion,Long throughSequence) {
        public ReadInput {nonnegative(expectedVersion);nonnegative(throughSequence);}
    }
    public record VersionInput(Long expectedVersion) {public VersionInput {nonnegative(expectedVersion);}}
    public record PreferenceInput(Long expectedVersion,Boolean importantEmail,Boolean chatDigest,Integer digestMinutes) {
        public PreferenceInput {nonnegative(expectedVersion);if(importantEmail==null||chatDigest==null||digestMinutes==null||digestMinutes!=15)throw failure(400,"SCHEMA_VALIDATION");}
    }
    static void nonnegative(Long value) {if(value==null||value<0||value>=9_007_199_254_740_991L)throw failure(400,"SCHEMA_VALIDATION");}
}
