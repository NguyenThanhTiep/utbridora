package vn.utbridora.auth.freelance;

import java.util.*;import org.springframework.stereotype.Service;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;import org.springframework.security.core.Authentication;
import vn.utbridora.auth.ai.*;
import static vn.utbridora.auth.freelance.FreelanceAiModels.*;import static vn.utbridora.auth.operations.WorkflowValues.*;

@Service @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceAiDrafts {
 final FreelanceAiAccess access;final AiConnection ai;
 public FreelanceAiDrafts(FreelanceAiAccess access,AiConnection ai){this.access=access;this.ai=ai;}
 public Draft draft(Authentication u,Request in){
  Context c=access.require(u,in);Runnable guard=()->{if(!c.equals(access.require(u,in)))throw failure(409,"VERSION_CONFLICT");};
  // No user text, terms, profile, names, identifiers, contact or attachments enter this closed phrasing request.
  String prompt="Chọn cách trình bày trợ lý dự án. Chỉ JSON {\"style\":\"STRUCTURED\"} hoặc {\"style\":\"PLAIN\"}. Không viết nội dung, giá, số lượng, ngày, kết quả hoặc quyết định. Loại: "+in.kind().name();
  AiConnection.Result result;
  if(in.kind()==Kind.REVIEW||in.kind()==Kind.CHECKLIST||in.description().isBlank())result=new AiConnection.Result(null,"java",null,"JAVA_RULES");
  else {guard.run();result=ai.generate(AiConnection.Feature.FREELANCE_DRAFT,actor(u),c.stamp()+":"+FreelanceAiAccess.stamp(in),prompt,guard,node->AiJsonContract.only(node,Set.of("style"))&&node.path("style").isString()&&Set.of("STRUCTURED","PLAIN").contains(node.path("style").asString()));}
  guard.run();var content=FreelanceAiRules.render(in,c,result.generated()&&result.content().path("style").asString().equals("STRUCTURED"));
  return new Draft(result.generated()?result.provider():"java",result.generated()?result.model():null,result.status(),c.stamp(),content.fields(),content.proposals(),content.notices(),content.checklist(),content.missing(),content.summary());
 }
 public Map<String,Object> validate(Authentication u,Validate in){var c=access.require(u,in.request());if(!c.stamp().equals(in.sourceVersion()))throw failure(409,"VERSION_CONFLICT");return Map.of("valid",true,"sourceVersion",c.stamp());}
}
