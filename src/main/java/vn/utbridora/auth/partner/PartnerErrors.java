package vn.utbridora.auth.partner;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.UUID;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import vn.utbridora.auth.operations.OperationErrors;
import vn.utbridora.auth.operations.OperationFailure;

/** Common RC2 envelope with delta error codes; aliases retain their baseline codes. */
@RestControllerAdvice(assignableTypes={PartnerController.class,PublicationCampaignController.class,PartnerNetworkController.class})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class PartnerErrors {
    private final OperationErrors legacy;
    public PartnerErrors(OperationErrors legacy){this.legacy=legacy;}
    public static boolean applies(String path){
        return path.startsWith("/api/v1/connections")||path.startsWith("/api/v1/organization-relations")||path.startsWith("/api/v1/review-cases")||path.startsWith("/api/v1/admin/review-cases")||path.startsWith("/api/v1/network-notifications")||path.startsWith("/api/v1/partner-discovery")||path.startsWith("/api/v1/partner-directory")
            ||path.startsWith("/api/v1/partner-media/")||path.startsWith("/api/v1/admin/partner-publication-campaigns")
            ||path.matches("/api/v1/organizations/[^/]+/partner-profile/(audiences|audience-preview|publications|audience-releases(?:/withdraw)?|unpublish-all)")
            ||path.matches("/api/v1/organizations/[^/]+/partner-publication-invitations(?:/.*)?");
    }
    public static String code(int status,String original){
        if(status==401)return "UNAUTHENTICATED";
        if(status==403&&!java.util.Set.of("EMAIL_PROOF_REQUIRED","CSRF_INVALID").contains(original))return "FORBIDDEN";
        if(status==400)return "INVALID_REQUEST";
        if(original.equals("IDEMPOTENCY_CONFLICT"))return "IDEMPOTENCY_KEY_REUSED";
        if(status==409&&java.util.Set.of("REQUEST_IN_PROGRESS","IDEMPOTENCY_RESPONSE_EXPIRED").contains(original))return "STATE_CONFLICT";
        if(status==503&&!original.equals("RETRYABLE_CONFLICT"))return "DEPENDENCY_UNAVAILABLE";
        return original;
    }
    @ExceptionHandler(OperationFailure.class)
    public ResponseEntity<?> failure(OperationFailure failure,HttpServletRequest request){
        if(!applies(request.getServletPath()))return legacy.failure(failure,request);
        // Keep the shared denial audit without exposing its legacy body on the delta wire.
        if(failure.status==403||failure.status==404)legacy.failure(failure,request);
        int status=failure.status>=500?503:failure.status;
        var response=ResponseEntity.status(status);
        if(failure.retryAfterSeconds!=null)response.header("Retry-After",Integer.toString(Math.max(1,failure.retryAfterSeconds)));
        if(failure.status==416)return response.build();
        String trace=request.getAttribute("bridora.request_id") instanceof String id?id:UUID.randomUUID().toString();
        String code=code(status,failure.code);
        return response.body(new OperationErrors.Error(code,code,message(status),trace,java.util.List.of(),failure.retryAfterSeconds));
    }
    private static String message(int status){return switch(status){
        case 400->"Yêu cầu không hợp lệ.";case 401->"Hãy đăng nhập để tiếp tục.";
        case 403->"Tài khoản hiện không đủ quyền cho thao tác này.";
        case 404->"Không tìm thấy nội dung trong phạm vi được phép xem.";
        case 409->"Trạng thái đã thay đổi. Hãy tải lại hoặc xem trước lại.";
        case 422->"Nội dung chưa đủ điều kiện để thực hiện thao tác.";
        case 429->"Đã đạt giới hạn truy cập. Hãy thử lại sau.";
        default->"Nguồn bắt buộc hiện chưa sẵn sàng. Hãy thử lại sau.";
    };}
    @ExceptionHandler({org.springframework.dao.DataAccessException.class,org.springframework.security.access.AccessDeniedException.class,
        org.springframework.web.bind.MissingRequestHeaderException.class,org.springframework.http.converter.HttpMessageNotReadableException.class})
    public ResponseEntity<?> transport(Exception error,HttpServletRequest request){
        int status=error instanceof org.springframework.dao.DataAccessException?503:error instanceof org.springframework.security.access.AccessDeniedException?403:400;
        return failure(new OperationFailure(status,code(status,"INVALID_REQUEST"),message(status),null),request);
    }
}
