package vn.utbridora.auth;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import vn.utbridora.auth.meetings.MeetingMediaWorker;
import static org.junit.jupiter.api.Assertions.*;

@Import(MeetingMediaIT.Config.class)
@TestPropertySource(properties = {
    "app.meetings.enabled=true", "app.collaboration.enabled=true", "app.meetings.media-enabled=true",
    "app.meetings.worker-enabled=false", "app.meetings.credential-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
})
class Qa30PresentationPinContextIT extends Qa30Fixture {
    @Autowired MeetingMediaIT.FakeMedia fake;
    @Autowired MeetingMediaWorker worker;
    private final MeetingMediaIT media = new MeetingMediaIT();

    @BeforeEach void prepareMediaFixture() throws Exception {
        media.c = new MeetingScheduleIT();
        media.c.f = f;
        media.f = f;
        media.worker = worker;
        f.readyCase();
        media.hr = media.c.hr = f.login(f.hr, f.hrGrant);
        media.student = f.login(f.student, null);
        media.c.group = f.group(media.hr, f.cohort(media.hr), List.of(f.placement));
        media.c.start = Instant.now().plusSeconds(120).truncatedTo(ChronoUnit.SECONDS);
        media.c.end = media.c.start.plusSeconds(1800);
        fake.reset();
        media.meeting = media.c.make();
    }

    private String joinedGuest() throws Exception {
        media.accept();
        media.open();
        var host = media.request(media.hr);
        expect(media.hr.call("POST", media.path("/join"), media.join(host), id(), true), 200);
        var guest = media.request(media.student);
        media.approve(guest);
        return expect(media.student.call("POST", media.path("/join"), media.join(guest), id(), true), 200)
            .get("participantIdentity").asString();
    }

    private String storedPin(String meeting) {
        return f.jdbc.queryForObject("SELECT presentation_pin_identity FROM workspace_meetings WHERE id=?", String.class, meeting);
    }

    private long schedule() {
        return f.jdbc.queryForObject("SELECT schedule_version FROM workspace_meetings WHERE id=?", Long.class, media.meeting);
    }

    private void pin(T3OperationsIT.Browser host, String guest, int expectedStatus) throws Exception {
        assertEquals(expectedStatus, host.call("PUT", media.path("/presentation-pin/" + guest), null, null, true).statusCode());
    }

    @Test void MP01_sameHostInAnotherSessionCannotSetPin() throws Exception {
        var guest = joinedGuest();
        T3OperationsIT.Browser unjoined = f.login(f.hr, f.hrGrant);
        pin(unjoined, guest, 404);
        assertNull(storedPin(media.meeting));
        pin(media.hr, guest, 204);
        assertEquals(guest, storedPin(media.meeting));
    }

    @Test void MP02_validIdentityFromDifferentRoomDoesNotReplacePin() throws Exception {
        var firstRoom = media.meeting;
        var first = joinedGuest();
        pin(media.hr, first, 204);
        media.meeting = media.c.make();
        var secondRoom = media.meeting;
        var second = joinedGuest();
        pin(media.hr, second, 204);
        media.meeting = firstRoom;
        pin(media.hr, second, 404);
        assertEquals(first, storedPin(firstRoom));
        assertEquals(second, storedPin(secondRoom));
    }

    @Test void MP03_onlyCurrentScheduleGenerationCanBePinned() throws Exception {
        var guest = joinedGuest();
        long generation = schedule();
        f.jdbc.update("UPDATE workspace_meeting_identities SET schedule_version=? WHERE identity_ref=?", generation - 1, guest);
        pin(media.hr, guest, 404);
        assertNull(storedPin(media.meeting));
        assertEquals(generation, schedule());
        f.jdbc.update("UPDATE workspace_meeting_identities SET schedule_version=? WHERE identity_ref=?", generation, guest);
        pin(media.hr, guest, 204);
        assertEquals(guest, storedPin(media.meeting));
    }

    @Test void MP04_sameHostRequiresJoinedSessionToClearPin() throws Exception {
        var guest = joinedGuest();
        pin(media.hr, guest, 204);
        var unjoined = f.login(f.hr, f.hrGrant);
        var path = media.path("/presentation-pin");
        assertEquals(404, unjoined.call("DELETE", path, null, null, true).statusCode());
        assertEquals(guest, storedPin(media.meeting));
        assertEquals(204, media.hr.call("DELETE", path, null, null, true).statusCode());
        assertNull(storedPin(media.meeting));
    }

    @Test void MP05_endedRoomRejectsPinWithoutChangingStoredValue() throws Exception {
        var guest = joinedGuest();
        expect(media.hr.call("POST", media.path("/end"), media.reason(), id(), true), 202);
        media.drain();
        assertEquals("ENDED", f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?", String.class, media.meeting));
        assertNull(storedPin(media.meeting));
        rejection(media.hr.call("PUT", media.path("/presentation-pin/" + guest), null, null, true), 409, "STATE_CONFLICT");
        assertNull(storedPin(media.meeting));
    }
}
