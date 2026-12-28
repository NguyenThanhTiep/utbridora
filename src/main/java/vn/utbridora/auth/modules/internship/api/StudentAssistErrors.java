package vn.utbridora.auth.modules.internship.api;
import java.util.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.operations.OperationFailure;
/** Same workspace envelope; permission failures must retain their 4xx meaning. */
@RestControllerAdvice(assignableTypes=StudentAssistController.class) @Order(Ordered.HIGHEST_PRECEDENCE+4)
public class StudentAssistErrors {
    @ExceptionHandler(WorkspaceRuleException.class) ResponseEntity<?> domain(WorkspaceRuleException failure,HttpServletRequest request){var mapped=WorkspaceErrorMapping.map(failure,id(request));return ResponseEntity.status(mapped.status()).cacheControl(CacheControl.noStore()).body(mapped.body());}
    @ExceptionHandler(OperationFailure.class) ResponseEntity<?> operation(OperationFailure failure,HttpServletRequest request){return error(failure.status,failure.code,request);}
    @ExceptionHandler({IllegalArgumentException.class,org.springframework.web.bind.ServletRequestBindingException.class,org.springframework.http.converter.HttpMessageNotReadableException.class}) ResponseEntity<?> invalid(Exception failure,HttpServletRequest request){return error(400,"INVALID_REQUEST",request);}
    private ResponseEntity<?> error(int status,String code,HttpServletRequest request){return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(new WorkspaceErrorMapping.Envelope(code,code,"Quyền, dữ liệu hoặc yêu cầu đã thay đổi. Vui lòng kiểm tra lại.",id(request),List.of(),null));}
    private UUID id(HttpServletRequest request){Object id=request.getAttribute("bridora.request_id");try{return UUID.fromString(Objects.toString(id,""));}catch(IllegalArgumentException invalid){return UUID.randomUUID();}}
}
