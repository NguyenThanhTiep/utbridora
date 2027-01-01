package vn.utbridora.auth.dataflow;

import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class DataflowG6ReadCoordinatorTest {
    @Test void concurrentReadsDoNotOverlapAndReleaseAfterFailure() throws Exception {
        var active=new AtomicInteger();var maximum=new AtomicInteger();
        try(var executor=Executors.newFixedThreadPool(2)) {
            Callable<Integer> read=()->DataflowG6ReadCoordinator.read(()->{
                int count=active.incrementAndGet();maximum.accumulateAndGet(count,Math::max);
                try{Thread.sleep(40);return count;}catch(InterruptedException e){throw new IllegalStateException(e);}finally{active.decrementAndGet();}
            });
            var first=executor.submit(read);var second=executor.submit(read);
            assertEquals(1,first.get());assertEquals(1,second.get());assertEquals(1,maximum.get());
        }
        assertThrows(IllegalStateException.class,()->DataflowG6ReadCoordinator.read(()->{throw new IllegalStateException();}));
        assertEquals("released",DataflowG6ReadCoordinator.read(()->"released"));
    }
}
