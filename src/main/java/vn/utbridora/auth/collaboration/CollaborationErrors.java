package vn.utbridora.auth.collaboration;

import java.util.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.operations.OperationErrors.Error;

@RestControllerAdvice(assignableTypes={CollaborationController.class,CollaborationStreamController.class})
public class CollaborationErrors {
    @ExceptionHandler({IllegalArgumentException.class,org.springframework.http.converter.HttpMessageNotReadableException.class,org.springframework.web.bind.ServletRequestBindingException.class,org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class})
    public ResponseEntity<Error> invalid(Exception e,HttpServletRequest request){return response(request,400,"SCHEMA_VALIDATION");}
    @ExceptionHandler({org.springframework.dao.ConcurrencyFailureException.class,org.springframework.dao.DuplicateKeyException.class})
    public ResponseEntity<Error> conflict(Exception e,HttpServletRequest request){return response(request,409,"VERSION_CONFLICT");}
    private ResponseEntity<Error> response(HttpServletRequest request,int status,String code){String id=request.getAttribute("bridora.request_id")instanceof String s?s:UUID.randomUUID().toString();return ResponseEntity.status(status).contentType(org.springframework.http.MediaType.APPLICATION_JSON).body(new Error(code,code,"Vui lòng tải lại hoặc kiểm tra dữ liệu.",id,List.of(),null));}
}
