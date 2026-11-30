package vn.utbridora.auth.partner;
import java.time.*;import java.util.*;import org.springframework.beans.factory.annotation.Qualifier;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.stereotype.Service;import org.springframework.transaction.annotation.*;
import static vn.utbridora.auth.operations.WorkflowValues.utc;
/** SQL filters only authorized publication metadata; full projections are hydrated for the selected page. */
@Service public class DirectoryCandidates {
    public record Candidate(String id,String name,String type){}
    private final JdbcTemplate jdbc;private final Clock clock;
    public DirectoryCandidates(JdbcTemplate j,@Qualifier("onboardingClock")Clock c){jdbc=j;clock=c;}
    private static final String FROM=" FROM partner_profiles p JOIN organizations o ON o.id=p.organization_id JOIN partner_publications u ON u.profile_id=p.id AND u.version=p.published_version JOIN partner_audience_release_sets s ON s.profile_id=p.id AND s.release_version=p.current_release_version AND s.publication_version=p.published_version JOIN partner_audience_release_entries e ON e.profile_id=s.profile_id AND e.release_version=s.release_version WHERE o.status='VERIFIED' AND e.audience=? AND JSON_CONTAINS(e.groups_json,JSON_QUOTE('CORE')) AND NOT EXISTS(SELECT 1 FROM network_emergency_restrictions restriction_row WHERE restriction_row.organization_id=o.id AND restriction_row.restriction_state='ACTIVE')";
    @Transactional(propagation=Propagation.MANDATORY)public List<Candidate> list(boolean early,Map<String,String> filters){StringBuilder where=new StringBuilder(FROM);var args=new ArrayList<Object>();args.add(early?PartnerProfiles.EARLY:PartnerProfiles.FULL);
        var selections=PartnerDirectoryFilters.from(filters);
        if(!selections.organizationTypes().isEmpty()){where.append(" AND o.type IN (").append(String.join(",",Collections.nCopies(selections.organizationTypes().size(),"?"))).append(")");args.addAll(selections.organizationTypes());}
        if(filters.containsKey("locationCode")){where.append(" AND EXISTS(SELECT 1 FROM JSON_TABLE(u.data_json,'$.locationCodes[*]' COLUMNS(code VARCHAR(64) PATH '$')) loc JOIN partner_reference_catalog ref ON ref.code=loc.code AND ref.kind='LOCATION' AND ref.active=true WHERE loc.code=? AND "+referenceScope(early)+")");args.add(filters.get("locationCode"));}
        if(!selections.sectors().isEmpty()){
            // Keep JSON_TABLE out of the correlated subquery: MySQL can mis-evaluate it on imported publications.
            where.append(" AND EXISTS(SELECT 1 FROM partner_reference_catalog ref WHERE ref.kind IN ('SECTOR','MAJOR_MAPPING') AND ref.active=true AND (");
            where.append(String.join(" OR ",Collections.nCopies(selections.sectors().size(),"(ref.namespace=? AND ref.code=?)")));
            where.append(") AND ").append(referenceScope(early)).append(" AND JSON_CONTAINS(u.data_json,JSON_OBJECT('namespace',ref.namespace,'code',ref.code),'$.sectorRefs'))");
            for(var sector:selections.sectors()){args.add(sector.namespace());args.add(sector.code());}
        }
        if(filters.containsKey("fromDate")||filters.containsKey("toDate")){where.append(" AND EXISTS(SELECT 1 FROM JSON_TABLE(u.data_json,'$.periods[*]' COLUMNS(start_date VARCHAR(10) PATH '$.startDate',end_date VARCHAR(10) PATH '$.endDate')) period WHERE period.end_date>=? AND period.start_date<=?)");args.add(filters.getOrDefault("fromDate","0001-01-01"));args.add(filters.getOrDefault("toDate","9999-12-31"));}
        if(filters.containsKey("acceptingConnections")){if(filters.get("acceptingConnections").equals("false"))where.append(" AND NOT ");else where.append(" AND ");where.append("(JSON_EXTRACT(u.data_json,'$.acceptingConnections')=true AND "+vn.utbridora.auth.onboarding.PartnerAuthority.receiverPredicate()+")");args.add(utc(clock.instant()));args.add(utc(clock.instant()));}
        return jdbc.query("SELECT o.id,o.name,o.type"+where,(r,n)->new Candidate(r.getString(1),java.text.Normalizer.normalize(r.getString(2),java.text.Normalizer.Form.NFC),r.getString(3)),args.toArray()).stream().filter(v->!filters.containsKey("name")||v.name().toLowerCase(Locale.ROOT).contains(filters.get("name").toLowerCase(Locale.ROOT))).sorted(Comparator.comparing(Candidate::name).thenComparing(Candidate::id)).toList();}
    private static String referenceScope(boolean early){return early?"ref.organization_id IS NULL AND ref.early_allowed=true":"(ref.organization_id IS NULL OR ref.organization_id=o.id)";}
    @Transactional(propagation=Propagation.MANDATORY)public boolean any(boolean early){return jdbc.queryForObject("SELECT EXISTS(SELECT 1"+FROM+" LIMIT 1)",Boolean.class,early?PartnerProfiles.EARLY:PartnerProfiles.FULL);}
}
