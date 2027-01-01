package vn.utbridora.auth.dataflow;

import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Serializes G6 uses of the legacy single-slot WORK_PREVIEW proof, never a database transaction. */
public final class DataflowG6ReadCoordinator {
    private DataflowG6ReadCoordinator() {}
    private static final ReentrantLock READ = new ReentrantLock(true);
    public static <T> T read(Supplier<T> action) {
        boolean held=false;
        try {
            held=READ.tryLock(2,TimeUnit.SECONDS);
            if(!held)throw failure(503,"DF_G6_READ_BUSY");
            return action.get();
        } catch(InterruptedException interrupted) {
            Thread.currentThread().interrupt();throw failure(503,"DF_G6_READ_BUSY");
        } finally {if(held)READ.unlock();}
    }
}
