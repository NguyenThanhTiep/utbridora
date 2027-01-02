package vn.utbridora.auth.modules.cooperation.ai;

import java.time.*;
import java.util.*;
import java.util.regex.*;

/** Strict civil dates and explicit Vietnam wall times; no guessed dates, hours or duration-derived dates. */
final class DemandDraftDates {
    private DemandDraftDates() {}
    private static final String DATE="(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[/\\-]\\d{1,2}[/\\-]\\d{4}|(?:ngay\\s+)?\\d{1,2}\\s+thang\\s+\\d{1,2}\\s+nam\\s+\\d{4})(?!\\d)";
    private static final String START="(?:ngay\\s+)?(?:bat dau(?:\\s+thuc tap)?|thoi gian bat dau)";
    private static final String END="(?:ngay\\s+)?(?:ket thuc(?:\\s+thuc tap)?|thoi gian ket thuc)";
    private static final String DUE="(?:han (?:tuyen(?: dung)?|nhan ho so|dang ky|ung tuyen|nop ho so)|nhan ho so den)";
    private static final String JOIN="\\s*:?[ \\t]*(?:(?:tu|vao)(?:\\s+ngay)?\\s+)?";
    private static final String TIME="(?<![\\d/\\-])(\\d{1,2})\\s*(?::|h|gio)(?:\\s*(\\d{1,2}))?(?::(\\d{1,2}))?(?![\\d:])";
    static Set<String> extract(String source,Map<String,String> fields,List<String> conflicts) {
        return extract(source,fields,conflicts,new ArrayList<>());
    }
    static Set<String> extract(String source,Map<String,String> fields,List<String> conflicts,List<String> notices) {
        String text=DemandDraftFacts.fold(source);var provided=new HashSet<String>();
        var starts=values(text,START,provided,"startDate",conflicts);var ends=values(text,END,provided,"endDate",conflicts);
        String clock="(?:\\d{1,2}\\s*(?::|h|gio)(?:\\s*\\d{1,2})?(?::\\d{1,2})?)";
        var range=Pattern.compile("\\btu\\s+(?:ngay\\s+)?("+DATE+")(?:(?:\\s+(?:luc\\s+)?)("+clock+"))?\\s*(?:den|[-–—])\\s*(?:ngay\\s+)?("+DATE+")(?:(?:\\s+(?:luc\\s+)?)("+clock+"))?");
        // A labelled, unsupported range was provided: never describe it as absent or guess its year.
        var ranges=Pattern.compile("\\btu\\s+(?:ngay\\s+)?(?=\\d{1,4}(?:[/\\-]|\\s+thang))(.*?)(?=\\btu\\s+(?:ngay\\s+)?\\d|[\\n;]|$)").matcher(text);
        while(ranges.find()){
            String part=ranges.group();if(!part.matches("(?s).*(?:\\sden\\s|\\s[-–—]\\s).*"))continue;
            provided.addAll(List.of("startDate","endDate"));var match=range.matcher(part);
            if(match.find()){
                add(starts,match.group(1),"Ngày bắt đầu",conflicts);add(ends,match.group(3),"Ngày kết thúc",conflicts);
                if(match.group(2)!=null||match.group(4)!=null){notices.add("Thời gian thực tập chỉ lưu ngày dân sự; giờ đã nhập không có trường lưu riêng. Nếu còn trong mô tả, giờ chỉ là văn bản để đối chiếu. Đầu vào gốc được giữ tại trợ lý.");
                    for(String time:List.of(Objects.toString(match.group(2),""),Objects.toString(match.group(4),"")))if(!time.isEmpty()&&times(time,conflicts).isEmpty()){starts.add(LocalDate.MIN);ends.add(LocalDate.MIN);}}
            }else {starts.add(LocalDate.MIN);ends.add(LocalDate.MIN);conflicts.add("Đã cung cấp khoảng thực tập nhưng chưa nhận diện đủ hai ngày có năm; hãy bổ sung định dạng ngày/tháng/năm.");}
        }
        if(Pattern.compile("\\bthuc tap\\s+tu\\b").matcher(text).find()&&!provided.contains("startDate")){
            provided.addAll(List.of("startDate","endDate"));starts.add(LocalDate.MIN);ends.add(LocalDate.MIN);
            conflicts.add("Đã cung cấp thời gian thực tập nhưng chưa nhận diện đủ hai ngày; hãy bổ sung định dạng ngày/tháng/năm.");
        }
        for(String label:List.of(START,END)){
            var explicit=Pattern.compile(label+JOIN+DATE+"\\s+(?:luc\\s+)?("+clock+")").matcher(text);
            while(explicit.find())notices.add("Thời gian thực tập chỉ lưu ngày dân sự; giờ đã nhập không có trường lưu riêng. Nếu còn trong mô tả, giờ chỉ là văn bản để đối chiếu. Đầu vào gốc được giữ tại trợ lý.");
        }
        put("startDate",starts,fields,conflicts);put("endDate",ends,fields,conflicts);
        var due=Pattern.compile(DUE+"\\s*:?([^\\n;]*)").matcher(text);var deadlines=new LinkedHashSet<String>();boolean incomplete=false;
        while(due.find()){
            provided.add("deadline");String part=due.group(1).split("\\.\\s+(?=\\p{L})",2)[0];var dates=Pattern.compile(DATE).matcher(part);var parsed=new LinkedHashSet<LocalDate>();
            while(dates.find())add(parsed,dates.group(),"Hạn tuyển",conflicts);
            var hours=times(part,conflicts);
            if(parsed.size()==1&&!parsed.contains(LocalDate.MIN)&&hours.size()==1)deadlines.add(parsed.iterator().next()+"T"+hours.iterator().next().format(java.time.format.DateTimeFormatter.ofPattern("HH:mm:ss")));
            else {incomplete=true;conflicts.add(parsed.size()>1||hours.size()>1?"Hạn tuyển có nhiều thời điểm mâu thuẫn; hãy lựa chọn.":"Đã tìm thấy hạn tuyển nhưng chưa xác định đủ ngày và giờ hợp lệ; hãy bổ sung chính xác.");}
        }
        if(deadlines.size()==1&&!incomplete)fields.put("deadline",deadlines.iterator().next());else if(deadlines.size()>1)conflicts.add("Hạn tuyển có nhiều thời điểm mâu thuẫn; hãy lựa chọn.");
        return provided;
    }
    private static Set<LocalTime> times(String part,List<String> conflicts){
        var matcher=Pattern.compile(TIME).matcher(part);var values=new LinkedHashSet<LocalTime>();boolean invalid=false;
        while(matcher.find())try{values.add(LocalTime.of(Integer.parseInt(matcher.group(1)),matcher.group(2)==null?0:Integer.parseInt(matcher.group(2)),matcher.group(3)==null?0:Integer.parseInt(matcher.group(3))));}
        catch(DateTimeException failure){invalid=true;conflicts.add("Giờ đã cung cấp không hợp lệ; hãy kiểm tra lại.");}
        return invalid?Set.of():values;
    }
    private static Set<LocalDate> values(String text,String label,Set<String> provided,String field,List<String> conflicts){
        var result=new LinkedHashSet<LocalDate>();var labels=Pattern.compile(label).matcher(text);
        while(labels.find()){
            provided.add(field);var m=Pattern.compile("^"+JOIN+"("+DATE+")").matcher(text.substring(labels.end()));
            if(m.find())add(result,m.group(1),field.equals("startDate")?"Ngày bắt đầu":"Ngày kết thúc",conflicts);
            else{result.add(LocalDate.MIN);conflicts.add("Đã tìm thấy thông tin "+(field.equals("startDate")?"ngày bắt đầu":"ngày kết thúc")+" nhưng chưa xác định được định dạng; hãy kiểm tra lại.");}
        }
        return result;
    }
    private static void add(Set<LocalDate> values,String text,String label,List<String> conflicts){try{
        var n=Pattern.compile("\\d+").matcher(text);var parts=new ArrayList<Integer>();while(n.find())parts.add(Integer.valueOf(n.group()));
        values.add(text.matches("^\\d{4}-.*")?LocalDate.of(parts.get(0),parts.get(1),parts.get(2)):LocalDate.of(parts.get(2),parts.get(1),parts.get(0)));
    }catch(RuntimeException invalid){values.add(LocalDate.MIN);conflicts.add(label+" không hợp lệ; không tự sửa ngày.");}}
    private static void put(String field,Set<LocalDate> values,Map<String,String> fields,List<String> conflicts){
        if(values.contains(LocalDate.MIN))return;
        if(values.size()==1)fields.put(field,values.iterator().next().toString());else if(values.size()>1)conflicts.add("Có nhiều ngày mâu thuẫn cho "+(field.equals("startDate")?"ngày bắt đầu":"ngày kết thúc")+"; hãy lựa chọn.");
    }
}
