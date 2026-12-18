package vn.utbridora.auth.support;

import java.util.function.LongConsumer;
import java.util.function.Supplier;
import vn.utbridora.auth.operations.OperationFailure;

/** Disposable fixture commands only. Callers retain the same key and payload across attempts. */
public final class PreviewStartupRetry {
    private PreviewStartupRetry() {}

    public static <T> T run(String label, Supplier<T> command) {
        return run(label, command, millis -> {
            try { Thread.sleep(millis); }
            catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("Preview initialization interrupted", interrupted);
            }
        });
    }

    static <T> T run(String label, Supplier<T> command, LongConsumer pause) {
        for (int attempt = 1; ; attempt++) {
            try { return command.get(); }
            catch (OperationFailure failure) {
                boolean transientFailure = failure.status == 503 && "TRANSIENT_FAILURE".equals(failure.code)
                        || failure.status == 409 && "REQUEST_IN_PROGRESS".equals(failure.code);
                if (!transientFailure || attempt == 6) throw failure;
                System.out.println("Preview initialization retry: " + label + " code=" + failure.code + " attempt=" + attempt);
                pause.accept(100L << (attempt - 1));
            }
        }
    }
}
