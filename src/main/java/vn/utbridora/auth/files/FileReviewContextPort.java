package vn.utbridora.auth.files;
import org.springframework.security.core.Authentication;
import static vn.utbridora.auth.operations.WorkflowValues.*;
public interface FileReviewContextPort {
    enum Type {SENSITIVE_DECISION,EMERGENCY_RESTRICTION,REVIEW_CASE}
    record Context(Type type,String id){
        public static Context parse(String type,String id){if(type==null&&id==null)return null;if(type==null||id==null)throw failure(400,"SCHEMA_VALIDATION");try{return new Context(Type.valueOf(type),uuid(id));}catch(IllegalArgumentException invalid){throw failure(400,"SCHEMA_VALIDATION");}}
    }
    void require(Authentication auth,String fileId,Context context);
}
