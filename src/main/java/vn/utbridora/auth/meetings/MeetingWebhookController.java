package vn.utbridora.auth.meetings;
import java.nio.charset.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;
@RestController @ConditionalOnProperty(name="app.meetings.media-enabled",havingValue="true")
public class MeetingWebhookController {
    private final MeetingProvider provider;private final MeetingMediaWorker worker;
    public MeetingWebhookController(MeetingProvider provider,MeetingMediaWorker worker){this.provider=provider;this.worker=worker;}
    @PostMapping("/api/v1/integrations/livekit/webhooks") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void receive(HttpServletRequest request,@RequestHeader(value="Authorization",required=false)String authorization)throws java.io.IOException{
        if(authorization==null||authorization.length()>8192)throw failure(401,"PROVIDER_SIGNATURE_INVALID");
        byte[] bytes=request.getInputStream().readNBytes(1_048_577);if(bytes.length>1_048_576)throw failure(413,"PAYLOAD_TOO_LARGE");String raw;
        try{raw=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).decode(java.nio.ByteBuffer.wrap(bytes)).toString();}catch(CharacterCodingException e){throw failure(400,"SCHEMA_VALIDATION");}
        worker.webhook(provider.verify(raw,authorization));
    }
}
