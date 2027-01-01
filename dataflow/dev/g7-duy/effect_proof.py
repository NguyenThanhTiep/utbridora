"""Read-only metadata/counts for the owned synthetic G7 scopes. No payloads or secrets."""
import json
from g7 import current, now, write_json
from bootstrap import sql

intent, run = current()
n, d = intent['nativeSchema'], intent['dataflowSchema']
plan = json.loads((run / 'fixture-intent.json').read_text(encoding='utf-8'))
proof = {'at': now(), 'runId': intent['runId'], 'scopes': []}
proof['nativeOperationCounts'] = sql('native', f'SELECT operation_code,state,response_status,COUNT(*) FROM `{n}`.operation_records GROUP BY operation_code,state,response_status;').strip().splitlines()
for scope in plan['scopes']:
    case, root = scope['caseId'], scope['root']
    reports = sql('native', f"SELECT r.id,r.version,r.current_revision_no,v.revision_no,v.report_version,v.state FROM `{n}`.internship_weekly_reports r JOIN `{n}`.internship_weekly_report_revisions v ON v.report_id=r.id WHERE r.case_id='{case}' ORDER BY v.revision_no;").strip().splitlines()
    review_count = sql('native', f"SELECT COUNT(*) FROM `{n}`.internship_weekly_report_reviews v JOIN `{n}`.internship_weekly_reports r ON r.id=v.report_id WHERE r.case_id='{case}';").strip()
    sync = sql('dataflow', f"SELECT record_kind,COALESCE(action,'-'),COALESCE(command_state,'-'),COUNT(*) FROM `{d}`.report_sync WHERE scope_key='{root}' GROUP BY record_kind,action,command_state;").strip().splitlines()
    snapshots = sql('dataflow', f"SELECT COUNT(*) FROM `{d}`.confirmed_weekly_snapshot WHERE scope_key='{root}';").strip()
    audits = sql('dataflow', f"SELECT event_type,outcome,COUNT(*) FROM `{d}`.audit_log WHERE scope_key='{root}' GROUP BY event_type,outcome;").strip().splitlines()
    ledgers = []
    for row in reports:
        report_id = row.split('\t')[0]
        ledgers = sql('native', f"SELECT operation_code,state,response_status,COUNT(*) FROM `{n}`.operation_records WHERE effect_ref='{report_id}' GROUP BY operation_code,state,response_status;").strip().splitlines()
    proof['scopes'].append({'label': scope['label'], 'caseId': case, 'nativeReportRevisionRows': reports,
        'reviewCount': int(review_count), 'snapshots': int(snapshots), 'syncRecordCounts': sync,
        'dataflowAuditEventCounts': audits, 'nativeReportLedgerCounts': ledgers})
write_json(run / 'resume-effect-proof.json', proof)
print(json.dumps(proof, ensure_ascii=False))
