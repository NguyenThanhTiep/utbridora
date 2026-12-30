package vn.utbridora.dataflow.ingestion;

import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicBoolean;

/** One bounded request at a time on the local ingestion transport. SQL still supplies cross-process correctness. */
public final class IngestionAdmission {
    private final Semaphore permits = new Semaphore(1);
    public Ticket enter() {
        if (!permits.tryAcquire()) throw new IngestionFailure(429, "DF_INPUT_LIMIT", "INGESTION_BUSY");
        return new Ticket();
    }
    public final class Ticket implements AutoCloseable {
        private final AtomicBoolean closed = new AtomicBoolean();
        @Override public void close() { if (closed.compareAndSet(false, true)) permits.release(); }
    }
}
