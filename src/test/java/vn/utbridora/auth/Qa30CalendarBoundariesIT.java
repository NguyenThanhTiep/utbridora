package vn.utbridora.auth;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import static org.junit.jupiter.api.Assertions.*;

@TestPropertySource(properties = "app.meetings.enabled=true")
class Qa30CalendarBoundariesIT extends Qa30Fixture {
    private final MeetingScheduleIT fixture = new MeetingScheduleIT();
    private Instant at;

    @BeforeEach void prepareCalendar() throws Exception {
        fixture.f = f;
        f.readyCase();
        fixture.hr = f.login(f.hr, f.hrGrant);
        fixture.group = f.group(fixture.hr, f.cohort(fixture.hr), List.of(f.placement));
        at = Instant.now().plusSeconds(10800).truncatedTo(ChronoUnit.SECONDS);
    }

    private String meeting(long from, long until) throws Exception {
        fixture.start = at.plusSeconds(from);
        fixture.end = at.plusSeconds(until);
        return fixture.make();
    }

    private String query(long from, long until, int limit) {
        return "/meetings?ownerType=GROUP&ownerId=" + fixture.group + "&from=" + at.plusSeconds(from)
            + "&until=" + at.plusSeconds(until) + "&limit=" + limit;
    }

    @Test void MC01_meetingEndingAtWindowStartIsOutside() throws Exception {
        meeting(-1800, 0);
        String overlap = meeting(-1200, 600);
        var page = expect(get(fixture.hr, query(0, 1800, 25), null), 200);
        assertEquals(List.of(overlap), values(page.get("content"), "id"));
    }

    @Test void MC02_meetingStartingAtWindowEndIsOutside() throws Exception {
        meeting(1800, 3600);
        String overlap = meeting(1200, 3000);
        var page = expect(get(fixture.hr, query(0, 1800, 25), null), 200);
        assertEquals(List.of(overlap), values(page.get("content"), "id"));
    }

    @Test void MC03_ninetyDayWindowIsInclusiveOnlyUpToExactLimit() throws Exception {
        var expected = meeting(600, 2400);
        long ninetyDays = 90L * 86400;
        assertEquals(List.of(expected), values(expect(get(fixture.hr, query(0, ninetyDays, 25), null), 200).get("content"), "id"));
        rejection(get(fixture.hr, query(0, ninetyDays + 1, 25), null), 400, "INVALID_PAGINATION");
    }

    @Test void MC04_equalStartsPaginateInIdOrderWithoutRepeat() throws Exception {
        var expected = List.of(meeting(0, 1800), meeting(0, 1800), meeting(0, 1800)).stream().sorted().toList();
        var url = query(-600, 2400, 2);
        var first = expect(get(fixture.hr, url, null), 200);
        assertEquals(expected.subList(0, 2), values(first.get("content"), "id"));
        var second = expect(get(fixture.hr, url + "&cursor=" + first.get("nextCursor").asString(), null), 200);
        assertEquals(List.of(expected.getLast()), values(second.get("content"), "id"));
        assertTrue(second.get("nextCursor").isNull());
    }

    @Test void MC05_organizeHeaderDiffersByViewerAndBothResponsesAreNoStore() throws Exception {
        var expected = meeting(0, 1800);
        var url = query(-600, 2400, 25);
        var owner = get(fixture.hr, url, null);
        var attendee = get(f.login(f.student, null), url, null);
        assertEquals(List.of(expected), values(expect(owner, 200).get("content"), "id"));
        assertEquals(List.of(expected), values(expect(attendee, 200).get("content"), "id"));
        assertEquals("true", owner.headers().firstValue("X-Meeting-Organize").orElseThrow());
        assertEquals("false", attendee.headers().firstValue("X-Meeting-Organize").orElseThrow());
        assertTrue(owner.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));
        assertTrue(attendee.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));
    }
}
