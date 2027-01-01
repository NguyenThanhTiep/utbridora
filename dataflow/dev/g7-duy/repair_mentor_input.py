"""Explicit additive REHEARSAL prerequisite provisioning; never update existing rows or outputs."""
import json
import uuid
import argparse
from g7 import current, now, write_json
from bootstrap import sql, fingerprint

intent, run = current()
parser = argparse.ArgumentParser()
parser.add_argument('--scope', choices=['REHEARSAL', 'DEMO_INPUT'], default='REHEARSAL')
label = parser.parse_args().scope
suffix = '' if label == 'REHEARSAL' else '-' + label.lower()
scope = next(value for value in json.loads((run / 'fixture-intent.json').read_text(encoding='utf-8'))['scopes'] if value['label'] == label)
marker = run / ('mentor-input-repair' + suffix + '-intent.json')
if marker.exists():
    raise RuntimeError('Repair intent exists; inspect actual rows/result before any retry')
ids = {kind: str(uuid.uuid4()) for kind in ['COORDINATOR', 'HR', 'MENTOR']}
decision = 'G7_DUY_' + label + '_INTERVAL_REPAIR_01'
proof = {'at': now(), 'runId': intent['runId'], 'ownerId': intent['ownerId'], 'scope': label,
         'decisionRef': decision, 'newAssignmentIds': ids, 'operation': 'LOCAL_SYNTHETIC_PREREQUISITE_INSERT_ONLY',
         'originalAssignmentIds': [scope[key] for key in ['coordinatorAssignment', 'hrAssignment', 'mentorAssignment']],
         'noOutputSeeded': True, 'originalRowsPreserved': True}
write_json(marker, proof)
fingerprint('native', 'before-mentor-input-repair' + suffix)
fingerprint('dataflow', 'before-mentor-input-repair' + suffix)
ns = intent['nativeSchema']
old = {kind: scope[key] for kind, key in [('COORDINATOR','coordinatorAssignment'), ('HR','hrAssignment'), ('MENTOR','mentorAssignment')]}
period = sql('native', f"SELECT CAST(GREATEST(a.valid_from,d.valid_from) AS CHAR),CAST(LEAST(a.valid_until,d.valid_until) AS CHAR) FROM `{ns}`.internship_context_assignments a JOIN `{ns}`.school_delegations d ON d.id=a.school_delegation_id WHERE a.id='{old['COORDINATOR']}' AND a.user_id='{scope['coordinator']}' AND d.id='{scope['delegation']}' AND a.decision_ref='G7_DUY_SYNTHETIC_INPUT';").strip().split('\t')
if len(period) != 2:
    raise RuntimeError('Expected scoped prerequisite absent')
start, end = period
statements = [f'USE `{ns}`;', 'START TRANSACTION;']
for kind in ['COORDINATOR','HR','MENTOR']:
    parent = 'NULL' if kind == 'COORDINATOR' else "'" + ids['COORDINATOR' if kind == 'HR' else 'HR'] + "'"
    statements.append(f"""INSERT INTO internship_context_assignments
      (id,kind,user_id,enterprise_org_id,school_org_id,term_id,group_id,case_id,parent_assignment_id,school_delegation_id,granted_by,decision_ref,invitation_accepted,active,valid_from,valid_until,version)
      SELECT '{ids[kind]}',kind,user_id,enterprise_org_id,school_org_id,term_id,group_id,case_id,{parent},school_delegation_id,granted_by,'{decision}',invitation_accepted,active,'{start}','{end}',1
      FROM internship_context_assignments WHERE id='{old[kind]}' AND kind='{kind}' AND school_org_id='{scope['school']}' AND enterprise_org_id='{scope['enterprise']}' AND term_id='{scope['term']}' AND decision_ref='G7_DUY_SYNTHETIC_INPUT';""")
    statements.append('SELECT ROW_COUNT();')
statements.append('COMMIT;')
counts = sql('native', '\n'.join(statements)).strip().splitlines()
if counts != ['1','1','1']:
    raise RuntimeError('Unexpected insert counts; preserve and inspect, no retry')
fingerprint('native', 'after-mentor-input-repair' + suffix)
fingerprint('dataflow', 'after-mentor-input-repair' + suffix)
proof.update(finishedAt=now(), status='INSERTED_THREE_PREREQUISITES_AWAITING_REAL_AUTHORITY_CHECK', period=period, insertCounts=counts)
write_json(run / ('mentor-input-repair' + suffix + '-result.json'), proof)
print('Inserted three ' + label + ' prerequisite assignments only; original rows and output untouched; browser authority check required')
