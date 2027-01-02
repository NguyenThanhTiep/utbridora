"""Compatibility entrypoint: resume pinned resources after authorized descendant commits."""
import subprocess
from g7 import ROOT,current,git
from lifecycle import start

if __name__=='__main__':
    intent,run=current()
    if subprocess.run(['git','merge-base','--is-ancestor',intent['commit'],'HEAD'],cwd=ROOT,capture_output=True).returncode:
        raise RuntimeError('Current source must descend from runtime source; historical inventory retained')
    if git('remote','get-url','origin') not in ['https://github.com/NguyenThanhTiep/utbridora.git','git@github.com:NguyenThanhTiep/utbridora.git']:
        raise RuntimeError('Approved repository required')
    start() # Exact IDs/images/mounts/caps/owner/UUID, expiry, migration validate/no-op; never seed/recreate.
