"""Fault-injection tests for the PowerShell launcher. No Docker engine is contacted."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
MOCK = r'''
import json, os, sys
from pathlib import Path
a=sys.argv[1:]; state=Path(os.environ['MOCK_DOCKER_STATE']); log=state/'calls.jsonl'
with log.open('a') as f:f.write(json.dumps(a)+'\n')
mode=os.environ['MOCK_FAIL']; command=' '.join(a)
if a[:1]==['info']:print('linux');sys.exit(0)
if 'logs' in a:print('Mock owned startup failure retained before rollback');sys.exit(0)
if '--preflight' in a and mode=='preflight':sys.exit(1)
if 'DATASET_IMPORT_APPROVAL=EMPTY_SCHEMA_ONLY_20261128' in a and mode=='import':sys.exit(1)
if 'exec' in a and 'bridora-verify-local-backup.sh' in command and mode=='verify':sys.exit(1)
if 'up' in a and '--wait-timeout' in a and mode in ('after_reset','rollback') and not (state/'failed').exists():
    (state/'failed').touch();sys.exit(1)
if 'exec' in a and 'bridora-restore-dataset-backup.sh' in command and mode=='rollback':sys.exit(1)
if 'cp' in a:
    source,destination=a[-2:]
    if source.startswith('mysql:/tmp/before-dataset-reset-'):
        p=Path(destination);p.parent.mkdir(parents=True,exist_ok=True)
        p.write_text('RESTORE_CHECK_PASS_TABLES_AND_ROW_COUNTS_NOT_FULL_APPLICATION_RECOVERY\n' if source.endswith('.txt') else '-- mock single schema SQL\n')
sys.exit(0)
'''


@unittest.skipUnless(os.name == 'nt', 'Windows launcher tests')
class LocalReset(unittest.TestCase):
    def run_case(self, mode):
        with tempfile.TemporaryDirectory(prefix='utb-reset-mock-') as temporary:
            p = Path(temporary)
            (p/'scripts').mkdir()
            shutil.copy(ROOT/'scripts/run-local.ps1', p/'scripts/run-local.ps1')
            (p/'compose.local.yaml').write_text('services: {}\n')
            original = ('LOCAL_HTTP_PORT=8088\nMAILPIT_HTTP_PORT=8026\nLOCAL_MYSQL_PORT=3307\n'
                        'DB_PASSWORD=mock-only\nDB_ROOT_PASSWORD=mock-root-only\n'
                        'BOOTSTRAP_ADMIN_EMAIL=admin@example.test\nBOOTSTRAP_ADMIN_PASSWORD=Mock-admin-20261128!\n'
                        'LOCAL_PORTABLE_DEMO_ENABLED=true\nLOCAL_DATASET_DEMO_ENABLED=false\n'
                        'DEMO_PASSWORD=Mock-demo-20261128!\nCUSTOM_USER_SETTING=preserve-me\n')
            (p/'.env.local').write_text(original)
            (p/'mock.py').write_text(MOCK)
            (p/'docker.cmd').write_text('@echo off\r\n"'+sys.executable+'" "'+str(p/'mock.py')+'" %*\r\n')
            env = dict(os.environ, PATH=str(p)+os.pathsep+os.environ['PATH'], MOCK_DOCKER_STATE=str(p), MOCK_FAIL=mode)
            result = subprocess.run(['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',str(p/'scripts/run-local.ps1'),'-Action','reset-demo'], env=env, capture_output=True, text=True)
            calls = [json.loads(s) for s in (p/'calls.jsonl').read_text().splitlines()]
            commands = [' '.join(a) for a in calls]
            final = (p/'.env.local').read_text()
            return result, commands, final, original

    def test_preflight_failure_preserves_running_database_and_env(self):
        result,calls,final,original=self.run_case('preflight')
        self.assertNotEqual(result.returncode,0)
        self.assertFalse(any(' stop ' in s or 'bridora-reset-dataset-demo.sh' in s for s in calls))
        self.assertEqual(final,original)

    def test_restore_verification_failure_never_resets(self):
        result,calls,final,original=self.run_case('verify')
        self.assertNotEqual(result.returncode,0)
        self.assertFalse(any('bridora-reset-dataset-demo.sh' in s for s in calls))
        self.assertEqual(final,original)

    def test_success_orders_backup_verification_before_reset(self):
        result,calls,final,_=self.run_case('none')
        self.assertEqual(result.returncode,0,result.stdout+result.stderr)
        verify=next(i for i,s in enumerate(calls) if ' exec ' in s and 'bridora-verify-local-backup.sh' in s)
        reset=next(i for i,s in enumerate(calls) if ' exec ' in s and 'bridora-reset-dataset-demo.sh' in s)
        self.assertLess(verify,reset)
        imported=next(i for i,s in enumerate(calls) if 'DATASET_IMPORT_APPROVAL=EMPTY_SCHEMA_ONLY_20261128' in s)
        web=next(i for i,s in enumerate(calls) if ' up ' in s and '--wait-timeout' in s)
        self.assertLess(reset,imported)
        self.assertLess(imported,web)
        self.assertIn('LOCAL_DATASET_DEMO_ENABLED=true',final)
        self.assertIn('LOCAL_PORTABLE_DEMO_ENABLED=false',final)
        self.assertIn('CUSTOM_USER_SETTING=preserve-me',final)
        self.assertIn('LOCAL_FILES_VOLUME_NAME=utbridora-local-dataset-files-',final)

    def test_failure_after_reset_restores_sql_and_original_configuration(self):
        result,calls,final,original=self.run_case('after_reset')
        self.assertNotEqual(result.returncode,0)
        self.assertTrue(any(' exec ' in s and 'bridora-restore-dataset-backup.sh' in s for s in calls))
        log=next(i for i,s in enumerate(calls) if ' logs ' in s)
        restore=next(i for i,s in enumerate(calls) if ' exec ' in s and 'bridora-restore-dataset-backup.sh' in s)
        self.assertLess(log,restore)
        self.assertEqual(final,original)
        self.assertIn('Bo moi CHUA duoc ap dung',result.stdout)

    def test_failed_rollback_is_reported_and_does_not_restart_app(self):
        result,calls,_,_=self.run_case('rollback')
        self.assertNotEqual(result.returncode,0)
        restore=next(i for i,s in enumerate(calls) if ' exec ' in s and 'bridora-restore-dataset-backup.sh' in s)
        self.assertFalse(any(' up ' in s for s in calls[restore+1:]))
        self.assertIn('rollback that bai',result.stdout)

    def test_failed_one_shot_import_restores_original_database_before_web_start(self):
        result,calls,final,original=self.run_case('import')
        self.assertNotEqual(result.returncode,0)
        restore=next(i for i,s in enumerate(calls) if ' exec ' in s and 'bridora-restore-dataset-backup.sh' in s)
        self.assertFalse(any(' up ' in s and '--wait-timeout' in s for s in calls[:restore]))
        self.assertEqual(final,original)


if __name__ == '__main__':
    unittest.main()
