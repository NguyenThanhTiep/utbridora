package vn.utbridora.auth.operations;

import java.time.*;import java.util.*;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.ScopedLedgerReadAdapter.*;

/** CR-G6-001 unit contract only; real transaction/rollback proof is a separate SQL test. */
class ScopedLedgerJpaAdapterTest {
    @Test void differentNativeDatasourceIsRejectedBeforeAnyRead(){var jdbc=mock(JdbcTemplate.class);var tx=mock(JpaTransactionManager.class);when(jdbc.getDataSource()).thenReturn(mock(DataSource.class));when(tx.getDataSource()).thenReturn(mock(DataSource.class));assertThrows(IllegalArgumentException.class,()->new ScopedLedgerReadAdapter(jdbc,tx,r->null,(b,e)->null,Clock.systemUTC()));}
    @Test @SuppressWarnings({"rawtypes","unchecked"}) void jpaManagerKeepsTheOriginalFenceAndNoReservationWrite(){var jdbc=mock(JdbcTemplate.class);var tx=mock(JpaTransactionManager.class);var ds=mock(DataSource.class);when(jdbc.getDataSource()).thenReturn(ds);when(tx.getDataSource()).thenReturn(ds);when(tx.getTransaction(any())).thenReturn(new SimpleTransactionStatus());when(jdbc.queryForObject(contains("SELECT ENGINE"),eq(String.class))).thenReturn("InnoDB");when(jdbc.queryForObject("SELECT @@read_only + @@super_read_only",Integer.class)).thenReturn(0);when(jdbc.queryForObject("SELECT @@transaction_isolation",String.class)).thenReturn("REPEATABLE-READ");when(jdbc.queryForObject("SELECT @@SESSION.innodb_lock_wait_timeout",Integer.class)).thenReturn(50);when(jdbc.queryForList(contains("information_schema.STATISTICS"),eq(String.class))).thenReturn(List.of("actor_scope_key","operation_code","idempotency_key"));when(jdbc.query(contains("FOR UPDATE"),any(RowMapper.class),any(Object[].class))).thenReturn(List.of());Instant now=Instant.parse("2026-12-31T12:00:00Z");UUID caseId=UUID.randomUUID(),command=UUID.randomUUID();var binding=new Binding(UUID.randomUUID(),UUID.randomUUID(),caseId,LocalDate.of(2026,12,28),command,1,now.minusSeconds(1),now.plusSeconds(86399),Map.of("fixed","payload"));var reader=new ScopedLedgerReadAdapter(jdbc,tx,r->binding,(b,e)->new TargetProof(b.caseId(),b.weekStart(),b.commandId(),OperationLedger.payloadHash(b.canonicalPayload()),TargetState.NO_EFFECT,null),Clock.fixed(now,ZoneOffset.UTC));var result=reader.read(new Request(caseId,binding.weekStart(),command));assertEquals(Outcome.NOT_COMMITTED,result.outcome());verify(tx).getTransaction(argThat(d->d.getIsolationLevel()==TransactionDefinition.ISOLATION_REPEATABLE_READ&&d.getPropagationBehavior()==TransactionDefinition.PROPAGATION_REQUIRES_NEW));verify(tx).commit(any());verify(jdbc,never()).update(anyString(),any(Object[].class));}
}
