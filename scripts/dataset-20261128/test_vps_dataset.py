"""Cutover state-machine fault tests. No Docker, filesystem backups or VPS calls."""
from pathlib import Path
import json
import tempfile
import unittest
from vps_dataset import Deployment


class Fake(Deployment):
    def __init__(self, failure=''):
        self.failure=failure;self.events=[];self.work=Path('/private/mock-only')
        self.state={'phase':'READY_NOT_APPLIED','candidate':'owned-new-mysql','mysqlVolume':'new-db','filesVolume':'new-files'}
        self.switched=False
    def guard(self): self.events.append('guard')
    def validate_override(self): self.events.append('validate')
    def check_dataset(self, container, admin=False):
        self.events.append('check-applied' if admin else 'check-candidate')
        if admin and self.failure in ('counts','rollback'): raise RuntimeError('Mock count failure')
    def backup(self,label):
        self.events.append('stop-writers-and-backup')
        if self.failure=='backup': raise RuntimeError('Mock backup failure')
        return Path('/private/mock-only/backup'),{'users':99}
    def verify_backup(self,folder,counts):
        self.events.append('verify-backup')
        if self.failure=='verify': raise RuntimeError('Mock restore check failure')
    def resume_old(self): self.events.append('resume-old')
    def stop_mysql(self): self.events.append('stop-candidate-cleanly')
    def persist(self,phase): self.state['phase']=phase;self.events.append(phase)
    def docker(self,*args,**kw): self.events.append('docker '+' '.join(args));return ''
    def compose(self,*args,**kw): self.events.append('compose '+' '.join(args));return 'new-mysql'
    def start_compose(self,override):
        self.events.append(override.name)
        if override.name.startswith('rollback') and self.failure=='rollback': raise RuntimeError('Mock rollback failure')
    def inspect(self,identity):
        return {'Mounts':[{'Destination':'/var/lib/mysql','Name':'new-db'},{'Destination':'/data/files','Name':'new-files'}]}


class CutoverTests(unittest.TestCase):
    def test_success_requires_backup_restore_counts_and_mounts(self):
        d=Fake();d.apply()
        self.assertEqual(d.state['phase'],'APPLIED_NEW_DATASET')
        self.assertLess(d.events.index('verify-backup'),d.events.index('CUTOVER_STARTED'))
        self.assertLess(d.events.index('check-applied'),d.events.index('APPLIED_NEW_DATASET'))
    def test_backup_failure_never_switches(self):
        d=Fake('backup')
        with self.assertRaises(RuntimeError): d.apply()
        self.assertNotIn('cutover.compose.private.json',d.events)
        self.assertIn('resume-old',d.events)
        self.assertEqual(d.state['phase'],'APPLY_PRECHECK_FAILED_OLD_DATA_RETAINED')
    def test_restore_check_failure_never_stops_candidate_or_switches(self):
        d=Fake('verify')
        with self.assertRaises(RuntimeError): d.apply()
        self.assertFalse(any(e.startswith('docker stop') for e in d.events))
        self.assertNotIn('cutover.compose.private.json',d.events)
    def test_post_cutover_count_failure_rolls_back(self):
        d=Fake('counts')
        with self.assertRaises(RuntimeError): d.apply()
        self.assertLess(d.events.index('verify-backup'),d.events.index('cutover.compose.private.json'))
        self.assertIn('rollback.compose.private.json',d.events)
        self.assertEqual(d.state['phase'],'CUTOVER_FAILED_ROLLED_BACK')
    def test_failed_rollback_stops_public_app_and_preserves_state(self):
        d=Fake('rollback')
        with self.assertRaises(RuntimeError): d.apply()
        self.assertIn('compose stop frontend backend',d.events)
        self.assertEqual(d.state['phase'],'ROLLBACK_REQUIRED_KEEP_ALL_VOLUMES')
    def test_unprepared_candidate_never_applies(self):
        d=Fake();d.state['phase']='PREPARING'
        with self.assertRaises(RuntimeError): d.apply()
        self.assertEqual(d.events,[])


class RuntimeScopeTests(unittest.TestCase):
    def discover(self, mismatch=''):
        with tempfile.TemporaryDirectory() as folder:
            config=Path(folder)/'compose.yaml';config.write_text('services: {}')
            d=Deployment.__new__(Deployment)
            d.args=['--project-name','owned-project','-f',str(config)]
            services=('mysql','backend','frontend'); ids={s:str(i+1)*64 for i,s in enumerate(services)}
            def compose(*a,**kw):
                if a[:2]==('ps','-q'): return ids[a[2]]
                if a[:2]==('config','--hash'): return a[2]+' '+('changed' if mismatch=='hash' else 'same-hash')
                return json.dumps({'services':{s:{'environment':{'KEY':'expected'}} for s in services}})
            def inspect(identity):
                service=next(s for s in services if ids[s]==identity)
                return {'Image':'sha256:'+service,'State':{'Running':True},'Config':{
                    'Env':['KEY='+('changed' if mismatch=='environment' else 'expected')],
                    'Labels':{'com.docker.compose.project':'owned-project','com.docker.compose.config-hash':'same-hash',
                              'com.docker.compose.project.config_files':str(Path(folder) if mismatch=='files' else config)}},
                    'Mounts':[{'Destination':'/var/lib/mysql' if service=='mysql' else '/data/files','Type':'volume','Name':'owned-'+service}],
                    'HostConfig':{'PortBindings':{}}}
            d.compose=compose;d.inspect=inspect
            return d.discover()
    def test_exact_runtime_files_hashes_and_environment_are_required(self):
        self.assertEqual(set(self.discover()),{'mysql','backend','frontend'})
        for mismatch in ('files','hash','environment'):
            with self.subTest(mismatch=mismatch),self.assertRaises(RuntimeError): self.discover(mismatch)


if __name__=='__main__': unittest.main()
