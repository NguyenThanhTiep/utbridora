package vn.utbridora.auth;
import java.util.*;import java.sql.*;import java.nio.file.*;
import org.junit.jupiter.api.Test;import org.flywaydb.core.Flyway;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.jdbc.datasource.DriverManagerDataSource;
import static org.junit.jupiter.api.Assertions.*;import static vn.utbridora.auth.operations.WorkflowValues.JSON;
/** Backup-based rollback into a new schema; never downgrade or clean the application/demo schema. */
class WorkspaceMigrationRollbackIT {
 @Test void migrate56Backup57Restore56AndUpgradeAgain()throws Exception{
  var db=EnterpriseProposalIT.MYSQL;var ds=new DriverManagerDataSource(db.getJdbcUrl(),db.getUsername(),db.getPassword());var jdbc=new JdbcTemplate(ds);
  Flyway.configure().dataSource(ds).locations("classpath:db/migration/base").target("56").load().migrate();jdbc.update("INSERT INTO core_locks(lock_name) VALUES('DAY6_ROLLBACK_SENTINEL')");
  var before=new LinkedHashMap<String,Object>();for(String table:jdbc.queryForList("SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE' ORDER BY table_name",String.class)){assertTrue(table.matches("[a-zA-Z0-9_]+"));before.put(table,jdbc.queryForMap("CHECKSUM TABLE `"+table+"`").get("Checksum"));}
  var backup=db.execInContainer("sh","-c","MYSQL_PWD=\"$MYSQL_ROOT_PASSWORD\" mysqldump -uroot --single-transaction --no-tablespaces --set-gtid-purged=OFF utbridora > /tmp/day6-before57.sql");assertEquals(0,backup.getExitCode());
  var upgrade=Flyway.configure().dataSource(ds).locations("classpath:db/migration/base").target("57").load();upgrade.migrate();upgrade.validate();assertEquals("57",upgrade.info().current().getVersion().toString());assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM core_locks WHERE lock_name='DAY6_ROLLBACK_SENTINEL'",Integer.class));
  assertEquals(0,db.execInContainer("mysql","-uroot","-p"+db.getPassword(),"-e","CREATE DATABASE day6_rollback; GRANT ALL ON day6_rollback.* TO 'test'@'%'").getExitCode());
  assertEquals(0,db.execInContainer("sh","-c","MYSQL_PWD=\"$MYSQL_ROOT_PASSWORD\" mysql -uroot day6_rollback < /tmp/day6-before57.sql").getExitCode());
  var restoredSource=new DriverManagerDataSource(db.getJdbcUrl().replace("/utbridora","/day6_rollback"),db.getUsername(),db.getPassword());var restored=new JdbcTemplate(restoredSource);
  for(var table:before.entrySet()){assertNotNull(table.getValue(),table.getKey());assertEquals(table.getValue(),restored.queryForMap("CHECKSUM TABLE `"+table.getKey()+"`").get("Checksum"),table.getKey());}
  var rolled=Flyway.configure().dataSource(restoredSource).locations("classpath:db/migration/base").target("56").load();rolled.validate();assertEquals("56",rolled.info().current().getVersion().toString());assertEquals(0,restored.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='freelance_deliveries'",Integer.class));
  var again=Flyway.configure().dataSource(restoredSource).locations("classpath:db/migration/base").target("57").load();again.migrate();again.validate();assertEquals("57",again.info().current().getVersion().toString());assertEquals(1,restored.queryForObject("SELECT COUNT(*) FROM core_locks WHERE lock_name='DAY6_ROLLBACK_SENTINEL'",Integer.class));
  var evidence=new LinkedHashMap<String,Object>();evidence.put("status","ISOLATED_BACKUP_ROLLBACK_V56_AND_REUPGRADE_V57_PASS");evidence.put("preUpgradeTableChecksums",before);evidence.put("dumpSha256",db.execInContainer("sha256sum","/tmp/day6-before57.sql").getStdout().trim().split(" ")[0]);evidence.put("restoredIntoNewSchema",true);evidence.put("productionOrDemoDatabaseAccess",false);Files.writeString(Path.of("target/day6-rollback-proof.json"),JSON.writeValueAsString(evidence));
 }
}
