package vn.utbridora.auth.screening;
import java.util.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.operations.OperationErrors.Error;
@RestControllerAdvice(assignableTypes={ScreeningController.class,ScreeningOptionsController.class,ScreeningAiController.class,ScreeningNextActionsController.class})
public class ScreeningErrors {
    @ExceptionHandler({IllegalArgumentException.class,org.springframework.http.converter.HttpMessageNotReadableException.class,org.springframework.web.bind.ServletRequestBindingException.class,org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class})
    public ResponseEntity<Error> invalid(Exception e,HttpServletRequest r){return error(r,400,"SCHEMA_VALIDATION");}
    @ExceptionHandler({org.springframework.dao.ConcurrencyFailureException.class,org.springframework.dao.DuplicateKeyException.class}) public ResponseEntity<Error> conflict(Exception e,HttpServletRequest r){return error(r,409,"VERSION_CONFLICT");}
    private ResponseEntity<Error> error(HttpServletRequest r,int status,String code){return ResponseEntity.status(status).cacheControl(org.springframework.http.CacheControl.noStore()).body(new Error(code,code,"Kiểm tra dữ liệu hoặc tải lại hồ sơ hiện tại.",r.getAttribute("bridora.request_id") instanceof String id?id:UUID.randomUUID().toString(),List.of(),null));}
}
