package vn.utbridora.auth.authorization;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Deny overlay, checked from current owner guards; never grants authority. */
@Component
public class EmergencyAuthority {
    private final JdbcTemplate jdbc;
    public EmergencyAuthority(JdbcTemplate jdbc){this.jdbc=jdbc;}
    public boolean denied(String user,String org,String mandate){
        return jdbc.queryForObject("SELECT COUNT(*) FROM network_emergency_restrictions WHERE restriction_state='ACTIVE' AND ((account_id=? AND ? IS NOT NULL) OR (organization_id=? AND ? IS NOT NULL) OR (mandate_id=? AND ? IS NOT NULL))",Long.class,user,user,org,org,mandate,mandate)>0;
    }
}
