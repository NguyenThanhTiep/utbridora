package vn.utbridora.dataflow.confirmation;
import jakarta.servlet.*;import jakarta.servlet.http.*;import java.io.*;import java.nio.charset.StandardCharsets;import java.time.*;import vn.utbridora.dataflow.ingestion.*;
/** Operation-specific bounded replayable request; ingestion streams are never wrapped. */
public final class ConfirmationBodyRequest extends HttpServletRequestWrapper {
 private final byte[] body;public final LocalDate week;public final java.util.UUID caseId;
 public ConfirmationBodyRequest(HttpServletRequest request)throws IOException{super(request);body=ImmutableRawStore.bounded(request.getInputStream(),2097152);var n=new IngestionJson().tree(body);caseId=ConfirmationContracts.id(n,"caseId");try{week=LocalDate.parse(ConfirmationContracts.string(n,"weekStart"));if(week.getDayOfWeek()!=DayOfWeek.MONDAY)throw IngestionFailure.schema();}catch(java.time.DateTimeException e){throw IngestionFailure.schema();}}
 @Override public ServletInputStream getInputStream(){var input=new ByteArrayInputStream(body);return new ServletInputStream(){public int read(){return input.read();}public boolean isFinished(){return input.available()==0;}public boolean isReady(){return true;}public void setReadListener(ReadListener listener){throw new UnsupportedOperationException("Synchronous bounded JSON only");}};}
 @Override public BufferedReader getReader(){return new BufferedReader(new InputStreamReader(getInputStream(),StandardCharsets.UTF_8));}
}
