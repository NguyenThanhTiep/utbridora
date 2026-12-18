package db.migration.base;

import java.sql.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import java.util.zip.CRC32;
import org.flywaydb.core.api.migration.*;

/** Additive lifecycle foundation; inspect the old unnamed constraint before any DDL. */
public class V46__organization_onboarding extends BaseJavaMigration {
    public static final String DDL="onboarding/schema-v46.sql";
    @Override public Integer getChecksum() {var crc=new CRC32();crc.update(V40__converge_week4_file_and_grade_lineages.resource(DDL).getBytes(StandardCharsets.UTF_8));return (int)crc.getValue();}
    @Override public void migrate(Context context) throws Exception {
        var c=context.getConnection();var names=new ArrayList<String>();
        try(var s=c.prepareStatement("SELECT tc.CONSTRAINT_NAME,cc.CHECK_CLAUSE FROM information_schema.TABLE_CONSTRAINTS tc JOIN information_schema.CHECK_CONSTRAINTS cc ON cc.CONSTRAINT_SCHEMA=tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME=tc.CONSTRAINT_NAME WHERE tc.TABLE_SCHEMA=DATABASE() AND tc.TABLE_NAME='invitation_claims' AND tc.CONSTRAINT_TYPE='CHECK'");var r=s.executeQuery()) {
            while(r.next()) {
                String clause=normalize(r.getString(2));
                if(clause.contains("context_kindin(")) {
                    if(!clause.equals("(context_kindin('roster','mentor','legacy'))")) throw new SQLException("Unknown invitation context constraint definition: "+clause+"; no onboarding DDL applied");
                    names.add(r.getString(1));
                }
            }
        }
        if(names.size()!=1 || !names.getFirst().matches("[A-Za-z0-9_]+")) throw new SQLException("Unknown invitation claim lineage; no onboarding DDL applied");
        try(var s=c.createStatement();var r=s.executeQuery("SELECT GENERATION_EXPRESSION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='one_time_tokens' AND COLUMN_NAME='current_invitation_claim_id'")) {
            if(!r.next() || !normalize(r.getString(1)).replace("(","").replace(")","").equals("casewhenpurpose='invitation'andconsumed_atisnullandrevoked_atisnullthenclaim_idelsenullend")) throw new SQLException("Unknown invitation uniqueness expression; no onboarding DDL applied");
        }
        org.springframework.jdbc.datasource.init.ScriptUtils.executeSqlScript(c,new org.springframework.core.io.ClassPathResource(DDL));
        try(var s=c.createStatement()) {
            s.execute("ALTER TABLE invitation_claims DROP CHECK `"+names.getFirst()+"`, ADD CONSTRAINT ck_claim_context_v_org CHECK(context_kind IN ('ROSTER','MENTOR','LEGACY','ORG_REG','ORG_MEMBER')), ADD CONSTRAINT ck_claim_org_member CHECK(context_kind<>'ORG_MEMBER' OR org_invitation_id IS NOT NULL)");
            s.execute("ALTER TABLE one_time_tokens MODIFY COLUMN current_invitation_claim_id VARCHAR(36) GENERATED ALWAYS AS (CASE WHEN purpose IN ('INVITATION','ORG_EMAIL_VERIFY','ORG_MEMBER_INVITE') AND consumed_at IS NULL AND revoked_at IS NULL THEN claim_id ELSE NULL END) STORED");
        }
    }
    private static String normalize(String sql) {return sql.replace("`","").replace("\\'","'").replaceAll("(?i)_utf8mb4","").replaceAll("\\s+","").toLowerCase(Locale.ROOT);}
}
