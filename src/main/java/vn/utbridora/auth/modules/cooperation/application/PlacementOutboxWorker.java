package vn.utbridora.auth.modules.cooperation.application;

import java.sql.Timestamp;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.*;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.contracts.placement.*;
import vn.utbridora.auth.modules.internship.integration.PlacementLifecycleConsumer;

/** At-least-once internal delivery. Consumer commit precedes ACK; crash replay is deduplicated. */
@Component
@EnableScheduling
@ConditionalOnProperty(name="app.t5.placement-delivery.enabled",havingValue="true",matchIfMissing=true)
public class PlacementOutboxWorker {
    private static final Logger log = LoggerFactory.getLogger(PlacementOutboxWorker.class);
    private static final int[] RETRY_DELAYS={1,5,30,300,1800};
    private final JdbcTemplate jdbc;private final PlacementLifecycleConsumer consumer;
    private final JsonMapper json=JsonMapper.builder()
        .enable(tools.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,
            tools.jackson.databind.DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
        .disable(tools.jackson.databind.DeserializationFeature.ACCEPT_FLOAT_AS_INT)
        .disable(tools.jackson.databind.MapperFeature.ALLOW_COERCION_OF_SCALARS).build();
    public PlacementOutboxWorker(JdbcTemplate jdbc,PlacementLifecycleConsumer consumer) {this.jdbc=jdbc;this.consumer=consumer;}
    @Scheduled(fixedDelayString="${app.t5.placement-delivery.delay-ms:5000}",initialDelay=5000)
    public void deliverPending() {
        for(var row:jdbc.queryForList("SELECT event_id,delivery_operation_id,placement_id,event_type,payload_json,attempt_count FROM placement_outbox WHERE state='PENDING' AND next_attempt_at<=UTC_TIMESTAMP(6) ORDER BY next_attempt_at,event_id LIMIT 25")) {
            String id=(String)row.get("event_id");int retries=((Number)row.get("attempt_count")).intValue();
            EventConsumeResult result;
            try {
                var event=json.readValue((String)row.get("payload_json"),PlacementLifecycleEvent.class);
                if(event==null || !id.equals(event.eventId())) throw new IllegalArgumentException("Invalid delivery identity");
                result=consumer.consume(new TrustedEventContext("T5",(String)row.get("delivery_operation_id"),event.traceId()),event);
                // A mismatched/uncommitted ACK must not discard the producer's pending delivery.
                if(result==null || !id.equals(result.eventId()) || result.outcome().startsWith("ACK_") && result.appliedAggregateVersion()==null)
                    result=new EventConsumeResult(id,"RETRY",null,"SOURCE_UNAVAILABLE",1);
            } catch(tools.jackson.core.JacksonException | IllegalArgumentException invalid) {result=new EventConsumeResult(id,"REJECT",null,"INVALID_SCHEMA",null);}
            catch(RuntimeException unavailable) {result=new EventConsumeResult(id,"RETRY",null,"SOURCE_UNAVAILABLE",1);}
            if(result.outcome().startsWith("ACK_")) jdbc.update("UPDATE placement_outbox SET state='DONE',last_reason=? WHERE event_id=? AND state='PENDING'",result.reasonCode(),id);
            else if(result.outcome().equals("REJECT") || retries>=RETRY_DELAYS.length) {
                int updated = jdbc.update("UPDATE placement_outbox SET state='DLQ',last_reason=? WHERE event_id=? AND state='PENDING'",result.reasonCode(),id);
                if (updated > 0) log.warn("Placement delivery moved to DLQ: placementId={}, eventId={}, type={}, retries={}, reason={}",
                    row.get("placement_id"), id, row.get("event_type"), retries, result.reasonCode());
            }
            else jdbc.update("UPDATE placement_outbox SET attempt_count=attempt_count+1,next_attempt_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL ? SECOND),last_reason=? WHERE event_id=? AND state='PENDING' AND attempt_count=?",
                RETRY_DELAYS[retries],result.reasonCode(),id,retries);
        }
    }
}
