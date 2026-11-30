"""Export the exact runtime email binding to a private CSV. No DB writes or passwords."""
import argparse
import csv
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess


def export(fixture, target, gmail=None):
    base=Path(fixture)
    manifest=json.loads((base/'manifest.json').read_text())
    raw=(base/'dataset-v1.json.gz').read_bytes()
    if hashlib.sha256(raw).hexdigest()!=manifest['sha256']: raise ValueError('Fixture checksum mismatch')
    data=json.loads(gzip.decompress(raw))
    definitions={t['name']:[c['name'] for c in t['columns']] for t in data['tables']}
    rows={name:[] for name in ('users','memberships')}
    for batch in data['batches']:
        name=batch['table']
        if name in rows: rows[name].extend(dict(zip(definitions[name],r,strict=True)) for r in batch['rows'])
    if gmail and not re.fullmatch(r'[a-z0-9][a-z0-9._-]*@gmail\.com',gmail): raise ValueError('Use a controlled base Gmail without a plus tag')
    directory=Path(target).resolve()
    if (directory/'.git').exists() or any((p/'.git').exists() for p in directory.parents):
        raise ValueError('Private account directory must be outside every Git checkout')
    directory.mkdir(parents=True,exist_ok=True)
    if os.name=='nt':
        actor=subprocess.check_output(['whoami'],text=True).strip()
        subprocess.run(['icacls',str(directory),'/inheritance:r','/grant:r',actor+':(OI)(CI)F','SYSTEM:(OI)(CI)F'],check=True,capture_output=True)
    else: directory.chmod(0o700)
    members={}
    for row in rows['memberships']: members.setdefault(row['user_id'],set()).add(row['role'])
    out=directory/'DATASET_ACCOUNTS.private.csv'
    with out.open('x',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f);writer.writerow(['slot','email','displayName','roles'])
        seen=set()
        for user in rows['users']:
            m=re.fullmatch(r'\$\{DATASET_EMAIL:([a-z0-9][a-z0-9._-]{0,50})\}',user['email'])
            if not m: raise ValueError('Unexpected account placeholder')
            slot=m[1]
            local=gmail.split('@')[0]+'+utb-synth-20261128-v1.'+slot if gmail else 'utb20261128.'+slot
            address=local+('@gmail.com' if gmail else '@demo.utbridora.test')
            if len(local)>64 or address in seen: raise ValueError('Email length or collision')
            seen.add(address);writer.writerow([slot,address,user['display_name'],','.join(sorted(members.get(user['id'],set())))])
    if os.name!='nt':out.chmod(0o600)
    return len(rows['users'])


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--fixture',type=Path,required=True)
    p.add_argument('--private-dir',type=Path,required=True)
    p.add_argument('--gmail-file',type=Path)
    a=p.parse_args()
    gmail=a.gmail_file.read_text(encoding='utf-8-sig').strip().lower() if a.gmail_file else None
    print('PRIVATE_ACCOUNT_CSV_CREATED count='+str(export(a.fixture,a.private_dir,gmail))+' passwords=0 mailSent=0')


if __name__=='__main__': main()
