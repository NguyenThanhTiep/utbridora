import datetime as dt
from pathlib import Path
import sys,unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from authority import plan_change,instant

class RenewalBoundary(unittest.TestCase):
    def setUp(self):
        self.clock=instant('2027-01-01T00:00:00Z')
    def plan(self,old='2027-01-02T03:00:57Z',target='2027-01-02T17:00:00Z',version=1,expected=1):
        return plan_change(old,target,version,expected,'2027-01-03T03:00:57Z','2027-01-08T03:00:57Z',self.clock)
    def test_approved_extension(self):self.assertEqual(self.plan(),'EXTEND_GATEWAY_ONLY')
    def test_rerun_no_op(self):self.assertEqual(self.plan(old='2027-01-02T17:00:00Z'),'NO_OP')
    def test_stale_cas(self):
        with self.assertRaisesRegex(ValueError,'STALE_VERSION'):self.plan(version=2)
    def test_longer_is_not_shortened(self):self.assertEqual(self.plan(old='2027-01-02T18:00:00Z'),'LONGER_CURRENT_EXPIRY_PRESERVED')
    def test_expired_target_rejected(self):
        with self.assertRaises(ValueError):self.plan(target='2026-12-31T17:00:00Z')
    def test_independent_lease_not_bypassed(self):
        with self.assertRaises(ValueError):self.plan(target='2027-01-04T17:00:00Z')
    def test_vietnam_end_is_exclusive(self):
        end=instant('2027-01-03T00:00:00+07:00')
        self.assertEqual(end,instant('2027-01-02T17:00:00Z'))
        self.assertLess(instant('2027-01-02T23:59:59.999999+07:00'),end)

if __name__=='__main__':unittest.main()
