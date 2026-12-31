package vn.utbridora.dataflow.confirmation;
import org.springframework.web.bind.annotation.*;import org.springframework.http.ResponseEntity;import vn.utbridora.dataflow.contract.DataflowErrorResponse;import vn.utbridora.dataflow.ingestion.IngestionFailure;import jakarta.servlet.http.HttpServletRequest;import java.util.*;
@RestControllerAdvice(assignableTypes=ConfirmationController.class)
public final class ConfirmationErrors {
 @ExceptionHandler(IngestionFailure.class)ResponseEntity<DataflowErrorResponse> known(IngestionFailure e,HttpServletRequest r){return response(e.status(),e.code(),e.reason(),r);}
 @ExceptionHandler({org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class,org.springframework.web.bind.MissingServletRequestParameterException.class})ResponseEntity<DataflowErrorResponse> malformed(Exception e,HttpServletRequest r){return response(400,"DF_SCHEMA_INVALID",null,r);}
 @ExceptionHandler({RuntimeException.class,java.io.IOException.class})ResponseEntity<DataflowErrorResponse> dependency(Exception e,HttpServletRequest r){return response(503,"DF_DEPENDENCY_UNAVAILABLE",null,r);}
 private static ResponseEntity<DataflowErrorResponse> response(int status,String code,String reason,HttpServletRequest r){UUID c;try{c=UUID.fromString(r.getHeader("X-Correlation-Id"));}catch(RuntimeException e){c=UUID.randomUUID();}return ResponseEntity.status(status).header("Cache-Control","no-store").body(new DataflowErrorResponse(new DataflowErrorResponse.ErrorDetails(code,"Confirmation request could not be completed",DataflowErrorResponse.SourceSystem.DATAFLOW,reason,List.of(),c,status==503)));}
}
