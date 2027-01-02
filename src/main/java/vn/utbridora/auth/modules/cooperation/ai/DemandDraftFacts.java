package vn.utbridora.auth.modules.cooperation.ai;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.SkillCriterion;
import static vn.utbridora.auth.modules.cooperation.ai.DemandDraftModels.*;

/** Conservative extraction, independent of provider output. Uncertain values are never filled. */
public final class DemandDraftFacts {
    private DemandDraftFacts() {}
    private static final int FLAGS=Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE;
    private static Pattern p(String s) {return Pattern.compile(s,FLAGS);}
    public static Response extract(String text,DemandDraftAccess.Snapshot catalog) {
        var fields=new LinkedHashMap<String,String>(); var conflicts=new ArrayList<String>(); var notices=new ArrayList<String>();
        var intent=DemandDraftText.intent(text);var parts=DemandDraftText.split(text);text=parts.clean();fields.put("description",parts.description());
        var position=p("thực tập\\s+(?:vị trí\\s+)?(.+?)(?=\\s+(?:trong|tại|với|yêu cầu|ưu tiên)|[,;\\n]|$)").matcher(text);
        fields.put("title",position.find() && position.group(1).length()<=180 ? "Thực tập "+position.group(1).strip() : "Nhu cầu thực tập");
        Integer quantity=number(text,"(\\d+(?:\\s*(?:hoặc|hay|đến|[-–/])\\s*\\d+)*)\\s*(?:bạn\\s+)?(?:sinh\\s*viên|sv\\b)","Số lượng",conflicts);
        if(quantity!=null && quantity>=1 && quantity<=5000) fields.put("quantity",quantity.toString());
        else if(quantity!=null) conflicts.add("Số lượng phải từ 1 đến 5.000; hãy chọn lại.");
        Integer weeks=number(text,"(\\d+(?:\\s*(?:hoặc|hay|đến|[-–/])\\s*\\d+)*)\\s*tuần\\b","Thời lượng",conflicts);
        if(weeks!=null) notices.add("Thời lượng "+weeks+" tuần được giữ trong mô tả; cần chọn ngày bắt đầu và kết thúc rõ ràng.");
        var locations=p("tại\\s+(.+?)(?=,\\s*(?:yêu cầu|ưu tiên|hỗ trợ|quyền lợi|trong)|\\s+từ\\s+(?:ngày\\s+)?\\d|\\.\\s*(?:$|\\n)|[;\\n]|$)").matcher(text);
        var locationValues=new LinkedHashSet<String>(); while(locations.find()) locationValues.add(locations.group(1).strip().replaceFirst("[.]$",""));
        if(locationValues.size()==1 && !p("\\b(?:hoặc|hay)\\b").matcher(locationValues.iterator().next()).find()) fields.put("location",locationValues.iterator().next());
        else if(!locationValues.isEmpty()) conflicts.add("Địa điểm có nhiều lựa chọn: "+String.join(" / ",locationValues)+". Hãy chọn địa điểm.");
        var money=p("(\\d[\\d.,]*)\\s*(triệu|nghìn|ngàn|vnđ|vnd|đồng)(?:\\s*(?:đồng|vnđ|vnd))?\\s*(?:mỗi\\s*tháng|/\\s*tháng|một\\s*tháng)").matcher(text);
        var amounts=new LinkedHashSet<BigDecimal>(); var benefits=new ArrayList<String>();
        while(money.find()) {try {
            String n=money.group(1); if(n.matches("\\d{1,3}(?:\\.\\d{3})+")) n=n.replace(".",""); else n=n.replace(",",".");
            BigDecimal value=new BigDecimal(n);String unit=fold(money.group(2));
            value=value.multiply(unit.equals("trieu")?new BigDecimal("1000000"):Set.of("nghin","ngan").contains(unit)?new BigDecimal("1000"):BigDecimal.ONE).stripTrailingZeros();
            if(value.signum()>=0) {amounts.add(value);benefits.add(money.group());}
        } catch(NumberFormatException ignored) {conflicts.add("Mức hỗ trợ chưa rõ; hãy nhập lại.");} }
        boolean alternativeMoney=p("\\d[\\d.,]*\\s*(?:(?:triệu|nghìn|ngàn|vnd|đồng)(?:\\s*đồng)?\\s*)?(?:hoặc|hay|đến|[-–])\\s*\\d[\\d.,]*\\s*(?:triệu|nghìn|ngàn|vnd|đồng)").matcher(text).find();
        BigDecimal amount=amounts.size()==1&&!alternativeMoney?amounts.iterator().next():null;
        if(amount!=null) {
            String benefit=benefits.getFirst();var clause=p("(?:hỗ trợ|quyền lợi|phụ cấp|lương)\\s+[^;\\n]+").matcher(text);
            while(clause.find()) if(clause.group().contains(benefit)) {benefit=clause.group();break;}
            var display=java.text.NumberFormat.getNumberInstance(Locale.forLanguageTag("vi-VN"));display.setMaximumFractionDigits(Math.max(0,amount.scale()));
            fields.put("benefits",display.format(amount)+" VND/tháng");
        } else if(amounts.size()>1||alternativeMoney) conflicts.add("Mức hỗ trợ có nhiều giá trị; hãy chọn số tiền trước khi áp dụng.");
        if(!parts.benefits().isBlank())fields.put("benefits",parts.benefits().replaceAll("(?i)đồng\\s*/\\s*tháng","VNĐ/tháng"));
        else {
            var benefitClause=p("(?:không hỗ trợ|hỗ trợ|phụ cấp|lương)[^;\\n]+").matcher(text);
            while(benefitClause.find()){
                String clause=benefitClause.group();
                if(!p("(?:triệu|đồng|vnd|vnđ|thỏa thuận|không hỗ trợ|ăn trưa|gửi xe)").matcher(clause).find())continue;
                if(amount!=null){var display=java.text.NumberFormat.getNumberInstance(Locale.forLanguageTag("vi-VN"));display.setMaximumFractionDigits(Math.max(0,amount.scale()));clause=money.reset(clause).replaceAll(display.format(amount)+" VND/tháng");}
                fields.put("benefits",clause);break;
            }
        }
        var providedDates=DemandDraftDates.extract(text,fields,conflicts,notices);
        for(String dateField:List.of("startDate","endDate"))if(fields.containsKey(dateField)){
            LocalDate d=LocalDate.parse(fields.get(dateField));
            if(catalog.termStart()!=null&&d.isBefore(catalog.termStart())||catalog.termEnd()!=null&&d.isAfter(catalog.termEnd())){fields.remove(dateField);conflicts.add((dateField.equals("startDate")?"Ngày bắt đầu":"Ngày kết thúc")+" nằm ngoài kỳ thực tập đang chọn; hãy kiểm tra lại.");}
        }
        if(fields.containsKey("startDate") && fields.containsKey("endDate") && fields.get("startDate").compareTo(fields.get("endDate"))>0) {
            fields.remove("startDate"); fields.remove("endDate");conflicts.add("Khoảng thời gian ngược; hãy chọn ngày bắt đầu và kết thúc.");
        }
        // A date without a stated time is not silently converted into an application deadline.
        if(providedDates.contains("deadline")&&!fields.containsKey("deadline"))notices.add("Đã tìm thấy thông tin hạn tuyển; kiểm tra ngày và giờ trước khi áp dụng.");
        String folded=fold(text).replaceAll("(?<=\\d),(?=\\d)","."); var required=new LinkedHashMap<String,SkillCriterion>(); var preferred=new LinkedHashMap<String,SkillCriterion>();
        var names=new HashMap<String,Set<String>>();for(var s:catalog.skills()) names.computeIfAbsent(fold(s.name()),k->new HashSet<>()).add(s.code());
        for(var s:catalog.skills()) {
            var mentions=p("(?<![\\p{L}\\p{N}_])(?:"+Pattern.quote(fold(s.name()))+"|"+Pattern.quote(fold(s.code()))+")(?![\\p{L}\\p{N}_])").matcher(folded);
            while(mentions.find()) {
                int from=0,to=folded.length();for(char delimiter:new char[]{',',';','\n'}) {
                    from=Math.max(from,folded.lastIndexOf(delimiter,mentions.start())+1);int next=folded.indexOf(delimiter,mentions.end());if(next>=0)to=Math.min(to,next);
                }
                if(p("\\b(?:hoac|hay)\\b").matcher(folded.substring(from,to)).find()) {conflicts.add("Kỹ năng có nhiều lựa chọn; hãy xác nhận kỹ năng bắt buộc/ưu tiên trong danh mục.");continue;}
                if(names.get(fold(s.name())).size()>1&&!mentions.group().equals(fold(s.code()))) {conflicts.add("Kỹ năng "+s.name()+" trùng tên trong danh mục; chọn thủ công.");continue;}
                int section=0;var heading=p("(?m)^[^\\n:]{1,70}:").matcher(folded.substring(0,mentions.start()));while(heading.find())section=heading.start();
                String before=folded.substring(section,mentions.start());
                int optional=lastMarker(before,"uu tien|co loi the neu biet"), mandatory=lastMarker(before,"yeu cau(?: biet| bat buoc)?|bat buoc(?: co)?|can co|phai co kinh nghiem|thanh thao");
                String clause=folded.substring(from,to);
                if(p("\\bkhong (?:yeu cau|uu tien|can|su dung|can co|phai|biet)\\b").matcher(clause).find()){
                    notices.add("Không tự chọn kỹ năng "+s.name()+" từ câu phủ định; kiểm tra trên biểu mẫu nếu cần.");continue;
                }
                if(clause.contains("khong bat buoc")){
                    if(clause.contains("nhung duoc uu tien"))optional=before.length();
                    else {conflicts.add("Kỹ năng "+s.name()+" có thông tin phủ định hoặc mâu thuẫn; hãy xác nhận nhóm.");required.remove(s.code());preferred.remove(s.code());continue;}
                }
                if(optional<0&&mandatory<0&&clause.contains("co kinh nghiem la mot loi the"))optional=0;
                if(optional<0 && mandatory<0) {notices.add("Chưa xác định nhóm bắt buộc/ưu tiên cho "+s.name()+"; chọn thủ công nếu cần.");continue;}
                var qualifier=p("^\\s*,\\s*(?:toi thieu|it nhat|co it nhat)\\s+\\d+(?:[.,]\\d+)?\\s*(?:nam|thang)(?:\\s+kinh nghiem)?").matcher(folded.substring(to));
                if(qualifier.find())to+=qualifier.end();
                String tail=folded.substring(mentions.end(),to);int boundary=tail.length();
                for(var other:catalog.skills())if(!other.code().equals(s.code())){var next=p("(?<![\\p{L}\\p{N}])"+Pattern.quote(fold(other.name()))+"(?![\\p{L}\\p{N}])").matcher(tail);if(next.find())boundary=Math.min(boundary,next.start());}
                tail=tail.substring(0,boundary);
                Integer level=null;BigDecimal years=null;
                var levels=p("(?:cap do(?: toi thieu)?|toi thieu)\\s*(\\d+)(?:\\s*/\\s*5)?").matcher(tail);
                if(levels.find()){int n=Integer.parseInt(levels.group(1));if(n>=1&&n<=5)level=n;else conflicts.add("Cấp độ "+s.name()+" phải từ 1 đến 5; nhập lại thủ công.");}
                var experience=p("(?:it nhat\\s+|toi thieu\\s+)?(\\d+(?:[.,]\\d+)?)\\s*(nam|thang)(?:\\s+kinh nghiem)?").matcher(tail);
                if(experience.find())try{var duration=new BigDecimal(experience.group(1).replace(',','.'));years=experience.group(2).equals("thang")?duration.divide(new BigDecimal("12")).stripTrailingZeros():duration;}catch(ArithmeticException|NumberFormatException ignored){years=null;notices.add("Chưa quy đổi được chính xác số năm cho "+s.name()+"; hãy chọn thủ công.");}
                (optional>mandatory?preferred:required).put(s.code(),new SkillCriterion(s.code(),level,years));
            }
        }
        var overlap=new HashSet<>(required.keySet());overlap.retainAll(preferred.keySet());
        for(String code:overlap) {required.remove(code);preferred.remove(code);conflicts.add("Kỹ năng "+code+" được nêu ở cả hai nhóm; hãy chọn nhóm.");}
        var majors=new ArrayList<String>();
        var majorNames=new HashMap<String,Long>();for(var major:catalog.majors())majorNames.merge(fold(major.name()),1L,Long::sum);
        var majorSection=p("(?:nganh(?: hoc)?(?: ap dung)?\\s*:?\\s+)([^\\n]+(?:\\n[\\t ]*[-•][^\\n]+)*)").matcher(folded);
        while(majorSection.find()){
            String section=majorSection.group(1);if(section.contains("khong gioi han"))continue;
            for(var major:catalog.majors())if(p("(?<![\\p{L}\\p{N}])(?:"+Pattern.quote(fold(major.name()))+"|"+Pattern.quote(fold(major.code()))+")(?![\\p{L}\\p{N}])").matcher(section).find()){
                if(majorNames.get(fold(major.name()))>1&&!p("(?<![\\p{L}\\p{N}])"+Pattern.quote(fold(major.code()))+"(?![\\p{L}\\p{N}])").matcher(section).find()){conflicts.add("Tên ngành "+major.name()+" có nhiều lựa chọn; chọn mã ngành thủ công.");continue;}
                if(!majors.contains(major.code()))majors.add(major.code());
            }
        }
        warnUnknownSkills(text,catalog,notices);
        if(folded.contains("nganh")&&majors.isEmpty()&&!folded.contains("khong gioi han"))notices.add("Đã tìm thấy thông tin ngành học nhưng chưa đối chiếu được với danh mục trường; hãy kiểm tra và chọn thủ công.");
        if(!catalog.complete()) notices.add("Danh mục kỹ năng mới đọc tối đa 1.000 mục; kiểm tra thêm bằng bộ chọn danh mục.");
        notices.add("Ngành/kỹ năng không nhận diện được cần chọn trong danh mục; gợi ý không tự tạo mã hoặc mức kỹ năng.");
        var missing=new ArrayList<String>(); for(String f:List.of("quantity","location","startDate","endDate","deadline")) if(!fields.containsKey(f)&&!providedDates.contains(f)) missing.add(f);
        if(majors.isEmpty()) notices.add("Chưa nhận diện ngành cụ thể; ngành không bắt buộc trong nghiệp vụ hiện tại.");
        var suggestions=suggestions(text,catalog,intent,required.keySet(),preferred.keySet(),majors,notices);
        return new Response("local-java","LOCAL",catalog.contextVersion(),Map.copyOf(fields),List.copyOf(required.values()),List.copyOf(preferred.values()),majors,weeks,amount,List.copyOf(missing),conflicts.stream().distinct().toList(),notices.stream().distinct().toList(),suggestions);
    }
    /** Small, explicit recommendation rule, not a synonym replacement or a second taxonomy. */
    private static List<CatalogSuggestion> suggestions(String text,DemandDraftAccess.Snapshot catalog,DemandDraftText.Intent intent,Set<String> required,Set<String> preferred,List<String> majors,List<String> notices){
        var result=new ArrayList<CatalogSuggestion>();String folded=fold(text);
        boolean backend=p("\\b(?:vi tri |thuc tap )?backend java\\b").matcher(folded).find()&&!p("\\bkhong[^.\\n;]*backend java\\b").matcher(folded).find();
        if(intent.skills()&&backend){
            // Deliberately narrow: JAVA and Git names must exist, uniquely, in the active owner catalog.
            // SQL is never suggested as a replacement for missing MySQL (likewise Java/Spring Boot).
            for(String name:List.of("Java","Git")){
                var matches=catalog.skills().stream().filter(s->fold(s.name()).equals(fold(name))).toList();
                if(matches.size()!=1)continue;var s=matches.getFirst();
                if(required.contains(s.code())||preferred.contains(s.code()))continue;
                if(p("\\bkhong[^.\\n;]*\\b"+Pattern.quote(fold(name))+"\\b").matcher(folded).find())continue;
                result.add(new CatalogSuggestion("SKILL",s.code(),s.name(),name.equals("Java")?"Vị trí Backend Java đã được nêu; bạn xác nhận có dùng kỹ năng Java và chọn nhóm. Không thay thế yêu cầu Spring Boot.":"Vị trí Backend Java có thể cần quản lý phiên bản mã nguồn; bạn xác nhận có dùng Git và chọn nhóm."));
            }
        }
        if(intent.majors()&&backend){
            var matches=catalog.majors().stream().filter(m->fold(m.name()).equals("cong nghe thong tin")).toList();
            if(matches.size()==1&&!majors.contains(matches.getFirst().code())){var m=matches.getFirst();result.add(new CatalogSuggestion("MAJOR",m.code(),m.name(),"Vị trí Backend Java liên quan công nghệ thông tin; xác nhận ngành phù hợp trước khi áp dụng."));}
        }
        if((intent.skills()||intent.majors())&&result.isEmpty())notices.add("Chưa có đề xuất bổ sung có căn cứ trong danh mục đã đọc; tiếp tục chọn thủ công. Không dùng mục gần nghĩa thay thế kỹ năng đã nêu.");
        return List.copyOf(result);
    }
    private static int lastMarker(String text,String expression){int at=-1;var m=p(expression).matcher(text);while(m.find())at=m.start();return at;}
    private static void warnUnknownSkills(String text,DemandDraftAccess.Snapshot catalog,List<String> notices){
        var segments=p("(?:kỹ năng (?:bắt buộc|ưu tiên)|yêu cầu(?: biết| bắt buộc)?|ưu tiên|cần có|thành thạo)\\s*:?\\s+(.+?)(?=,\\s*(?:ưu tiên|hỗ trợ|quyền lợi)|[;\\n]|$)").matcher(text);
        var unknown=new LinkedHashSet<String>();
        while(segments.find())for(String token:segments.group(1).split(",|\\s+và\\s+")){
            String name=token.strip().replaceFirst("[.]$","");String f=fold(name);
            if(f.isBlank()||p("(?:ho tro|quyen loi|thuc tap|cap do|kinh nghiem|toi thieu|uu tien|bat buoc)").matcher(f).find())continue;
            if(catalog.skills().stream().noneMatch(s->p("(?<![\\p{L}\\p{N}_])(?:"+Pattern.quote(fold(s.name()))+"|"+Pattern.quote(fold(s.code()))+")(?![\\p{L}\\p{N}_])").matcher(f).find()))unknown.add(name);
        }
        if(!unknown.isEmpty())notices.add((catalog.complete()?"Chưa tìm thấy ":"Chưa đối chiếu được ")+String.join(", ",unknown)+(catalog.complete()?" trong danh mục kỹ năng đang áp dụng.":" trong phần danh mục đã đọc; hãy kiểm tra thêm."));
    }
    private static Integer number(String text,String regex,String label,List<String> conflicts) {
        var m=p(regex).matcher(text);var values=new LinkedHashSet<Integer>();
        while(m.find()) {var n=p("\\d+").matcher(m.group(1));while(n.find())try {values.add(Integer.valueOf(n.group()));}catch(NumberFormatException e){conflicts.add(label+" vượt giới hạn; hãy nhập thủ công.");}}
        if(values.size()>1) conflicts.add(label+" có nhiều giá trị "+values+"; hãy lựa chọn.");
        return values.size()==1?values.iterator().next():null;
    }
    static String fold(String s) {return Normalizer.normalize(s,Normalizer.Form.NFD).replaceAll("\\p{M}+","").replace('đ','d').replace('Đ','D').toLowerCase(Locale.ROOT);}
    public static String redact(String text) {
        return text.replaceAll("[\\w.+-]+@[\\w.-]+\\.[A-Za-z]{2,}","[ĐÃ ẨN]")
            .replaceAll("https?://\\S+","[ĐÃ ẨN]")
            .replaceAll("(?<!\\d)(?:\\+?84|0)[ .-]?(?:\\d[ .-]?){8,10}(?!\\d)","[ĐÃ ẨN]")
            .replaceAll("(?i)(?:liên hệ|người liên hệ|họ tên|công ty|địa chỉ|mst|cccd)\\s*:?[^,;\\n]*","[ĐÃ ẨN]");
    }
    static String modelExcerpt(String text) {
        var job=p("(?:cần tuyển|tuyển|vị trí|thực tập|yêu cầu|công việc)").matcher(text);
        String excerpt=job.find()?text.substring(job.start()):text;
        return redact(excerpt).replaceAll("(?i)\\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\b","[ĐÃ ẨN]");
    }
}
