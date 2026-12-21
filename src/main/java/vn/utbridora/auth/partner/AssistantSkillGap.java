package vn.utbridora.auth.partner;

import java.math.BigDecimal;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import static vn.utbridora.auth.partner.AssistantController.*;

/** Read-only projection of the canonical DemandModels skill criteria, never an eligibility decision. */
final class AssistantSkillGap {
    private static final int PAGE=100,MAX=1000;
    private static final String DEMANDS="""
        FROM demands d WHERE d.school_org_id=? AND d.term_id=? AND d.soft_deleted_at IS NULL
          AND EXISTS (SELECT 1 FROM cooperations c WHERE c.demand_id=d.id AND c.school_org_id=d.school_org_id
            AND c.enterprise_org_id=d.enterprise_org_id AND c.term_id=d.term_id AND c.state='APPROVED'
            AND c.published_at<=UTC_TIMESTAMP(6) AND UTC_TIMESTAMP(6)<c.closed_at)
        """;
    private record Ability(int level,BigDecimal years) {}
    private final JdbcTemplate jdbc;
    AssistantSkillGap(JdbcTemplate jdbc){this.jdbc=jdbc;}
    Answer answer(String actor,AssistantStatsAccess.Scope scope) {
        var profiles=jdbc.queryForList("SELECT skills_declared FROM student_profiles WHERE user_id=?",actor);
        boolean complete=profiles.size()==1 && Boolean.parseBoolean(String.valueOf(profiles.getFirst().get("skills_declared")));
        Map<String,Ability> own=new HashMap<>();
        for(var row:jdbc.queryForList("SELECT sps.skill_code,sps.level,sps.years_practice FROM student_profile_skills sps JOIN student_profiles sp ON sp.id=sps.profile_id WHERE sp.user_id=? ORDER BY sps.ordinal LIMIT 1001",actor)) {
            try {String code=code(row.get("skill_code"));int level=Integer.parseInt(String.valueOf(row.get("level")));BigDecimal years=new BigDecimal(String.valueOf(row.get("years_practice")));
                if(level<1||level>5||years.signum()<0||own.putIfAbsent(code,new Ability(level,years))!=null||own.size()>1000)complete=false;
            } catch(RuntimeException malformed){complete=false;}
        }
        Long total=jdbc.queryForObject("SELECT COUNT(*) "+DEMANDS,Long.class,scope.school(),scope.term());
        if(total==null||total<0)throw new IllegalStateException("Unknown demand total");
        Map<String,Integer> required=new HashMap<>(),preferred=new HashMap<>();Set<String> seen=new HashSet<>();int parsed=0,unreadable=0;
        for(int offset=0;offset<Math.min(total,MAX);offset+=PAGE) {
            var rows=jdbc.queryForList("SELECT d.id,d.data_json "+DEMANDS+" ORDER BY d.id LIMIT ? OFFSET ?",scope.school(),scope.term(),PAGE,offset);
            for(var row:rows) {
                try {
                    String id=String.valueOf(row.get("id"));if(!seen.add(id)){complete=false;continue;}
                    String raw=String.valueOf(row.get("data_json"));if(raw.length()>128_000)throw new IllegalArgumentException();
                    DemandInput data=DemandJson.read(raw,DemandInput.class);
                    if(!scope.school().equals(data.schoolOrgId())||!scope.term().equals(data.termId())||data.required()==null||data.required().skills()==null||data.preferred()==null)throw new IllegalArgumentException();
                    // Validate both collections before incorporating either; malformed input is never treated as a match.
                    validate(data.required().skills());validate(data.preferred());
                    compare(data.required().skills(),own,required);compare(data.preferred(),own,preferred);parsed++;
                }catch(RuntimeException malformed){complete=false;unreadable++;}
            }
            if(rows.size()<PAGE)break;
        }
        if(total>MAX||seen.size()!=total)complete=false;
        String notice=complete?"Đã đọc toàn bộ "+parsed+" nhu cầu trong phạm vi này.":"Dữ liệu chưa đầy đủ: đọc được "+parsed+"/"+total+" nhu cầu; "+unreadable+" bản ghi không đọc được hoặc không đúng cấu trúc. Hồ sơ kỹ năng có thể chưa được khai báo đầy đủ.";
        String reply=notice+"\nPhạm vi: "+scope.label()+".\n"
            +(total==0?"Chưa có nhu cầu thực tập đã duyệt và còn công bố trong kỳ để đối chiếu.":parsed==0?"Chưa đủ dữ liệu tiêu chí để nhận định kỹ năng cần bổ sung.":
                "• Kỹ năng bắt buộc cần bổ sung/kiểm chứng: "+summary(required)+"\n• Kỹ năng ưu tiên cần bổ sung/kiểm chứng: "+summary(preferred))
            +"\nChỉ đối chiếu mã, mức độ và số năm đã khai báo; không xác nhận năng lực từ tệp chưa đọc và không kết luận đạt toàn bộ nhu cầu. Hiển thị tối đa 5 kỹ năng mỗi nhóm.";
        return new Answer(reply,"local-db","LIVE_STATS_STUDENT_SKILLS",1,List.of(new Action("Hồ sơ năng lực","route","/ho-so/nang-luc")),List.of(),List.of(),new StatsCoverage(complete,(long)parsed,total,scope.label(),notice));
    }
    private static String code(Object value){if(!(value instanceof String s))throw new IllegalArgumentException();s=s.strip();if(s.isEmpty()||s.codePointCount(0,s.length())>64)throw new IllegalArgumentException();return s.toUpperCase(Locale.ROOT);}
    private static void validate(List<SkillCriterion> values){
        if(values.size()>1000)throw new IllegalArgumentException();Set<String> seen=new HashSet<>();
        for(var item:values)if(item==null||!seen.add(code(item.skillCode()))||item.minLevel()!=null&&(item.minLevel()<1||item.minLevel()>5)||item.minYearsPractice()!=null&&item.minYearsPractice().signum()<0)throw new IllegalArgumentException();
    }
    private static void compare(List<SkillCriterion> values,Map<String,Ability> own,Map<String,Integer> missing){
        for(var value:values){String code=code(value.skillCode());Ability ability=own.get(code);
            if(ability==null||value.minLevel()!=null&&ability.level()<value.minLevel()||value.minYearsPractice()!=null&&ability.years().compareTo(value.minYearsPractice())<0)missing.merge(code,1,Integer::sum);
        }
    }
    private static String summary(Map<String,Integer> values){return values.isEmpty()?"chưa phát hiện chênh lệch trong dữ liệu đã đọc":values.entrySet().stream().sorted(Map.Entry.<String,Integer>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey())).limit(5).map(e->e.getKey()+" ("+e.getValue()+" nhu cầu)").reduce((a,b)->a+", "+b).orElse("");}
}
