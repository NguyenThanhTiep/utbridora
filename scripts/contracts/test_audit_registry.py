"""Add canonical business actions without weakening the protected legacy registry."""
import json
from pathlib import Path
import unittest
from verify_contracts import check_audit_enum, check_runtime_audits
from build_contract_bundle import ROOT, digest, RUNTIME_AUDIT_REGISTRIES


class AuditRegistryTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[2]
        cls.actions = json.loads((root / 'docs/contracts/v1.1/manifest.json').read_text(encoding='utf-8'))['auditActions']
        cls.legacy = {a['action'] for a in cls.actions if a['enumImplemented']}

    def test_canonical_business_actions_are_allowed(self):
        self.assertEqual([], check_audit_enum(self.legacy | {'DEMAND_CHANGED', 'TAXONOMY_CHANGED'}, self.actions))

    def test_missing_legacy_action_is_rejected(self):
        self.assertTrue(check_audit_enum(set(sorted(self.legacy)[1:]), self.actions))

    def test_unknown_action_is_rejected(self):
        self.assertTrue(check_audit_enum(self.legacy | {'UNREGISTERED_EVENT'}, self.actions))

    def test_registered_runtime_extension_preserves_legacy_and_rejects_unknown_names(self):
        allowed={'MEETING_SCHEDULED'}
        self.assertEqual([],check_audit_enum(self.legacy | allowed,self.actions,allowed))
        self.assertTrue(check_audit_enum(self.legacy | {'MEETING_UNREGISTERED'},self.actions,allowed))
        self.assertTrue(check_audit_enum(self.legacy | allowed,self.actions))
        self.assertTrue(check_audit_enum(set(sorted(self.legacy)[1:]) | allowed,self.actions,allowed))

    def runtime_inputs(self):
        return ({'runtimeAuditExtensions':[{'path':p,'sha256':digest(ROOT/p)}for p in RUNTIME_AUDIT_REGISTRIES]},
                (ROOT/'src/main/java/vn/utbridora/auth/audit/WorkflowAuditRegistry.java').read_text(encoding='utf-8'))

    def test_workspace_registry_has_exact_runtime_resource_and_metadata(self):
        manifest,source=self.runtime_inputs();actions,problems=check_runtime_audits(manifest,source)
        self.assertEqual([],problems);self.assertEqual(36,len(actions))
        self.assertTrue({'CAPABILITY_AMENDED','ORG_MANDATE_PERMISSIONS_ADDED','ORG_MANDATE_PERMISSIONS_AMENDED'} <= actions)
        self.assertTrue({'INTERNSHIP_NAME_SHARE_GRANTED','INTERNSHIP_NAME_SHARE_REVOKED'} <= actions)

    def test_runtime_registry_hash_drift_is_rejected(self):
        manifest,source=self.runtime_inputs();manifest['runtimeAuditExtensions'][0]['sha256']='0'*64
        actions,problems=check_runtime_audits(manifest,source)
        self.assertEqual(set(),actions);self.assertTrue(problems)

    def test_runtime_resource_and_private_metadata_drift_are_rejected(self):
        manifest,source=self.runtime_inputs()
        for changed in [source.replace('new Spec("meeting",','new Spec("wrong_owner",',1),
                        source.replace('Set.of("version","scheduleVersion")','Set.of("version","scheduleVersion","privateNote")',1)]:
            with self.subTest(changed=changed!=source):
                self.assertTrue(check_runtime_audits(manifest,changed)[1])


if __name__ == '__main__':
    unittest.main()
