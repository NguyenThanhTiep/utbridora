import sys,unittest
from pathlib import Path
import json,tempfile
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from network_plan import choose_subnets,plan_networks
class NetworkPlan(unittest.TestCase):
 def test_routes_and_networks_are_excluded(self):
  self.assertEqual(choose_subnets(['0.0.0.0/0','10.253.0.0/24','172.17.0.0/16'],2),['10.253.1.0/28','10.253.1.16/28'])
 def test_no_guess_when_private_range_routed(self):
  with self.assertRaises(RuntimeError):choose_subnets(['10.0.0.0/8'],1)
 def test_four_small_distinct_networks(self):
  values=choose_subnets([],4);self.assertEqual(len(set(values)),4);self.assertTrue(all(value.endswith('/28') for value in values))
 def test_docker_null_ipam_is_metadata_not_a_subnet(self):
  with tempfile.TemporaryDirectory() as directory,patch('network_plan.subprocess.check_output',side_effect=['net-id',json.dumps([{'Name':'none','IPAM':{'Config':None}}]),'[]']):
   plan_networks({'project':'synthetic','ownerId':'owner','runId':'run'},Path(directory))
   self.assertEqual(len(json.loads((Path(directory)/'mode-network-ipam.json').read_text())['networks']),4)
 def test_existing_network_is_pinned_without_overriding_its_compose_definition(self):
  existing={'Name':'synthetic_native-data','Id':'retained','Labels':{'com.docker.compose.project':'synthetic','com.docker.compose.network':'native-data'},'IPAM':{'Config':[{'Subnet':'172.30.0.0/16'}]}}
  with tempfile.TemporaryDirectory() as directory,patch('network_plan.subprocess.check_output',side_effect=['net-id',json.dumps([existing]),'[]']):
   plan_networks({'project':'synthetic','ownerId':'owner','runId':'run'},Path(directory))
   self.assertNotIn('native-data',json.loads((Path(directory)/'mode-network-ipam.json').read_text())['networks'])
if __name__=='__main__':unittest.main()
