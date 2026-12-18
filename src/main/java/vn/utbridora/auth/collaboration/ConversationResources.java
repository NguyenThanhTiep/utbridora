package vn.utbridora.auth.collaboration;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import vn.utbridora.auth.collaboration.CollaborationInputs.ResourceLink;

/** Links carry ids only. Opening a target still passes through that target's owner API. */
@Component
public class ConversationResources {
    private final JdbcTemplate jdbc;
    public ConversationResources(JdbcTemplate jdbc){this.jdbc=jdbc;}
    public void require(GroupConversationOwner.Access access,ResourceLink link){
        if(link==null)return;
        if(!link.resourceType().equals("FREELANCE_DELIVERY")&&!link.resourceType().equals("TASK_ASSIGNMENT")&&!link.resourceType().equals("WEEKLY_REPORT"))throw failure(503,"DEPENDENCY_UNAVAILABLE");
        if(!sameGroup(access,link))throw failure(404,"RESOURCE_NOT_FOUND");
    }
    public ResourceLink visible(GroupConversationOwner.Access access,ResourceLink link){return link!=null&&sameGroup(access,link)?link:null;}
    private boolean sameGroup(GroupConversationOwner.Access access,ResourceLink link){
        if(access.ownerType().equals("FREELANCE_AGREEMENT")&&link.resourceType().equals("FREELANCE_DELIVERY"))return jdbc.queryForObject("SELECT COUNT(*) FROM freelance_deliveries WHERE id=? AND agreement_id=?",Integer.class,link.resourceId().toString(),access.ownerId())==1;
        if(!access.ownerType().equals("GROUP"))return false;
        String query=switch(link.resourceType()){
            case "TASK_ASSIGNMENT" -> "SELECT COUNT(*) FROM internship_task_assignments a JOIN internship_tasks t ON t.id=a.task_id JOIN internship_cohort_cases b ON b.case_id=a.case_id WHERE a.id=? AND t.group_id=? AND b.group_id=?";
            case "WEEKLY_REPORT" -> "SELECT COUNT(*) FROM internship_weekly_reports r JOIN internship_cohort_cases b ON b.case_id=r.case_id WHERE r.id=? AND b.group_id=? AND b.group_id=?";
            default -> null;
        };
        return query!=null&&jdbc.queryForObject(query,Integer.class,link.resourceId().toString(),access.groupId(),access.groupId())==1;
    }
}
