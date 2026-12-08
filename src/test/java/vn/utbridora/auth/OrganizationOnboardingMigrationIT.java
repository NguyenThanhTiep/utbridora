package vn.utbridora.auth;

import java.sql.*;
import java.util.*;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import org.testcontainers.containers.MySQLContainer;

class OrganizationOnboardingMigrationIT {
    @Test void upgradeFrom45PreservesExistingIdentitiesInvitationsAndGrants() throws Exception {
        try(var mysql=new MySQLContainer<>("mysql:8.4").withPassword(UUID.randomUUID().toString())) {
            mysql.start();var conf=Flyway.configure().dataSource(mysql.getJdbcUrl(),mysql.getUsername(),mysql.getPassword());conf.target("45").load().migrate();
            String user=UUID.randomUUID().toString(),org=UUID.randomUUID().toString(),member=UUID.randomUUID().toString();
            try(var c=DriverManager.getConnection(mysql.getJdbcUrl(),mysql.getUsername(),mysql.getPassword());var s=c.createStatement()) {
                s.executeUpdate("INSERT INTO users(id,email,password_hash,display_name,status,security_version,created_at,updated_at) VALUES('"+user+"','upgrade@synthetic.test','synthetic-existing-hash','Existing','ACTIVE',7,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))");
                s.executeUpdate("INSERT INTO organizations(id,name,type,status,created_at) VALUES('"+org+"','Synthetic existing university','UNIVERSITY','VERIFIED',UTC_TIMESTAMP(6))");
                s.executeUpdate("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at) VALUES('"+member+"','"+user+"','"+org+"','SCHOOL_STAFF',true,UTC_TIMESTAMP(6))");
            }
            var flyway=Flyway.configure().dataSource(mysql.getJdbcUrl(),mysql.getUsername(),mysql.getPassword()).load();assertEquals(12,flyway.migrate().migrationsExecuted);flyway.validate();assertEquals("57",flyway.info().current().getVersion().getVersion());assertEquals(0,flyway.migrate().migrationsExecuted);
            try(var c=DriverManager.getConnection(mysql.getJdbcUrl(),mysql.getUsername(),mysql.getPassword());var s=c.createStatement()) {
                try(var r=s.executeQuery("SELECT password_hash,security_version,status FROM users WHERE id='"+user+"'")){assertTrue(r.next());assertEquals("synthetic-existing-hash",r.getString(1));assertEquals(7,r.getLong(2));assertEquals("ACTIVE",r.getString(3));}
                try(var r=s.executeQuery("SELECT active FROM memberships WHERE id='"+member+"'")){assertTrue(r.next());assertTrue(r.getBoolean(1));}
                try(var r=s.executeQuery("SELECT status,data_mode FROM organizations WHERE id='"+org+"'")){assertTrue(r.next());assertEquals("VERIFIED",r.getString(1));assertEquals("LEGACY",r.getString(2));}
                for(String table:List.of("org_email_proofs","organization_mandates","organization_applications"))try(var r=s.executeQuery("SELECT COUNT(*) FROM "+table)){r.next();assertEquals(0,r.getInt(1));}
            }
        }
    }
}
