package vn.utbridora.auth.dataflow;

import java.nio.file.*;
import java.time.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.*;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.modules.internship.application.WeeklyReportService;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import vn.utbridora.auth.operations.OperationLedger;

/** Explicit isolated-test opt-in using the existing G6 probe seam. Default DEV/demo has no probe bean. */
@Configuration(proxyBeanMethods=false)
@ConditionalOnProperty(name="g7.fault.tests.enabled",havingValue="true")
public class G7FaultProfile {
    @Bean @Primary ReportHandoffFacade g7FaultHandoffFacade(WeeklyReportUnitOfWork work,WeeklyReportService reports,
            WeeklyReportCommands commands,OperationLedger ledger,@Qualifier("week3Clock") Clock clock) throws Exception {
        Path folder=Path.of("/g7/faults");
        if(!folder.toRealPath().equals(folder)||!Files.readString(folder.resolve(".g7-owner")).equals(System.getenv("G7_OWNER_ID"))
            ||!Files.readString(folder.resolve(".g7-run")).equals(System.getenv("G7_RUN_ID")))throw new IllegalStateException("Owned explicit test control required");
        String allowedCase=Files.readString(folder.resolve("allowed-case")).trim();
        return new ReportHandoffFacade(work,reports,commands,ledger,clock,(point,prepared)->{
            if(point!=ReportHandoffFacade.ProbePoint.BEFORE_NATIVE_COMMIT||!allowedCase.equals(prepared.command().caseId().toString()))return;
            Path arm=folder.resolve("arm.json");if(!Files.isRegularFile(arm,LinkOption.NOFOLLOW_LINKS))return;
            try {
                if(Files.size(arm)>2048)throw new IllegalStateException("Bounded test input required");
                var node=JsonMapper.builder().build().readTree(Files.readAllBytes(arm));
                String command=prepared.command().commandId().toString();
                if(!node.path("ownerId").asString().equals(System.getenv("G7_OWNER_ID"))||!node.path("runId").asString().equals(System.getenv("G7_RUN_ID"))
                    ||!node.path("caseId").asString().equals(allowedCase)||!node.path("commandId").asString().equals(command))throw new IllegalStateException("Test command binding rejected");
                Files.writeString(folder.resolve("arrived"),command,StandardOpenOption.CREATE,StandardOpenOption.TRUNCATE_EXISTING);
                long deadline=System.nanoTime()+Duration.ofSeconds(20).toNanos();
                while(!Files.exists(folder.resolve(command+".release"))) {
                    if(System.nanoTime()>deadline)throw new IllegalStateException("Bounded test pause expired; transaction rolls back");
                    Thread.sleep(25);
                }
            } catch(Exception failure) {throw new IllegalStateException("G7 isolated fault probe failed; no secret details",failure);}
        });
    }
}
