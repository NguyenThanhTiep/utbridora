package vn.utbridora.dataflow.persistence;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import static org.junit.jupiter.api.Assertions.*;

class G4ATestTargetTest {
    @TempDir Path temp;
    @ParameterizedTest @ValueSource(ints={8080,13308,13318,3306,0})
    void refusesEveryOtherPortBeforeMetadataOrSocket(int port){var calls=new AtomicInteger();assertThrows(IllegalArgumentException.class,()->new G4ATestTarget(temp,"127.0.0.1",port,UUID.randomUUID(),"true",t->calls.incrementAndGet()));assertEquals(0,calls.get());}
    @ParameterizedTest @ValueSource(strings={"localhost","0.0.0.0","::1","127.0.0.1,other"})
    void refusesOtherHostsBeforeMetadata(String host){assertThrows(IllegalArgumentException.class,()->new G4ATestTarget(temp,host,13328,UUID.randomUUID(),"true",t->fail("metadata")));}
    @ParameterizedTest @ValueSource(strings={"false","","TRUE"})
    void explicitOptInRequired(String flag){assertThrows(IllegalArgumentException.class,()->new G4ATestTarget(temp,"127.0.0.1",13328,UUID.randomUUID(),flag,t->fail("metadata")));}
    @Test void normalApplicationStillRejectsTestPortAndAcceptsOldPorts(){assertThrows(IllegalArgumentException.class,()->new DataflowDatabaseTarget("127.0.0.1",13328,DataflowDatabaseTarget.SCHEMA,UUID.randomUUID()));for(int port:List.of(13308,13318))assertEquals(port,new DataflowDatabaseTarget("127.0.0.1",port,DataflowDatabaseTarget.SCHEMA,UUID.randomUUID()).port());}
    @Test void absentProofStopsBeforeMetadata(){assertThrows(Exception.class,()->new G4ATestTarget(temp,"127.0.0.1",13328,UUID.randomUUID(),"true",t->fail("metadata")));}
    Path proof(UUID server,java.util.function.Consumer<tools.jackson.databind.node.ObjectNode> edit)throws Exception{
        Path root=temp.resolve("runtime/target/g4a-fix03-fixture");Files.createDirectories(root);var json=new vn.utbridora.dataflow.ingestion.IngestionJson();var node=json.mapper.createObjectNode();
        node.put("phase","G4A-FIX03").put("purpose","FRESH_G4A_INSTANCE").put("runId",root.getFileName().toString()).put("hostPort",13328).put("schema",G4ATestTarget.SCHEMA).put("serverUuid",server.toString()).put("image",G4ATestTarget.INDEX).put("containerId","a".repeat(64)).put("networkId","b".repeat(64)).put("owner",UUID.randomUUID().toString()).put("project","utb-dataflow-g4a-fix03-fixture").put("volume","utb-dataflow-g4a-fix03-fixture_db");edit.accept(node);Files.write(root.resolve("ownership-public.json"),json.bytes(node),StandardOpenOption.CREATE_NEW);return root;
    }
    @ParameterizedTest @ValueSource(strings={"phase","purpose","runId","schema","serverUuid","image","containerId","networkId","owner","project","volume"})
    void proofBindingFailsBeforeMetadataOrSocket(String field)throws Exception{var server=UUID.randomUUID();var root=proof(server,n->n.put(field,"wrong"));var calls=new AtomicInteger();assertThrows(Exception.class,()->new G4ATestTarget(root,"127.0.0.1",13328,server,"true",t->calls.incrementAndGet()));assertEquals(0,calls.get());}
    @Test void validProofStillRequiresIndependentMetadata()throws Exception{var server=UUID.randomUUID();var root=proof(server,n->{});assertThrows(IllegalStateException.class,()->new G4ATestTarget(root,"127.0.0.1",13328,server,"true",t->{throw new IllegalStateException("synthetic live metadata mismatch");}));}
    @ParameterizedTest @ValueSource(strings={"url","account","password","properties","connection-account"})
    void overridesFailBeforeSocketAndSecondMetadataRead(String mode)throws Exception{
        var server=UUID.randomUUID();var root=proof(server,n->{});var calls=new AtomicInteger();var target=new G4ATestTarget(root,"127.0.0.1",13328,server,"true",t->calls.incrementAndGet());
        var ds=(org.springframework.jdbc.datasource.DriverManagerDataSource)target.source("df_app","unit-only-value");
        switch(mode){case "url"->ds.setUrl(target.jdbcUrl()+"&sslMode=DISABLED");case "account"->ds.setUsername("root");case "password"->ds.setPassword("other-unit-value");case "properties"->{var p=new java.util.Properties();p.put("sslMode","DISABLED");ds.setConnectionProperties(p);}}
        assertThrows(java.sql.SQLException.class,()->{if(mode.equals("connection-account"))ds.getConnection("root","other-unit-value");else ds.getConnection();});assertEquals(1,calls.get());
    }
    @ParameterizedTest @ValueSource(strings={"uuid","schema","account","port","tls"})
    void handshakeMismatchClosesConnectionBeforeBusiness(String mismatch)throws Exception{
        var server=UUID.randomUUID();var root=proof(server,n->{});var target=new G4ATestTarget(root,"127.0.0.1",13328,server,"true",t->{});
        var c=org.mockito.Mockito.mock(java.sql.Connection.class);var identity=org.mockito.Mockito.mock(java.sql.PreparedStatement.class);var tls=org.mockito.Mockito.mock(java.sql.PreparedStatement.class);var row=org.mockito.Mockito.mock(java.sql.ResultSet.class);var cipher=org.mockito.Mockito.mock(java.sql.ResultSet.class);
        org.mockito.Mockito.when(c.prepareStatement(org.mockito.ArgumentMatchers.startsWith("SELECT"))).thenReturn(identity);org.mockito.Mockito.when(c.prepareStatement(org.mockito.ArgumentMatchers.startsWith("SHOW"))).thenReturn(tls);org.mockito.Mockito.when(identity.executeQuery()).thenReturn(row);org.mockito.Mockito.when(tls.executeQuery()).thenReturn(cipher);org.mockito.Mockito.when(row.next()).thenReturn(true);org.mockito.Mockito.when(cipher.next()).thenReturn(true);
        org.mockito.Mockito.when(row.getString(1)).thenReturn(mismatch.equals("uuid")?UUID.randomUUID().toString():server.toString());org.mockito.Mockito.when(row.getString(2)).thenReturn(mismatch.equals("schema")?"other":G4ATestTarget.SCHEMA);org.mockito.Mockito.when(row.getString(3)).thenReturn(mismatch.equals("account")?"other@%":"df_app@%");org.mockito.Mockito.when(row.getInt(4)).thenReturn(mismatch.equals("port")?3307:3306);org.mockito.Mockito.when(cipher.getString(2)).thenReturn(mismatch.equals("tls")?"":"TLS_TEST_ONLY");
        var ds=target.source("df_app","unit-only-value",properties->c);assertThrows(java.sql.SQLException.class,ds::getConnection);org.mockito.Mockito.verify(c).close();
    }
}
