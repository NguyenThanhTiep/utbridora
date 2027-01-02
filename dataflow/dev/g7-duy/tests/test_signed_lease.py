import copy,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from authority_documents import renewed_payload

class SignedLeaseTest(unittest.TestCase):
    def test_signed_times_use_required_utc_z_instead_of_offset(self):
        value=renewed_payload({'version':1},'2027-01-03T13:00:00+07:00','2027-01-01T13:00:00+07:00')
        self.assertEqual(value['expiresAt'],'2027-01-03T06:00:00Z')
        self.assertEqual(value['issuedAt'],'2027-01-01T06:00:00Z')
    def test_identity_body_scope_revoke_and_original_are_preserved(self):
        old={'version':4,'evidenceId':'stable-evidence','body':{'works':['A']},'scope':{'root':'owned-root'},'revoked':False}
        before=copy.deepcopy(old);value=renewed_payload(old,'2027-01-03T06:00:00Z','2027-01-01T06:00:00Z')
        self.assertEqual(old,before);self.assertEqual(value['version'],5)
        for key in ['evidenceId','body','scope','revoked']:self.assertEqual(value[key],old[key])

if __name__=='__main__':unittest.main()
