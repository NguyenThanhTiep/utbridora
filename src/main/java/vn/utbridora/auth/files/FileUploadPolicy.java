package vn.utbridora.auth.files;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.*;
import vn.utbridora.auth.files.FileContracts.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

final class FileUploadPolicy {
    static final Set<String> DOCUMENTS=Set.of("application/pdf","image/png","image/jpeg");
    static final Set<String> CHAT_DOCUMENTS=Set.of(
        "application/pdf","image/png","image/jpeg",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "text/plain","text/csv","application/zip"
    );
    record Policy(long maximumBytes,Set<String> contentTypes) {}
    static Policy forResource(ResourceRef resource,FilePurpose purpose) {
        if(resource==null || resource.resourceType()==null || purpose==null) throw failure(400,"SCHEMA_VALIDATION");
        boolean supported=switch(resource.resourceType()) {
            case STUDENT_PROFILE -> purpose==FilePurpose.CV || purpose==FilePurpose.EVIDENCE;
            case TASK_ASSIGNMENT -> purpose==FilePurpose.SUBMISSION;
            case WEEKLY_REPORT -> purpose==FilePurpose.WEEKLY_REPORT;
            case EVALUATION -> purpose==FilePurpose.EVIDENCE;
            case ENTERPRISE_VERIFICATION, ORGANIZATION_APPLICATION -> purpose==FilePurpose.VERIFICATION;
            case IMPORT_JOB -> purpose==FilePurpose.ROSTER_IMPORT;
            case COHORT -> purpose==FilePurpose.PLACEMENT_IMPORT;
            case PARTNER_PROFILE -> purpose==FilePurpose.PARTNER_MEDIA;
            case REVIEW_CASE -> purpose==FilePurpose.CONCERN_EVIDENCE;
            case CONVERSATION -> purpose==FilePurpose.CHAT_ATTACHMENT;
            case ASSESSMENT_ATTEMPT -> purpose==FilePurpose.ASSESSMENT_ANSWER;
            case FREELANCE_APPLICATION -> purpose==FilePurpose.FREELANCE_APPLICATION_EVIDENCE;
            case FREELANCE_AGREEMENT -> purpose==FilePurpose.FREELANCE_DELIVERY;
        };
        if(!supported) throw failure(422,"BUSINESS_VALIDATION");
        return switch(purpose) {
            case SUBMISSION, ASSESSMENT_ANSWER, FREELANCE_DELIVERY -> new Policy(20L*1024*1024,Set.of("application/pdf","application/zip"));
            case CHAT_ATTACHMENT -> new Policy(20L*1024*1024,CHAT_DOCUMENTS);
            case PARTNER_MEDIA -> new Policy(2L*1024*1024,Set.of("image/png","image/jpeg"));
            case ROSTER_IMPORT,PLACEMENT_IMPORT -> new Policy(5L*1024*1024,Set.of("text/csv","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
            default -> new Policy(10L*1024*1024,DOCUMENTS);
        };
    }
    static String name(String supplied) {
        if(supplied==null || supplied.codePoints().anyMatch(c->Character.isISOControl(c) || c==0x2028 || c==0x2029)) throw failure(400,"SCHEMA_VALIDATION");
        String name=Normalizer.normalize(supplied.replace('\\','/'),Normalizer.Form.NFC);
        name=name.substring(name.lastIndexOf('/')+1).trim();
        if(name.isBlank() || name.equals(".") || name.equals("..") || name.codePointCount(0,name.length())>255
            || name.codePoints().anyMatch(c->Character.isISOControl(c) || c==0x2028 || c==0x2029)) throw failure(400,"SCHEMA_VALIDATION");
        return name;
    }
    static void content(FileStorage.Staged staged,Policy policy,String type,String name,FilePurpose purpose) {
        if(type==null || !policy.contentTypes().contains(type)) throw failure(422,"BUSINESS_VALIDATION");
        if(!DOCUMENTS.contains(type)) {
            try(var input=staged.open()) {FileSafetyValidator.validate(input,staged.size(),type,name,purpose);return;}
            catch(IOException error) {throw failure(503,"FILE_STORAGE_UNAVAILABLE");}
        }
        try {
            byte[] bytes=staged.prefix(16);String lower=name.toLowerCase(Locale.ROOT);
            boolean valid=switch(type) {
                case "application/pdf" -> bytes.length>=8 && new String(bytes,0,5,StandardCharsets.US_ASCII).equals("%PDF-") && lower.endsWith(".pdf");
                case "image/png" -> bytes.length>=16 && Arrays.equals(Arrays.copyOf(bytes,8),new byte[]{(byte)137,80,78,71,13,10,26,10})
                    && bytes[8]==0 && bytes[9]==0 && bytes[10]==0 && bytes[11]==13
                    && new String(bytes,12,4,StandardCharsets.US_ASCII).equals("IHDR") && lower.endsWith(".png");
                case "image/jpeg" -> bytes.length>=4 && bytes[0]==(byte)255 && bytes[1]==(byte)216 && bytes[2]==(byte)255
                    && (lower.endsWith(".jpg") || lower.endsWith(".jpeg"));
                default -> false;
            };
            if(!valid) throw failure(422,"BUSINESS_VALIDATION");
        } catch(IOException error) {throw failure(503,"FILE_STORAGE_UNAVAILABLE");}
    }
    static String extension(String type) {return switch(type) {case "application/pdf"->"pdf";case "image/png"->"png";case "image/jpeg"->"jpg";case "application/zip"->"zip";case "text/csv"->"csv";case "text/plain"->"txt";case "application/msword"->"doc";case "application/vnd.openxmlformats-officedocument.wordprocessingml.document"->"docx";case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"->"xlsx";case "application/vnd.openxmlformats-officedocument.presentationml.presentation"->"pptx";default->"bin";};}
}
