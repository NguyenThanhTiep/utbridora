package vn.utbridora.auth.freelance;

import java.time.*;import java.util.*;import java.util.regex.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;import static vn.utbridora.auth.freelance.FreelanceAiModels.*;

/** Factual rendering across domains. No semantic invention, pricing, acceptance or file-content inference. */
final class FreelanceAiRules {
 private FreelanceAiRules(){}
 record Content(Map<String,String> fields,Map<String,String> proposals,List<String> notices,List<String> checklist,List<String> missing,String summary){}
 static Content render(Request in,Context c,boolean structured){
  var fields=new LinkedHashMap<String,String>();var proposals=new LinkedHashMap<String,String>();var notices=new ArrayList<String>();var steps=new ArrayList<String>();var missing=new ArrayList<String>();String summary="";
  switch(in.kind()){
   case PROJECT->{
    // Headed lines are explicit facts. Unheaded narrative stays intact, never interpreted as invented terms.
    var labels=Map.of("tên","title","phạm vi","scope","sản phẩm","deliverables","tiêu chí","acceptanceCriteria","kỹ năng","skills","số người","capacity","thù lao","referenceFee");
    String text=in.description().strip();Set<String> seen=new HashSet<>();for(String line:text.split("\\R")){int colon=line.indexOf(':');if(colon>0){String key=labels.get(line.substring(0,colon).strip().toLowerCase(Locale.ROOT));if(key!=null&&!line.substring(colon+1).isBlank()){if(!seen.add(key)){fields.remove(key);notices.add("Có nhiều giá trị cho "+label(key)+"; giữ nguyên form và xác nhận thủ công.");}else fields.put(key,line.substring(colon+1).strip());}}}
    if(!text.isBlank()&&!fields.containsKey("scope")&&!seen.contains("scope"))fields.put("scope",text);
    var duration=Pattern.compile("(?iu)(\\d{1,3})\\s*tuần").matcher(text);if(duration.find())try{int weeks=Integer.parseInt(duration.group(1));if(!duration.find()&&Duration.between(Instant.parse(in.fields().getOrDefault("workStart","")),Instant.parse(in.fields().getOrDefault("dueAt",""))).toSeconds()!=weeks*7L*86400)notices.add("Thời lượng tuần trong mô tả không khớp ngày bắt đầu/hạn trên form; xác nhận hoặc chỉnh thủ công, không tự đổi ngày.");}catch(RuntimeException ignored){/* Missing dates are already reported below. */}
    // Do not infer individual competencies from a sector/job title.
    if(!fields.containsKey("capacity")){var m=Pattern.compile("(?iu)(?<![\\d.])(\\d{1,2})\\s*(?:sinh viên|sinh vien|SV)(?![\\p{L}])").matcher(text);if(m.find()){String count=m.group(1);if(!m.find())fields.put("capacity",count);else notices.add("Có nhiều số lượng sinh viên; xác nhận số chỗ trên biểu mẫu.");}}
    for(String k:List.of("title","scope","deliverables","acceptanceCriteria","skills","capacity","referenceFee","workStart","dueAt","applyFrom","applyUntil"))if(fields.getOrDefault(k,in.fields().getOrDefault(k,"")).isBlank())notices.add("Cần bổ sung: "+label(k)+".");
    String fee=fields.getOrDefault("referenceFee",in.fields().getOrDefault("referenceFee",""));if(!fee.matches("^(0|[1-9][0-9]{0,15})(\\.[0-9]{1,2})?$")){fields.remove("referenceFee");notices.add("Nhập số VND cụ thể; không đổi Thỏa thuận hoặc dữ liệu thiếu thành 0.");}else if(new java.math.BigDecimal(fee).signum()==0)notices.add("Thù lao 0 VND cần xác nhận riêng trước khi lưu.");
    if(!in.milestoneWeeks().isEmpty())try{
     Instant start=Instant.parse(in.fields().getOrDefault("workStart","")),end=Instant.parse(in.fields().getOrDefault("dueAt",""));var ms=new ArrayList<FreelanceQualityInputs.Milestone>();int i=0;String criterion=fields.getOrDefault("acceptanceCriteria",in.fields().getOrDefault("acceptanceCriteria",""));
     if(criterion.isBlank())throw new IllegalArgumentException();
     var byWeek=new HashMap<Integer,String>();var duplicate=new HashSet<Integer>();
     var headed=Pattern.compile("(?imu)^Mốc tuần ([0-9]{1,3}):[ \t]*(.+)$").matcher(text);
     while(headed.find()){int week=Integer.parseInt(headed.group(1));if(byWeek.putIfAbsent(week,headed.group(2).strip())!=null)duplicate.add(week);}
     for(int week:in.milestoneWeeks()){
       String detail=duplicate.contains(week)?null:byWeek.get(week);
       if(detail==null)notices.add("Mốc tuần "+week+" mới chia lịch; cần bổ sung sản phẩm và tiêu chí riêng trước khi xác nhận.");
       ms.add(new FreelanceQualityInputs.Milestone("Mốc "+(++i)+" · tuần "+week,detail==null?criterion:detail,start.plusSeconds(week*7L*86400)));
     }
     if(!ms.getLast().dueAt().equals(end))notices.add("Tuần cuối không trùng hạn bàn giao chung. Chỉnh mốc hoặc hạn thủ công; hệ thống không đổi ngày.");
     else {proposals.put("milestones",JSON.writeValueAsString(ms));notices.add("Mốc là đề xuất cần xác nhận: kiểm tra sản phẩm, tiêu chí và ngày của từng mốc trước khi áp dụng.");}
    }catch(RuntimeException e){notices.add("Cần thời gian bắt đầu/hạn bàn giao và tiêu chí cụ thể để đề xuất mốc.");}
    summary="Nháp điều khoản; chưa lưu, gửi duyệt hoặc công bố. Kỹ năng/ngày/phương thức xét năng lực còn thiếu phải được nhập trên form.";
   }
   case REVIEW->{var t=c.terms();summary="Bản gửi duyệt số "+c.revision()+": "+t.title()+". "+t.capacity()+" chỗ; thù lao tham khảo "+t.referenceFee()+" VND. "+t.scope();
    if(c.enterpriseName()!=null&&!c.enterpriseName().isBlank())steps.add("Doanh nghiệp: "+c.enterpriseName());steps.add("Hạn đăng ký: "+t.applyUntil());
    if(t.milestones()!=null)for(int index=0;index<t.milestones().size();index++){var milestone=t.milestones().get(index);steps.add("Mốc "+(index+1)+": "+milestone.title()+" · "+milestone.dueAt()+" · "+milestone.acceptanceCriteria());}
    steps.add("Kỹ năng yêu cầu: "+String.join(", ",t.skills()));steps.add("Thời gian thực hiện: "+t.workStart()+" – "+t.dueAt());steps.add("Sản phẩm: "+t.deliverables());steps.add("Tiêu chí: "+t.acceptanceCriteria());steps.add("Số mốc: "+(t.milestones()==null?1:t.milestones().size())+"; hạn "+t.dueAt());
    if(!Instant.now().isBefore(t.applyUntil()))notices.add("Hạn nhận đơn của bản gửi duyệt đã hết; doanh nghiệp cần kiểm tra và tạo bản sửa đổi trước khi công bố.");
    var duration=Pattern.compile("(?iu)(\\d{1,3})\\s*tuần").matcher(t.scope());if(duration.find()){int weeks=Integer.parseInt(duration.group(1));if(!duration.find()&&Duration.between(t.workStart(),t.dueAt()).toSeconds()!=weeks*7L*86400)notices.add("Thời lượng tuần trong phạm vi không khớp thời gian điều khoản; yêu cầu doanh nghiệp xác minh, không tự sửa ngày.");}
    if(t.milestones()!=null)for(int i=0;i<t.milestones().size();i++)if(t.milestones().get(i).acceptanceCriteria().length()<30)notices.add("Mốc "+(i+1)+" có tiêu chí ngắn; cần người duyệt đối chiếu tính rõ ràng, không suy đạt hoặc thiếu chất lượng từ độ dài.");
    if(t.selection()==null)notices.add("Xét hồ sơ trực tiếp, chưa có thang điểm tuyển chọn; xác minh mức độ phù hợp trước khi quyết định.");
    if(t.scope().length()<30||t.acceptanceCriteria().length()<30)notices.add("Nội dung ngắn: người duyệt cần kiểm tra tính rõ ràng, không tự kết luận đủ tiêu chí.");
    notices.add("Đây là tóm tắt cấu trúc đúng phiên bản; không chứng minh tính đầy đủ hoặc hợp pháp của điều khoản, không tự duyệt.");}
   case APPLICATION->{var t=c.terms();for(String skill:t.skills())if(in.selectedSkills().stream().noneMatch(s->s.equalsIgnoreCase(skill)))missing.add(skill);
    notices.add("Đối chiếu tên kỹ năng bạn tự chọn/nhập, không chứng nhận hồ sơ hoặc mức độ năng lực. Không tự chọn dữ liệu chia sẻ hay đồng ý.");
    if(in.selectedSkills().isEmpty())notices.add("Chưa chọn thông tin kỹ năng để đối chiếu; không thể kết luận đã đủ kỹ năng.");
    if(!in.description().isBlank())fields.put("message","Tôi quan tâm đến dự án. "+in.description().strip());
    else notices.add("Nhập kinh nghiệm/kế hoạch bạn muốn trình bày; không tự tạo thành tích.");summary="Ứng tuyển bản công bố số "+c.revision()+"; bản xem trước chưa gửi đơn.";}
   case CHECKLIST,DELIVERY->{var t=c.terms();var m=t.milestones()==null?null:t.milestones().get(c.milestone()-1);
    String criterion=m==null?t.acceptanceCriteria():m.acceptanceCriteria();
    steps.addAll(List.of("Đọc điều khoản và phạm vi của mốc "+c.milestone(),"Thực hiện sản phẩm đã thống nhất: "+t.deliverables(),"Tự kiểm tra theo tiêu chí: "+criterion,"Chuẩn bị liên kết hoặc tệp phù hợp; hệ thống chưa đọc nội dung tệp","Rà soát rồi tự gửi qua chức năng bàn giao chuẩn"));
    if(in.kind()==Kind.DELIVERY){if(!in.description().isBlank())fields.put("note","Ghi nhận do tôi tự cung cấp cho mốc "+c.milestone()+":\n"+in.description().strip()+"\nĐề nghị người phụ trách đối chiếu sản phẩm với tiêu chí đã thống nhất.");else notices.add("Nhập phần việc và minh chứng đã có; không tự tạo báo cáo hoàn thành từ tên dự án.");}
    summary="Mốc "+c.milestone()+"; đã có "+c.deliveries()+" bản nộp trong lịch sử. Đã nộp không đồng nghĩa đã nghiệm thu.";notices.add("Chỉ sử dụng điều khoản và metadata số bản nộp được phép. Không đọc liên kết/byte tệp, không tự gắn minh chứng hoặc xác nhận chất lượng.");}
  }
  // Output limits are writer limits, never truncate facts to obtain a passing draft.
  fields.entrySet().removeIf(e->{boolean bad=!validField(e.getKey(),e.getValue());if(bad)notices.add("Cần chỉnh "+label(e.getKey())+": dữ liệu không hợp lệ hoặc quá dài; giữ nguyên nội dung nhập.");return bad;});
  if(structured)summary="Bản trình bày có cấu trúc. "+summary;
  return new Content(Map.copyOf(fields),Map.copyOf(proposals),List.copyOf(notices),List.copyOf(steps),List.copyOf(missing),summary);
 }
 static boolean validField(String key,String value){if(value==null||value.isBlank()||value.indexOf('\0')>=0)return false;return switch(key){case "title"->value.length()<=160;case "message","note"->value.length()<=2000;case "capacity"->{try{int n=Integer.parseInt(value);yield n>=1&&n<=20;}catch(NumberFormatException e){yield false;}}case "referenceFee"->value.matches("^(0|[1-9][0-9]{0,15})(\\.[0-9]{1,2})?$");case "skills"->{var skills=Arrays.stream(value.split(",",-1)).map(String::strip).toList();yield skills.size()<=20&&skills.stream().allMatch(s->!s.isBlank()&&s.length()<=100)&&new HashSet<>(skills).size()==skills.size();}default->value.length()<=10000;};}
 static String label(String k){return Map.ofEntries(Map.entry("title","tên dự án"),Map.entry("scope","phạm vi"),Map.entry("deliverables","sản phẩm"),Map.entry("acceptanceCriteria","tiêu chí"),Map.entry("skills","kỹ năng"),Map.entry("capacity","số chỗ"),Map.entry("referenceFee","thù lao VND"),Map.entry("workStart","ngày bắt đầu"),Map.entry("dueAt","hạn bàn giao"),Map.entry("applyFrom","mở đơn"),Map.entry("applyUntil","đóng đơn")).getOrDefault(k,k);}
}
