package vn.utbridora.dataflow.reports;
import jakarta.servlet.http.HttpServletRequest;import java.util.*;
import org.springframework.http.ResponseEntity;import org.springframework.web.bind.annotation.*;
import vn.utbridora.dataflow.contract.DataflowErrorResponse;import vn.utbridora.dataflow.ingestion.IngestionFailure;

/** Operation 008's error envelope; domain denials must not fall through to the /error security dispatcher. */
@RestControllerAdvice(assignableTypes=ReportSyncController.class)
public final class ReportSyncErrors {
 @ExceptionHandler(IngestionFailure.class) ResponseEntity<DataflowErrorResponse> known(IngestionFailure failure,HttpServletRequest request){return response(failure.status(),failure.code(),failure.reason(),request);}
 @ExceptionHandler({RuntimeException.class,java.io.IOException.class}) ResponseEntity<DataflowErrorResponse> unavailable(Exception failure,HttpServletRequest request){return response(503,"DF_DEPENDENCY_UNAVAILABLE",null,request);}
 private ResponseEntity<DataflowErrorResponse> response(int status,String code,String reason,HttpServletRequest request){UUID correlation;try{correlation=UUID.fromString(request.getHeader("X-Correlation-Id"));}catch(RuntimeException invalid){correlation=UUID.randomUUID();}var response=ResponseEntity.status(status).header("Cache-Control","no-store").header("X-Correlation-Id",correlation.toString());if(status==401)response.header("WWW-Authenticate","Bearer");return response.body(new DataflowErrorResponse(new DataflowErrorResponse.ErrorDetails(code,"Report synchronization request could not be completed",DataflowErrorResponse.SourceSystem.DATAFLOW,reason,List.of(),correlation,status==503)));}
}
