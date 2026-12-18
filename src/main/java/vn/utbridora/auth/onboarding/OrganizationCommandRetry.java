package vn.utbridora.auth.onboarding;
import java.util.function.Supplier;
import org.springframework.dao.PessimisticLockingFailureException;
/** HTTP composition boundary, outside service transactions: retry the whole rolled-back command with its same key. */
public final class OrganizationCommandRetry {
    private OrganizationCommandRetry(){}
    public static <T>T run(Supplier<T> command){for(int attempt=0;attempt<3;attempt++)try{return command.get();}catch(PessimisticLockingFailureException conflict){if(attempt==2)throw new vn.utbridora.auth.operations.OperationFailure(503,"RETRYABLE_CONFLICT","Xung đột tạm thời. Hãy thử lại cùng thao tác.",1);}throw new IllegalStateException();}
}
