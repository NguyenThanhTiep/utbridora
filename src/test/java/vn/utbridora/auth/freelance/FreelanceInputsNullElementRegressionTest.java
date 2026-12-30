package vn.utbridora.auth.freelance;

import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class FreelanceInputsNullElementRegressionTest {

    @Test
    void applyRejectsNullElementInSharedFieldsWith400InsteadOfNpe() {
        List<String> sharedFields = Arrays.asList("DISPLAY_NAME", null);
        OperationFailure err = assertThrows(OperationFailure.class,
            () -> new FreelanceInputs.Apply(1L, "Hello", sharedFields, List.of(), true));
        assertEquals(400, err.status);
        assertEquals("SCHEMA_VALIDATION", err.code);
    }
}
