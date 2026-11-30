"""Explicit mapping of the reviewed historical workflow to existing V44 tables."""
import hashlib
import uuid
from decimal import Decimal,ROUND_HALF_UP
from build_fixture import js,sqltime,instant

ORDER='''organizations skill_categories taxonomy_catalog_state users enterprise_verifications memberships mentor_invitation_refs skills student_profiles student_rosters terms academic_catalogs demands internship_cases internship_cohorts internship_rubric_templates internship_school_result_policies placements school_delegations school_sharing_policies student_consent_lineages student_profile_skills student_profile_terms student_projects student_roster_terms student_snapshot_sets student_term_eligibilities academic_catalog_entries cooperations demand_revisions internship_case_closures internship_evaluations internship_grade_visibility internship_groups internship_weekly_reports match_runs placement_history school_delegation_permissions student_consents student_profile_snapshots student_profile_term_codes student_profile_term_periods student_project_skills cooperation_history internship_cohort_cases internship_context_assignments internship_evaluation_versions internship_tasks internship_weekly_report_revisions match_results proposal_batches internship_task_assignments internship_weekly_report_reviews proposal_items internship_invitations internship_submissions internship_task_comments profile_shares internship_invitation_history internship_submission_reviews'''.split()

def ordered_tables(rows):
    if set(rows)-set(ORDER):raise ValueError('UNREVIEWED_TABLES '+str(set(rows)-set(ORDER)))
    return [t for t in ORDER if rows.get(t)]

def add_workflow(data,row,deferred,uid,email,staff,hr,delegates,created,asof,decision):
    g=data['graph'];idx={k:{x['id']:x for x in v} for k,v in g.items()};bridge=data['mysqlBridge']
    plans={p['id']:p['demandId'] for p in g['matchingPlans']};coops=idx['cooperations']
    fields=['displayName','studentCode','majorCode','skills','projects']
    permissions=['cooperation:school:review','enterprise_verification:school:review','matching:run:execute','matching:school:detail_read',
      'matching:school:nominate','opportunity:school:publish','placement:school:write','school:delegation:manage',
      'student:eligibility:school:approve','student:preference:school:review','student_profile:share:school:manage',
      'student_profile:school:read','t3:cases:close','t3:coordination:manage','t3:coordinator:confirm',
      't3:enterprise_quality:school:write','t3:grades:publish','t3:result_policy:manage','t3:workspace:read','t5:proposal:manage']
    for t in g['terms']:
        school=t['schoolOrgId'];actor=staff[school]
        row('school_delegations',id=delegates[t['id']],user_id=actor,school_org_id=school,term_id=t['id'],parent_id=None,granted_by=actor,
            decision_ref=decision,profile_read_fields_json=js(fields),valid_from=created,valid_until=t['endDate']+' 00:00:00.000000',active=1,version=1)
        for p in permissions:row('school_delegation_permissions',assignment_id=delegates[t['id']],permission_code=p)
        row('school_sharing_policies',school_org_id=school,term_id=t['id'],version=1,allowed_fields=js(fields),updated_at=created,updated_by=actor)
        row('internship_school_result_policies',school_org_id=school,term_id=t['id'],enabled=1,version=1)
        template=dict(templateId=uid('rubric',t['id']),templateVersion=1,criteria=data['rubric']['criteria'])
        row('internship_rubric_templates',id=template['templateId'],template_version=1,school_org_id=school,term_id=t['id'],template_json=js(template))
    batches={p['cooperationId']:uid('proposal-batch',p['cooperationId']) for p in g['proposalItems']}
    for coop,batch in sorted(batches.items()):row('proposal_batches',id=batch,cooperation_id=coop,version=1)
    for p in g['proposalItems']:
        spec=bridge['demands'][plans[p['matchingPlanId']]]
        row('proposal_items',id=p['id'],batch_id=batches[p['cooperationId']],student_user_id=p['studentUserId'],state=p['state'],version=p['version'],
            reservation_until=sqltime(p['reservationUntil']),profile_snapshot_id=spec['profileSnapshotIds'][p['studentUserId']],match_run_id=spec['runId'],
            invitation_id=p.get('invitationId'),share_id=p.get('shareId'),placement_id=p.get('placementId'))
    for v in g['invitations']:
        row('internship_invitations',id=v['id'],proposal_item_id=v['proposalItemId'],student_user_id=v['studentUserId'],state=v['state'],expires_at=sqltime(v['expiresAt']),decided_at=sqltime(v['decidedAt']),decision_reason_code='SYNTHETIC_FIXTURE' if v['state']=='DECLINED' else None,version=v['version'])
        row('internship_invitation_history',id=uid('invitation-history',v['id']),invitation_id=v['id'],from_state=None,to_state=v['state'],version=v['version'],actor_id=v['studentUserId'],reason_code='SYNTHETIC_FIXTURE',created_at=sqltime(v['decidedAt'] or v['createdAt']))
    lineage={}
    for c in g['consents']:
        values=[c['studentUserId'],c['schoolOrgId'],c['termId'],c['recipientOrgId'],c['purpose']]
        lid=str(uuid.UUID(bytes=hashlib.md5('|'.join(values).encode()).digest(),version=3));lineage[c['id']]=lid
        row('student_consent_lineages',id=lid,student_user_id=values[0],school_org_id=values[1],term_id=values[2],recipient_org_id=values[3],purpose=values[4],version=1,current_consent_id=c['id'])
        value=dict(consentId=c['id'],consentVersion=1,lineageVersion=1,studentUserId=values[0],schoolOrgId=values[1],termId=values[2],recipientOrgId=values[3],invitationId=c['invitationId'],purpose=values[4],fieldWhitelist=fields,grantedAt=c['createdAt'],expiresAt=c['expiresAt'],revokedAt=None,policyVersion='SYNTHETIC_LOCAL_V1',replacedByConsentId=None)
        row('student_consents',id=c['id'],lineage_id=lid,student_user_id=values[0],data_json=js(value))
    for s in g['profileShares']:
        c=idx['consents'][s['consentId']]
        value=dict(shareId=s['id'],shareVersion=1,consentId=c['id'],consentVersion=1,studentUserId=s['studentUserId'],schoolOrgId=c['schoolOrgId'],termId=c['termId'],recipientOrgId=s['recipientOrgId'],proposalItemId=s['proposalItemId'],purpose=c['purpose'],fieldWhitelist=fields,validFrom=s['createdAt'],expiresAt=s['expiresAt'],revokedAt=None,grantedByUserId=staff[c['schoolOrgId']])
        row('profile_shares',id=s['id'],proposal_item_id=s['proposalItemId'],consent_id=c['id'],data_json=js(value))
    for p in g['placements']:
        row('placements',id=p['id'],student_user_id=p['studentUserId'],school_org_id=p['schoolOrgId'],enterprise_org_id=p['enterpriseOrgId'],term_id=p['termId'],demand_id=p['demandId'],cooperation_id=p['cooperationId'],proposal_item_id=p['proposalItemId'],state=p['state'],version=p['version'],effective_at=sqltime(p['effectiveAt']),start_date=p['startDate'],end_date=p['endDate'],approved_at=sqltime(p['approvedAt']),completed_at=sqltime(p['completedAt']),decision_ref=p['decisionRef'])
        row('placement_history',id=uid('placement-history',p['id']),placement_id=p['id'],from_state=None,to_state=p['state'],actor_id=staff[p['schoolOrgId']],reason_code='SYNTHETIC_FIXTURE',decision_ref=p['decisionRef'],operation_id=uid('operation',p['id']),changed_at=sqltime(p['completedAt'] or p['effectiveAt']),actor_kind='USER')
    for c in g['cases']:
        p=idx['placements'][c['placementId']]
        row('internship_cases',id=c['id'],placement_id=p['id'],student_user_id=c['studentUserId'],school_org_id=c['schoolOrgId'],enterprise_org_id=c['enterpriseOrgId'],term_id=c['termId'],state=c['state'],version=c['version'],last_applied_version=p['version'])
        if c['closedAt']:
            proof=dict(caseId=c['id'],placementId=p['id'],caseVersion=c['version'],state=c['state'],decision=c['closeDecision'],decisionRef=decision,reasonCode='SYNTHETIC_FIXTURE',decisionActorUserId=staff[c['schoolOrgId']],schoolOrgId=c['schoolOrgId'],termId=c['termId'],closedAt=c['closedAt'],endDateReached=True,allTasksCompleted=True,allReportsReviewed=True,evaluationPublished=True)
            row('internship_case_closures',case_id=c['id'],case_version=c['version'],proof_json=js(proof),actor_id=staff[c['schoolOrgId']],delegation_id=delegates[c['termId']],delegation_version=1,closed_at=sqltime(c['closedAt']))
    for c in g['cohorts']:row('internship_cohorts',id=c['id'],enterprise_org_id=c['enterpriseOrgId'],school_org_id=c['schoolOrgId'],term_id=c['termId'],code=c['code'],name='Đợt thực hành tổng hợp '+c['code'],version=c['version'])
    for v in g['groups']:
        row('internship_groups',id=v['id'],cohort_id=v['cohortId'],code=v['code'],version=v['version'])
        for case in v['caseIds']:row('internship_cohort_cases',cohort_id=v['cohortId'],case_id=case,group_id=v['id'])
    for a in g['contextAssignments']:
        parent=idx['contextAssignments'].get(a['parentId']);grantor=parent['userId'] if parent else staff[a['schoolOrgId']]
        invitation=uid('mentor-invite',a['id']) if a['kind']=='MENTOR' else None
        if invitation:
            scope=dict(termId=a['termId'],groupIds=[a['groupId']],hrUserId=grantor,validUntil=a['validUntil'],schoolOrgId=a['schoolOrgId'],hrAssignmentId=parent['id'],enterpriseOrgId=a['enterpriseOrgId'])
            row('mentor_invitation_refs',id=invitation,email=email(a['userId']),user_id=a['userId'],token_id=None,hr_user_id=grantor,state='ACCEPTED',version=2,scope_json=js(scope),assignment_ids=js([a['id']]),expires_at=sqltime(a['validFrom']))
        row('internship_context_assignments',id=a['id'],kind=a['kind'],user_id=a['userId'],enterprise_org_id=a['enterpriseOrgId'],school_org_id=a['schoolOrgId'],term_id=a['termId'],group_id=a.get('groupId'),case_id=None,parent_assignment_id=a['parentId'],school_delegation_id=delegates[a['termId']] if not parent else None,granted_by=grantor,decision_ref=decision,invitation_accepted=int(bool(a['invitationAccepted'])),active=1,valid_from=sqltime(a['validFrom']),valid_until=sqltime(a['validUntil']),version=1,mentor_invitation_id=invitation)
    for t in g['tasks']:row('internship_tasks',id=t['id'],group_id=t['groupId'],title=t['title'],description=t['description'],due_at=sqltime(t['dueAt']),priority=t['priority'],late_allowed=int(t['lateAllowed']),version=t['version'])
    for a in g['assignments']:
        row('internship_task_assignments',id=a['id'],task_id=a['taskId'],case_id=a['caseId'],student_user_id=a['studentUserId'],state=a['state'],version=a['version'],current_submission_id=None)
        if a['currentSubmissionId']:deferred.append(dict(table='internship_task_assignments',key=dict(id=a['id']),values=dict(current_submission_id=a['currentSubmissionId'])))
    for s in g['submissions']:
        a=idx['assignments'][s['assignmentId']];t=idx['tasks'][a['taskId']]
        row('internship_submissions',id=s['id'],assignment_id=s['assignmentId'],version_no=s['versionNo'],url=s['url'],note='Bài nộp tổng hợp; URL minh họa chưa được host.',submitted_at=sqltime(s['submittedAt']),late_flag=int(instant(s['submittedAt'])>instant(t['dueAt'])))
    for r in g['reviews']:
        s=idx['submissions'][r['submissionId']];a=idx['assignments'][s['assignmentId']]
        version=next(h['version'] for h in a['history'] if h['at']==r['createdAt'] and h['state'] in ('COMPLETED','REVISION_REQUIRED'))
        row('internship_submission_reviews',id=r['id'],submission_id=s['id'],reviewed_version_no=s['versionNo'],verdict=r['verdict'],comment=r['comment'],reviewer_user_id=r['reviewerUserId'],created_at=sqltime(r['createdAt']),assignment_version=version)
    for c in g['comments']:row('internship_task_comments',id=c['id'],assignment_id=c['assignmentId'],author_user_id=c['authorUserId'],text=c['text'],created_at=sqltime(c['createdAt']))
    for r in g['weeklyReports']:
        row('internship_weekly_reports',id=r['id'],case_id=r['caseId'],week_start=r['weekStart'],due_at=sqltime(r['dueAt']),current_revision_no=r['revisionNo'],version=r['version'])
        row('internship_weekly_report_revisions',report_id=r['id'],revision_no=r['revisionNo'],report_version=r['version'],state=r['state'],completed_work=r['completedWork'],difficulties=r['difficulties'],next_plan=r['nextPlan'],reason_code=None,submitted_at=sqltime(r['submittedAt']),submitted_submicro_nanos=0 if r['submittedAt'] else None,late_flag=int(bool(r['submittedAt']) and instant(r['submittedAt'])>instant(r['dueAt'])))
        if r['reviewedAt']:row('internship_weekly_report_reviews',report_id=r['id'],revision_no=r['revisionNo'],reviewer_user_id=r['reviewerUserId'],comment='Nhận xét tổng hợp: đối chiếu nội dung và câu hỏi còn mở.',reviewed_at=sqltime(r['reviewedAt']),reviewed_submicro_nanos=0)
    for e in g['evaluations']:
        case=idx['cases'][e['caseId']];p=idx['placements'][case['placementId']];template=dict(templateId=uid('rubric',case['termId']),templateVersion=1,criteria=data['rubric']['criteria'])
        weights={s['criterionCode']:Decimal(str(s['weight'])) for s in template['criteria']}
        total=sum(Decimal(str(s['score']))*weights[s['criterionCode']]/Decimal(5) for s in e['scores']).quantize(Decimal('.01'),rounding=ROUND_HALF_UP)
        row('internship_evaluations',id=e['id'],case_id=case['id'],current_version=None,published_version=None)
        for v in range(1,e['version']+1):
            state=['DRAFT','SUBMITTED','PUBLISHED'][v-1]
            snap=dict(evaluationId=e['id'],caseId=case['id'],template=template,scores=e['scores'],total100=float(total),state=state,revisionNo=1,version=v,publishedAt=e['publishedAt'] if state=='PUBLISHED' else None,decisionRef=e['decisionRef'] if state=='PUBLISHED' else None)
            row('internship_evaluation_versions',evaluation_id=e['id'],version=v,revision_no=1,state=state,template_id=template['templateId'],template_version=1,snapshot_json=js(snap),total100=str(total),created_by=e['evaluatorUserId'],created_at=sqltime(e['publishedAt']) if state=='PUBLISHED' else sqltime(p['effectiveAt']))
        deferred.append(dict(table='internship_evaluations',key=dict(id=e['id']),values=dict(current_version=e['version'],published_version=e['version'] if e['state']=='PUBLISHED' else None)))
    scopes={(p['enterpriseOrgId'],p['termId']) for p in g['placements']}
    for enterprise,term in sorted(scopes):row('internship_grade_visibility',enterprise_org_id=enterprise,term_id=term,scope_key='ORGANIZATION_TERM',case_id=None,enabled=1,version=1)
