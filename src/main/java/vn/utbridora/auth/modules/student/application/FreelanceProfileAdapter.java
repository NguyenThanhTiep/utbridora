package vn.utbridora.auth.modules.student.application;
import java.util.*;import org.springframework.stereotype.Component;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.security.core.Authentication;
import vn.utbridora.auth.modules.student.port.FreelanceProfilePort;import vn.utbridora.auth.authorization.AuthorizationPolicy;
import static vn.utbridora.auth.operations.WorkflowValues.*;
@Component public class FreelanceProfileAdapter implements FreelanceProfilePort {
 private static Map<String,Object> object(Object... pairs){var out=new LinkedHashMap<String,Object>();for(int i=0;i<pairs.length;i+=2)out.put(pairs[i].toString(),pairs[i+1]);return out;}
 private final StudentProfileService profiles;private final JdbcTemplate jdbc;private final AuthorizationPolicy core;
 public FreelanceProfileAdapter(StudentProfileService p,JdbcTemplate j,AuthorizationPolicy c){profiles=p;jdbc=j;core=c;}
 public Map<String,Object> ownSnapshot(Authentication auth,String school,String term,List<String> fields){String user=actor(auth);if(!core.isSelf(auth,user))throw failure(404,"RESOURCE_NOT_FOUND");var out=new LinkedHashMap<String,Object>();
  if(fields.contains("DISPLAY_NAME"))out.put("DISPLAY_NAME",jdbc.queryForObject("SELECT display_name FROM users WHERE id=?",String.class,user));
  if(fields.contains("STUDENT_CODE")){var rows=jdbc.queryForList("SELECT student_code FROM student_rosters WHERE user_id=? AND school_org_id=?",String.class,user,school);if(rows.size()!=1)throw failure(404,"RESOURCE_NOT_FOUND");out.put("STUDENT_CODE",rows.getFirst());}
  if(fields.contains("SKILLS")||fields.contains("PROJECTS")){var view=profiles.read(auth,term);if(!school.equals(view.schoolOrgId()))throw failure(404,"RESOURCE_NOT_FOUND");out.put("profileVersion",view.profileVersion());
   if(fields.contains("SKILLS"))out.put("SKILLS",view.profile().skills().stream().map(s->Map.of("skillCode",s.skillCode(),"level",s.level())).toList());
   if(fields.contains("PROJECTS"))out.put("PROJECTS",view.profile().projects().stream().map(p->object("title",p.title(),"description",p.description(),"role",p.role(),"skillCodes",p.skillCodes())).toList());}
  // CV is uploaded for this application, never taken from the student's T5/CV file id.
  return out;
 }
}
