package vn.utbridora.auth.modules.cooperation.ai;

import java.util.*;
import java.util.regex.*;

/** Separates explicitly labelled source spans; unknown lines stay visible instead of being discarded. */
final class DemandDraftText {
    private DemandDraftText() {}
    record Parts(boolean structured,String clean,String description,String benefits) {}
    record Intent(boolean skills,boolean majors) {}
    private static boolean instruction(String folded){return folded.matches("(?:ky nang ban tu goi y|goi y them ky nang phu hop|goi y nganh phu hop|chi dung nhung ky nang toi da neu|khong goi y them)[.!]?");}
    static Intent intent(String source){
        boolean skills=false,majors=false,denied=false;
        for(String line:source.split("\\R")){
            String s=DemandDraftFacts.fold(line.strip()).replaceFirst("[.!]$","");
            if(s.equals("chi dung nhung ky nang toi da neu")||s.equals("khong goi y them"))denied=true;
            if(s.equals("ky nang ban tu goi y")||s.equals("goi y them ky nang phu hop"))skills=true;
            if(s.equals("goi y nganh phu hop"))majors=true;
        }
        return new Intent(skills&&!denied,majors&&!denied);
    }
    static Parts split(String source){
        var clean=new ArrayList<String>();for(String line:source.replace("\r","").split("\n")){
            String s=DemandDraftFacts.fold(line.strip());
            if(instruction(s)||s.matches("(?:hay viet lai chuyen nghiep|goi y them cho toi|chon luon ky nang phu hop|dien cac truong giup toi|tao noi dung tren thanh nhu cau thuc tap)[.!]?")||s.matches("goi y luon nganh hoc va thoi gian thuc tap[.!]?"))continue;
            clean.add(line.stripTrailing());
        }
        String text=String.join("\n",clean).strip();var work=new ArrayList<String>();var benefits=new ArrayList<String>();boolean structured=false;String section="other";
        for(String line:text.split("\n")){
            String s=DemandDraftFacts.fold(line.strip());int colon=line.indexOf(':');String label=colon<0?s:DemandDraftFacts.fold(line.substring(0,colon).strip());
            if(label.matches("mo ta cong viec|cong viec(?: thuc hien)?|trach nhiem|yeu cau ung vien|ghi chu(?: bo sung)?")){section="work";structured=true;if(colon>=0&&!line.substring(colon+1).isBlank())work.add(line.substring(colon+1).strip());continue;}
            if(label.matches("quyen loi|chinh sach ho tro|che do|phuc loi|tro cap|cac ho tro khac")){section="benefits";structured=true;if(colon>=0&&!line.substring(colon+1).isBlank())benefits.add(line.substring(colon+1).strip());continue;}
            if(colon>=0&&label.matches("nganh(?: hoc)?(?: ap dung)?|thoi gian(?: thuc tap)?|ngay bat dau(?: thuc tap)?|ngay ket thuc(?: thuc tap)?|han .+|ky nang .+|yeu cau bat buoc|uu tien")){section="other";continue;}
            if(section.equals("benefits"))benefits.add(line);else if(section.equals("work"))work.add(line);
        }
        if(!structured)return new Parts(false,text,text,"");
        String description=String.join("\n",work).strip();
        // Keep unclassified paragraphs in a reviewable section; never silently drop unknown facts.
        var extra=new ArrayList<String>();section="other";
        for(String line:text.split("\n")){
            String s=DemandDraftFacts.fold(line.strip());if(s.isBlank())continue;
            if(s.matches("(?:mo ta cong viec|cong viec(?: thuc hien)?|trach nhiem|yeu cau ung vien|ghi chu(?: bo sung)?|quyen loi|chinh sach ho tro|che do|phuc loi|tro cap|cac ho tro khac)\\s*:.*")){section="known";continue;}
            if(s.matches("(?:nganh(?: hoc)?(?: ap dung)?|thoi gian(?: thuc tap)?|ngay bat dau(?: thuc tap)?|ngay ket thuc(?: thuc tap)?|han .+|ky nang .+|yeu cau bat buoc|uu tien)\\s*:.*")){section="metadata";continue;}
            if(section.equals("other")||section.equals("metadata"))extra.add(line);
        }
        if(!extra.isEmpty())description=String.join("\n",extra)+"\n\n"+description;
        return new Parts(true,text,description.isBlank()?text:description,String.join("\n",benefits).strip());
    }
}
