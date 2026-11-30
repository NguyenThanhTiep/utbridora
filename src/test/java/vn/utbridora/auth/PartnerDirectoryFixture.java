package vn.utbridora.auth;

import java.io.*;import java.net.*;import java.net.http.*;import java.time.*;import java.util.*;import java.util.concurrent.*;
import org.junit.jupiter.api.Test;import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;
import org.springframework.beans.factory.annotation.Autowired;import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.Authentication;import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;import tools.jackson.databind.node.ObjectNode;
import vn.utbridora.auth.partner.*;import vn.utbridora.auth.files.*;import vn.utbridora.auth.files.FileContracts.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

/** Real isolated T1 approvals, MySQL transactions, SMTP and scanner; all identities/content are synthetic. */
@TestPropertySource(properties={"app.partner-directory.enabled=true","app.partner-directory.campaign-dispatch-enabled=true"})
abstract class PartnerDirectoryFixture extends OrganizationOnboardingFixture {
    @Autowired PartnerProfiles partners;@Autowired PublicationCampaigns campaigns;@Autowired PartnerPublicationNotices notices;
    record Publisher(String email,Authentication actor,String org){}
    String fixtureName;
    boolean grantOnSensitiveApproval;
    @Override JsonNode createInput(){var in=(ObjectNode)super.createInput().deepCopy();if(fixtureName!=null)((ObjectNode)in.get("data")).put("registeredName",fixtureName);return in;}
    @Override JsonNode approval(Map<String,Object> app,boolean school){var in=(ObjectNode)super.approval(app,school).deepCopy();if(grantOnSensitiveApproval&&"CHANGE_REPRESENTATIVE".equals(app.get("purpose")))((ObjectNode)in.get("mandatePlan")).set("partnerPermissionCeiling",JSON.valueToTree(List.of("partner:profile:manage","partner:directory:read")));return in;}
    Publisher publisher(boolean school)throws Exception{
        String email=account();var owner=auth(email);var admin=administrator();var app=reviewed(admin,submitted(owner,school));
        var in=(ObjectNode)approval(app,school).deepCopy();((ObjectNode)in.get("mandatePlan")).set("partnerPermissionCeiling",JSON.valueToTree(List.of("partner:profile:manage","partner:directory:read")));
        var approved=as(admin,()->review.decide(admin,app.get("id").toString(),key(),input(encode(wire(in)),"DecisionInput")));
        return new Publisher(email,auth(email),approved.get("targetOrganizationId").toString());
    }
    JsonNode partner(Object v,String schema){return PartnerJson.input(encode(v),schema);}
    Map<String,Object> draft(){var d=new LinkedHashMap<>(PartnerProfiles.blankDraft());d.put("summary","Giới thiệu tổ chức mô phỏng có nhu cầu hợp tác thực tập");d.put("description","Nội dung giới thiệu đầy đủ dành cho kiểm thử, không phải thông tin tổ chức có thật.");d.put("conditions","Cùng xây dựng kế hoạch hướng dẫn và đánh giá rõ ràng.");d.put("workItems",List.of("Chương trình thực tập thử nghiệm"));d.put("website","https://organization.synthetic.test");d.put("expectedPlaces",12);d.put("contacts",List.of(Map.of("label","Liên hệ thử nghiệm","kind","EMAIL","value","private-contact@synthetic.test")));return d;}
    List<Map<String,Object>> selections(boolean early){var out=new ArrayList<Map<String,Object>>();out.add(Map.of("audience",PartnerProfiles.FULL,"groups",List.of("CORE","WEBSITE","EXPECTED_PLACES"),"metricKeys",List.of()));if(early)out.add(Map.of("audience",PartnerProfiles.EARLY,"groups",List.of("CORE","ACTIVITY"),"metricKeys",List.of("platformActivatedSince")));return out;}
    Map<String,Object> preview(Publisher p,boolean early){var own=partners.own(p.actor,p.org,false);return partners.preview(p.actor,p.org,partner(PartnerJson.obj("source","DRAFT","expectedDraftVersion",own.get("draftVersion"),"expectedPublicationVersion",own.get("publishedVersion"),"expectedReleaseVersion",own.get("releaseVersion"),"expectedOrganizationVersion",own.get("organizationVersion"),"selections",selections(early)),"PreviewInput"));}
    JsonNode confirmation(Map<String,Object> receipt){return partner(PartnerJson.obj("expectedVersion",receipt.get("draftVersion"),"expectedPublicationVersion",receipt.get("publicationVersion"),"expectedReleaseVersion",receipt.get("releaseVersion"),"expectedOrganizationVersion",receipt.get("organizationVersion"),"previewId",receipt.get("previewId"),"previewSha256",receipt.get("previewSha256"),"confirmContentRights",true,"confirmAudienceNotice",true),"PublishInput");}
    void createDraft(Publisher p,Map<String,Object> data){partners.create(p.actor,p.org,key());partners.save(p.actor,p.org,key(),partner(Map.of("expectedVersion",1,"data",data),"NetProfileDraftInput"));}









}
