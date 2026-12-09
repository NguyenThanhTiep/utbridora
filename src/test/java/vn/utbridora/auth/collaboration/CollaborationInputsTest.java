package vn.utbridora.auth.collaboration;

import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.collaboration.CollaborationInputs.*;
import vn.utbridora.auth.operations.OperationFailure;

class CollaborationInputsTest {
    @Test void unicodeLimitCountsCodepointsAndDoesNotTrimMeaningfulText(){
        var input=new MessageInput(UUID.randomUUID(),"😀".repeat(4000),List.of(),null,null,List.of());assertEquals(8000,input.text().length());
        assertThrows(OperationFailure.class,()->new MessageInput(UUID.randomUUID(),"😀".repeat(4001),List.of(),null,null,List.of()));
        assertEquals("  code  ",new MessageInput(UUID.randomUUID(),"  code  ",List.of(),null,null,List.of()).text());
    }
    @Test void noBlankMessageOrDuplicateMentions(){
        UUID user=UUID.randomUUID();assertThrows(OperationFailure.class,()->new MessageInput(UUID.randomUUID(),"\n  ",List.of(),null,null,List.of()));
        assertThrows(OperationFailure.class,()->new MessageInput(UUID.randomUUID(),"hello",List.of(),null,null,List.of(user,user)));
    }
    @Test void attachmentOnlyInputIsCanonicalAndLinksAreStrict(){
        var file=UUID.randomUUID();assertNull(new MessageInput(UUID.randomUUID(),"  ",List.of(file),null,null,List.of()).text());
        assertThrows(OperationFailure.class,()->new MessageInput(UUID.randomUUID(),null,List.of(file,file),null,null,List.of()));
        assertThrows(OperationFailure.class,()->new ResourceLink("UNKNOWN",UUID.randomUUID()));
        assertThrows(OperationFailure.class,()->new ResourceLink("TASK_ASSIGNMENT",null));
        var link=new ResourceLink("TASK_ASSIGNMENT",UUID.randomUUID());assertEquals(link,new MessageInput(UUID.randomUUID(),"hello",List.of(),link,null,List.of()).resourceRef());
    }
    @Test void strictJsonRejectsUnknownCoercionAndMalformedUuids(){
        String client=UUID.randomUUID().toString();String base="{\"clientMessageId\":\""+client+"\",\"text\":\"hi\",\"fileIds\":[],\"replyToMessageId\":null,\"mentionUserIds\":[]}";
        assertEquals("hi",CollaborationController.input(base,MessageInput.class).text());
        assertThrows(OperationFailure.class,()->CollaborationController.input(base.replace("\"hi\"","123"),MessageInput.class));
        assertThrows(OperationFailure.class,()->CollaborationController.input(base.replace(client,"1-1-1-1-1"),MessageInput.class));
        assertThrows(OperationFailure.class,()->CollaborationController.input(base.replace("\"text\":","\"extra\":true,\"text\":"),MessageInput.class));
    }
    @Test void cursorAndPreferenceVersionShapes(){
        assertThrows(OperationFailure.class,()->new ReadInput(-1L,0L));assertThrows(OperationFailure.class,()->new ReadInput(0L,null));
        assertThrows(OperationFailure.class,()->new PreferenceInput(0L,true,false,30));assertEquals(15,new PreferenceInput(0L,true,false,15).digestMinutes());
    }
}
