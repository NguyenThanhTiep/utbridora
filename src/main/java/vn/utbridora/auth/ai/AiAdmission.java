package vn.utbridora.auth.ai;

import java.time.Clock;
import java.util.*;

/** Single-backend admission control. Fixed UTC windows, bounded actor cardinality, no waiting queue. */
final class AiAdmission {
    private static final int MAX_ACTORS = 4096;
    private static final class Window {
        long minute = -1, day = -1, units;
        int minuteRequests, dayRequests;
        void refresh(long now) {
            if (minute != now / 60000) { minute = now / 60000; minuteRequests = 0; units = 0; }
            if (day != now / 86400000) { day = now / 86400000; dayRequests = 0; }
        }
    }
    record Ticket(String actor, String model, long minute, long units) {}
    private final Map<String, Window> actors = new HashMap<>(), models = new HashMap<>();
    private final Window project = new Window();
    private final AiConnectionSettings settings;
    private final Clock clock;
    AiAdmission(AiConnectionSettings settings, Clock clock) { this.settings = settings; this.clock = clock; }

    synchronized Ticket reserve(String actor, String model, long units) {
        if (!settings.budgetConfigured()) return null;
        long now = clock.millis();
        actors.values().removeIf(w -> w.minute != now / 60000);
        if (!actors.containsKey(actor) && actors.size() >= MAX_ACTORS) return null;
        Window user = actors.computeIfAbsent(actor, ignored -> new Window());
        Window candidate = models.computeIfAbsent(model, ignored -> new Window());
        user.refresh(now); project.refresh(now); candidate.refresh(now);
        if (user.minuteRequests >= settings.userRpm
                || !fits(project, settings.projectRpm, settings.projectRpd, settings.projectUnits, units)
                || !fits(candidate, settings.modelRpm, settings.modelRpd, settings.modelUnits, units)) return null;
        user.minuteRequests++;
        for (Window w : List.of(project, candidate)) { w.minuteRequests++; w.dayRequests++; w.units += units; }
        return new Ticket(actor, model, project.minute, units);
    }
    private boolean fits(Window w, int rpm, int rpd, long limit, long units) {
        return w.minuteRequests < rpm && w.dayRequests < rpd && units <= limit - w.units;
    }
    synchronized void reconcile(Ticket ticket, Long actualTotal) {
        // Failed/unknown usage keeps the reservation. Never pretend an unmeasured request cost zero.
        if (actualTotal == null || actualTotal <= ticket.units()) return;
        for (Window w : List.of(project, models.get(ticket.model()))) {
            if (w.minute == ticket.minute()) {
                long extra = actualTotal - ticket.units();
                w.units = w.units > Long.MAX_VALUE - extra ? Long.MAX_VALUE : w.units + extra;
            }
        }
    }
}
