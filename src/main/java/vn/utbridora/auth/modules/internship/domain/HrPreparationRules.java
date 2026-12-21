package vn.utbridora.auth.modules.internship.domain;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.*;

/** Deterministic advice only; callers authorize and obtain current owner data. */
public final class HrPreparationRules {
    private HrPreparationRules() {}
    public record Milestone(String label,LocalDate date,String note) {}
    public static List<List<UUID>> partition(List<UUID> cases,int count) {
        if(cases==null || cases.isEmpty() || cases.size()>1000 || new HashSet<>(cases).size()!=cases.size()
            || cases.stream().anyMatch(Objects::isNull) || count<1 || count>cases.size()) throw new IllegalArgumentException("Invalid grouping selection");
        var sorted=cases.stream().sorted().toList();var result=new ArrayList<List<UUID>>();int offset=0;
        for(int i=0;i<count;i++){int size=sorted.size()/count+(i<sorted.size()%count?1:0);result.add(List.copyOf(sorted.subList(offset,offset+size)));offset+=size;}
        return List.copyOf(result);
    }
    public static List<Milestone> schedule(LocalDate start,LocalDate end) {
        if(start==null || end==null || end.isBefore(start)) return List.of();
        long days=ChronoUnit.DAYS.between(start,end)+1;if(days>3660)return List.of();
        var result=new ArrayList<Milestone>();
        result.add(new Milestone("Tiếp nhận và hướng dẫn dự kiến",start,"Tham khảo; không tạo sự kiện hoặc thông báo."));
        for(LocalDate friday=start.with(TemporalAdjusters.nextOrSame(DayOfWeek.FRIDAY));!friday.isAfter(end);friday=friday.plusWeeks(1))
            result.add(new Milestone("Nhắc chuẩn bị báo cáo dự kiến",friday,"Thứ Sáu chỉ nhắc; hạn chính thức giữ nguyên theo quy định báo cáo."));
        if(days>=14)result.add(new Milestone("Đánh giá giữa kỳ dự kiến",start.plusDays(Math.max(0,((days+6)/7+1)/2-1)*7),"Chưa có lịch xác nhận; HR/Mentor kiểm tra trước khi sử dụng."));
        result.add(new Milestone("Đánh giá cuối kỳ dự kiến",end,"Chỉ tham khảo; không đổi hạn chính thức."));
        result.sort(Comparator.comparing(Milestone::date).thenComparing(Milestone::label));return List.copyOf(result);
    }
    public record Load(String userId,int groups,int pending) {}
    public static List<String> mentors(List<Load> candidates,int count) {
        var loads=new HashMap<String,Integer>();candidates.forEach(c->loads.put(c.userId(),c.groups()+c.pending()));
        var result=new ArrayList<String>();
        for(int i=0;i<count;i++) {
            var chosen=candidates.stream().min(Comparator.comparingInt((Load c)->loads.get(c.userId())).thenComparing(Load::userId)).orElse(null);
            if(chosen==null)break;result.add(chosen.userId());loads.compute(chosen.userId(),(k,v)->v+1);
        }
        return List.copyOf(result);
    }
}
