package vn.utbridora.auth.modules.internship.ai;

import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import static org.junit.jupiter.api.Assertions.*;

/** Reuses the actual batch/ledger fixture. Synthetic authority; real isolated SQL commits. */
class MentorPhaseMysqlProof {
    TaskBatchMysqlProof fixture;
    @BeforeAll static void schema(){TaskBatchMysqlProof.schema();}
    @BeforeEach void setup(){fixture=new TaskBatchMysqlProof();fixture.prepare();}
    @Test void partialPhaseThenNextPhaseKeepsOnlyExplicitlyConfirmedTasksAcrossConnection(){
        String first=UUID.randomUUID().toString(),second=UUID.randomUUID().toString();
        var phaseOne=List.of(fixture.task("Phase one selected"));
        var receipt=fixture.run(first,phaseOne);fixture.counts(1,2);
        // Unselected and unconfirmed session drafts never enter the canonical command.
        assertEquals(receipt,fixture.run(first,phaseOne));fixture.counts(1,2);
        fixture.run(second,List.of(fixture.task("Phase two selected")));fixture.counts(2,4);
        var independent=vn.utbridora.auth.ai.G2bMysqlFixture.connect();
        assertEquals(List.of("Phase one selected","Phase two selected"),independent.queryForList("SELECT title FROM internship_tasks WHERE group_id=? ORDER BY title",String.class,fixture.group.toString()));
        assertEquals(0,independent.queryForObject("SELECT COUNT(*) FROM internship_tasks WHERE group_id=? AND title IN ('Unselected','Unconfirmed roadmap')",Integer.class,fixture.group.toString()));
    }
    @Test void phaseFailureLeavesEarlierCommittedPhaseIntact(){
        fixture.run(UUID.randomUUID().toString(),List.of(fixture.task("Earlier phase")));fixture.counts(1,2);
        fixture.effects.set(0);fixture.failSecond.set(true);
        assertThrows(IllegalStateException.class,()->fixture.run(UUID.randomUUID().toString(),List.of(fixture.task("Rollback one"),fixture.task("Rollback two"))));fixture.counts(1,2);
    }
    @ParameterizedTest @ValueSource(ints={29,30,31}) void actualRuntimeAndLedgerRespectCommitBoundary(int count){
        var tasks=java.util.stream.IntStream.range(0,count).mapToObj(i->fixture.task("Task "+i)).toList();
        if(count==31){assertThrows(IllegalArgumentException.class,()->fixture.run(UUID.randomUUID().toString(),tasks));fixture.counts(0,0);}
        else {assertEquals(count,fixture.run(UUID.randomUUID().toString(),tasks).tasks().size());fixture.counts(count,count+1);}
    }
}
