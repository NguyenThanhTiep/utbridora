package vn.utbridora.auth.onboarding;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;
import vn.utbridora.auth.operations.OperationFailure;

class OrganizationJsonTest {
    @Test void rejectsDuplicateUnknownMissingAndTrailingFields() {
        for(String raw:new String[]{"{\"email\":\"a@b.test\",\"email\":\"c@b.test\"}","{\"email\":\"a@b.test\",\"role\":\"ADMIN\"}","{}","{\"email\":\"a@b.test\"} {}","{\"email\":true}","{\"email\":\"x\"}"})assertThrows(OperationFailure.class,()->input(raw,"RegisterInput"));
    }
    @Test void normalizesEmailAndRejectsVersionCoercion() {
        assertEquals("person@example.test",input("{\"email\":\" Person@Example.Test \"}","RegisterInput").get("email").asString());
        for(String v:new String[]{"0","-1","1.0","1e0","\"1\"","9007199254740992","true"})assertThrows(OperationFailure.class,()->input("{\"expectedVersion\":"+v+"}","VersionInput"));
        assertEquals(1,input("{\"expectedVersion\":1}","VersionInput").get("expectedVersion").asLong());
    }
    @Test void preservesPasswordAndTokenBytes() {
        String token="A".repeat(43),password="  SyntheticPassword123!  ";
        var in=input("{\"token\":\""+token+"\",\"displayName\":\"  Test Name  \",\"newPassword\":\""+password+"\"}","VerifyEmailInput");assertEquals(password,in.get("newPassword").asString());assertEquals("Test Name",in.get("displayName").asString());
    }
    @Test void tokenWhitespaceIsRejectedAsSchemaErrorRatherThanSilentlyTrimmed() {
        String body="{\"token\":\" "+"A".repeat(43)+"\",\"displayName\":null,\"newPassword\":null}";
        assertEquals(400,assertThrows(OperationFailure.class,()->input(body,"VerifyEmailInput")).status);
    }
}
