package vn.utbridora.auth.modules.cooperation.integration;

import java.sql.*;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.contracts.placement.*;

@Service
public class JdbcPlacementRead implements PlacementReadPort {
    private final JdbcTemplate jdbc;
    private final JsonMapper json=JsonMapper.builder().build();
    public JdbcPlacementRead(JdbcTemplate jdbc) {this.jdbc=jdbc;}
    private static final String INTAKE_WHERE=" WHERE p.school_org_id=? AND p.enterprise_org_id=? AND p.term_id=? AND p.state IN ('APPROVED','ACTIVE') AND p.approved_at IS NOT NULL";
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public IntakePage findIntakeCandidates(String school,String enterprise,String term,int page,int size) {
        if(page<0 || page>10000 || size<1 || size>100) throw new IllegalArgumentException("Invalid pagination");
        long total=jdbc.queryForObject("SELECT COUNT(*) FROM placements p"+INTAKE_WHERE,Long.class,school,enterprise,term);
        // Resolve the share only through the matching proposal AND cooperation, never a student's arbitrary share.
        var content=jdbc.query("SELECT p.*,pi.share_id FROM placements p LEFT JOIN proposal_batches pb ON pb.cooperation_id=p.cooperation_id LEFT JOIN proposal_items pi ON pi.batch_id=pb.id AND pi.id=p.proposal_item_id AND pi.student_user_id=p.student_user_id"+INTAKE_WHERE+" ORDER BY p.id LIMIT ? OFFSET ?",(r,n)->new IntakeCandidate(new PlacementView(r.getString("id"),
            r.getString("student_user_id"),r.getString("school_org_id"),r.getString("enterprise_org_id"),r.getString("term_id"),
            r.getString("demand_id"),r.getString("cooperation_id"),r.getString("proposal_item_id"),r.getString("state"),r.getLong("version"),
            instant(r,"effective_at"),r.getDate("start_date").toLocalDate(),r.getDate("end_date").toLocalDate(),
            instant(r,"approved_at"),instant(r,"cancelled_at"),instant(r,"completed_at"),r.getString("decision_ref")),r.getString("share_id")),school,enterprise,term,size,page*size);
        return new IntakePage(content,total);
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public Optional<PlacementView> readCurrentForGuard(String placement) {
        return jdbc.query("SELECT * FROM placements WHERE id=? FOR SHARE",(r,n)->new PlacementView(r.getString("id"),
            r.getString("student_user_id"),r.getString("school_org_id"),r.getString("enterprise_org_id"),r.getString("term_id"),
            r.getString("demand_id"),r.getString("cooperation_id"),r.getString("proposal_item_id"),r.getString("state"),r.getLong("version"),
            instant(r,"effective_at"),r.getDate("start_date").toLocalDate(),r.getDate("end_date").toLocalDate(),
            instant(r,"approved_at"),instant(r,"cancelled_at"),instant(r,"completed_at"),r.getString("decision_ref")),placement).stream().findFirst();
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public List<PlacementView> findCurrentForStudent(String student,String school,String enterprise,String term) {
        return jdbc.queryForList("SELECT id FROM placements WHERE student_user_id=? AND school_org_id=? AND enterprise_org_id=? AND term_id=? AND state IN ('APPROVED','ACTIVE') ORDER BY id",String.class,student,school,enterprise,term)
            .stream().map(this::readCurrentForGuard).flatMap(Optional::stream).filter(p->Set.of("APPROVED","ACTIVE").contains(p.state())).toList();
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public boolean hasApprovedRelationship(String school,String enterprise,String term) {
        if(!jdbc.queryForList("SELECT id FROM cooperations WHERE school_org_id=? AND enterprise_org_id=? AND term_id=? AND state='APPROVED' ORDER BY id FOR SHARE",String.class,school,enterprise,term).isEmpty()) return true;
        return !jdbc.queryForList("SELECT id FROM placements WHERE school_org_id=? AND enterprise_org_id=? AND term_id=? AND approved_at IS NOT NULL AND state IN ('APPROVED','ACTIVE','COMPLETED') ORDER BY id FOR SHARE",String.class,school,enterprise,term).isEmpty();
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public boolean authenticDelivery(TrustedEventContext context,PlacementLifecycleEvent event) {
        if(context==null || event==null || !context.producerModule().equals("T5")) return false;
        return jdbc.queryForList("SELECT payload_json FROM placement_outbox WHERE event_id=? AND delivery_operation_id=? AND placement_id=? AND aggregate_version=? AND event_type=?",
            String.class,event.eventId(),context.deliveryOperationId(),event.placementId(),event.aggregateVersion(),event.eventType())
            .stream().anyMatch(payload->event.equals(json.readValue(payload,PlacementLifecycleEvent.class)));
    }
    private static Instant instant(ResultSet r,String column) throws SQLException {
        java.time.LocalDateTime value=r.getObject(column,java.time.LocalDateTime.class);return value==null?null:value.toInstant(java.time.ZoneOffset.UTC);
    }
}
