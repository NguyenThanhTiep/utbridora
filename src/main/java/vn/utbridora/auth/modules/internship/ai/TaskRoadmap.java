package vn.utbridora.auth.modules.internship.ai;

import java.time.*;
import java.util.*;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.ai.AiJsonContract;

/** Ephemeral planning values, never a persistence model or task writer. */
public final class TaskRoadmap {
    private TaskRoadmap() {}
    public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public record Request(String goal, String project, String skills, LocalDate startDate, int weeks, List<UUID> caseIds) {}
    public record Phase(String name, String goal, int fromWeek, int toWeek, String deliverable, String criteria) {}
    public record Framework(String name, String goal, List<Phase> phases) {}
    public record Window(LocalDate startDate, LocalDate endDate) {}
    public record Context(UUID groupId, Window window, List<AiTaskPlannerService.GroupMemberOption> members,
                          Map<UUID,Window> memberWindows,List<String> warnings) {}
    public record Response(UUID groupId, String mode, String modelUsed, String notice, Window window, Framework framework,String contextVersion) {
        public Response(UUID groupId,String mode,String modelUsed,String notice,Window window,Framework framework){this(groupId,mode,modelUsed,notice,window,framework,null);}
    }

    public static Window window(LocalDate start, int weeks, Window allowed) {
        if (start == null || weeks < 2 || weeks > 12 || allowed == null
                || allowed.startDate() == null || allowed.endDate() == null)
            throw new IllegalArgumentException("Lộ trình cần ngày bắt đầu và thời lượng từ 2 đến 12 tuần.");
        LocalDate end = start.plusDays(weeks * 7L - 1);
        if (start.isBefore(allowed.startDate()) || end.isAfter(allowed.endDate()))
            throw new IllegalArgumentException("Lộ trình phải nằm trong kỳ và thời gian thực tập của tất cả sinh viên đã chọn.");
        return new Window(start, end);
    }
    public static void phase(Window allowed, LocalDate start, LocalDate end) {
        if (start == null || end == null || end.isBefore(start) || start.isBefore(allowed.startDate())
                || end.isAfter(allowed.endDate()) || end.isAfter(start.plusDays(83)))
            throw new IllegalArgumentException("Khoảng ngày của giai đoạn không hợp lệ.");
    }
    public static boolean valid(JsonNode root, int weeks) {
        if (!AiJsonContract.only(root, Set.of("name", "goal", "phases"))
                || !AiJsonContract.text(root,"name",200) || !AiJsonContract.text(root,"goal",1000)
                || !root.path("phases").isArray() || root.path("phases").isEmpty()
                || root.path("phases").size() > weeks) return false;
        int next = 1;
        for (JsonNode p : root.path("phases")) {
            if (!AiJsonContract.only(p,Set.of("name","goal","fromWeek","toWeek","deliverable","criteria"))
                    || !AiJsonContract.text(p,"name",200) || !AiJsonContract.text(p,"goal",1000)
                    || !AiJsonContract.text(p,"deliverable",1000) || !AiJsonContract.text(p,"criteria",1000)
                    || !p.path("fromWeek").isIntegralNumber() || !p.path("toWeek").isIntegralNumber()
                    || p.path("fromWeek").asInt() != next || p.path("toWeek").asInt() < next
                    || p.path("toWeek").asInt() > weeks) return false;
            next = p.path("toWeek").asInt() + 1;
        }
        return next == weeks + 1;
    }
    public static Framework parse(JsonNode root) {
        var phases = new ArrayList<Phase>();
        for (JsonNode p : root.path("phases")) phases.add(new Phase(p.path("name").asString(),p.path("goal").asString(),
            p.path("fromWeek").asInt(),p.path("toWeek").asInt(),p.path("deliverable").asString(),p.path("criteria").asString()));
        return new Framework(root.path("name").asString(),root.path("goal").asString(),List.copyOf(phases));
    }
    public static Framework manual(int weeks) {
        var phases = new ArrayList<Phase>();
        for (int from=1; from<=weeks; from+=2) phases.add(new Phase("Giai đoạn " + (phases.size()+1),
            "Mentor bổ sung mục tiêu cụ thể",from,Math.min(from+1,weeks),"Mentor bổ sung sản phẩm cần nộp","Mentor bổ sung tiêu chí nghiệm thu"));
        return new Framework("Lộ trình đang soạn","Mentor đối chiếu mục tiêu đã nhập",List.copyOf(phases));
    }
}
