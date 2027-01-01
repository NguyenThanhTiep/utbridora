import sys,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from firefox_trust import paths
class FirefoxScope(unittest.TestCase):
 def test_existing_profile_never_adopted(self):
  with tempfile.TemporaryDirectory() as directory:
   run=Path(directory);profile=run/'private/firefox-11111111-1111-1111-1111-111111111111';profile.mkdir(parents=True)
   with self.assertRaisesRegex(RuntimeError,'Existing'):paths(run,profile,run/'browser-cache')
 def test_foreign_profile_rejected_before_loading_nss(self):
  with tempfile.TemporaryDirectory() as directory:
   run=Path(directory)
   with self.assertRaisesRegex(RuntimeError,'Only a new owned'):paths(run,run/'foreign/firefox-11111111-1111-1111-1111-111111111111',run/'browser-cache')
 def test_foreign_nss_rejected_before_loading_a_library(self):
  with tempfile.TemporaryDirectory() as directory:
   run=Path(directory)
   with self.assertRaisesRegex(RuntimeError,'NSS must come'):paths(run,run/'private/firefox-11111111-1111-1111-1111-111111111111',run/'foreign-nss')
if __name__=='__main__':unittest.main()
