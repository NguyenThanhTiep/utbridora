package vn.utbridora.auth.partner;

import java.util.*;import org.springframework.beans.factory.annotation.Value;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.stereotype.Service;import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.onboarding.PartnerAuthority;
import static vn.utbridora.auth.partner.PartnerJson.*;

/** Current receiver readiness, independent of the mandate of the person who published. */
@Service public class ConnectionReadiness {
    private final JdbcTemplate jdbc;private final PartnerAuthority authority;
    @Value("${app.partner-network.enabled:false}")private boolean enabled;
    public ConnectionReadiness(JdbcTemplate j,PartnerAuthority a){jdbc=j;authority=a;}
    public boolean enabled(){return enabled;}
    @Transactional(propagation=Propagation.MANDATORY)public String state(String org,boolean preference){if(!enabled)return "UNAVAILABLE";if(!preference)return "PAUSED";return authority.receivers(org).isEmpty()?"PAUSED":"ACCEPTING";}
    @Transactional(propagation=Propagation.MANDATORY)public boolean published(String org){return jdbc.queryForObject("SELECT COUNT(*) FROM partner_profiles p JOIN partner_audience_release_sets s ON s.profile_id=p.id AND s.release_version=p.current_release_version AND s.publication_version=p.published_version JOIN partner_audience_release_entries e ON e.profile_id=s.profile_id AND e.release_version=s.release_version AND e.audience='VERIFIED_PARTNER' WHERE p.organization_id=? AND p.published_version IS NOT NULL",Long.class,org)>0;}
    @Transactional(propagation=Propagation.MANDATORY)public String current(String org){if(!enabled)return "UNAVAILABLE";authority.legal(org);if(!published(org))return "PAUSED";var rows=jdbc.queryForList("SELECT u.data_json FROM partner_profiles p JOIN partner_publications u ON u.profile_id=p.id AND u.version=p.published_version WHERE p.organization_id=?",org);return rows.isEmpty()?"PAUSED":state(org,stored(rows.getFirst().get("data_json")).get("acceptingConnections").asBoolean());}
}
