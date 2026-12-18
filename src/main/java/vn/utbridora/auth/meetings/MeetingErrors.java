package vn.utbridora.auth.meetings;
import java.util.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.operations.OperationErrors.Error;
@RestControllerAdvice(assignableTypes={MeetingScheduleController.class,MeetingMediaController.class,MeetingWebhookController.class})
public class MeetingErrors {
    @ExceptionHandler({IllegalArgumentException.class,org.springframework.http.converter.HttpMessageNotReadableException.class,org.springframework.web.bind.ServletRequestBindingException.class,org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class})
    public ResponseEntity<Error> invalid(Exception e,HttpServletRequest r){return error(r,400,"SCHEMA_VALIDATION");}
    @ExceptionHandler({org.springframework.dao.ConcurrencyFailureException.class,org.springframework.dao.DuplicateKeyException.class})
    public ResponseEntity<Error> conflict(Exception e,HttpServletRequest r){return error(r,409,"VERSION_CONFLICT");}
    private ResponseEntity<Error> error(HttpServletRequest r,int status,String code){return ResponseEntity.status(status).body(new Error(code,code,"Vui lòng tải lại lịch hoặc kiểm tra dữ liệu.",r.getAttribute("bridora.request_id")instanceof String id?id:UUID.randomUUID().toString(),List.of(),null));}
}
