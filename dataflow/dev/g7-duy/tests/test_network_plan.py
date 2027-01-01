import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from network_plan import choose_subnets
class NetworkPlan(unittest.TestCase):
 def test_routes_and_networks_are_excluded(self):
  self.assertEqual(choose_subnets(['0.0.0.0/0','10.253.0.0/24','172.17.0.0/16'],2),['10.253.1.0/28','10.253.1.16/28'])
 def test_no_guess_when_private_range_routed(self):
  with self.assertRaises(RuntimeError):choose_subnets(['10.0.0.0/8'],1)
 def test_four_small_distinct_networks(self):
  values=choose_subnets([],4);self.assertEqual(len(set(values)),4);self.assertTrue(all(value.endswith('/28') for value in values))
if __name__=='__main__':unittest.main()
