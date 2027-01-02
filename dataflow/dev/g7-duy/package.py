"""Export only tested images and committed public source. Never export runtime or volumes."""
import argparse,datetime as dt,gzip,hashlib,io,json,shutil,subprocess,tarfile
from pathlib import Path
from g7 import ROOT,current,write_json,now
from source_identity import source_digest

def sha(path):
    value=hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda:stream.read(1024*1024),b''):value.update(chunk)
    return value.hexdigest()

def scan_stream(stream,secrets):
    overlap=max(map(len,secrets),default=1)-1;tail=b''
    for chunk in iter(lambda:stream.read(1024*1024),b''):
        content=tail+chunk
        if any(secret in content for secret in secrets):raise RuntimeError('Private material in image; bundle quarantined')
        tail=content[-overlap:] if overlap else b''

def scan_layers(archive,secrets):
    layers=0
    with tarfile.open(archive,'r:') as outer:
        for member in outer:
            if not member.isfile():continue
            with outer.extractfile(member) as raw:
                header=raw.read(4);raw.seek(0)
                if header[:2]==b'\x1f\x8b':
                    with gzip.GzipFile(fileobj=raw) as expanded:scan_stream(expanded,secrets)
                    layers+=1
                else:scan_stream(raw,secrets)
    return layers

def main(destination):
    intent,run=current();target=Path(destination).resolve()
    if target.exists():raise RuntimeError('Export destination exists; never overwrite a handoff')
    target.mkdir(parents=True)
    snapshot=json.loads((run/'resources.json').read_text(encoding='utf-8'))['after']
    images={pin['service']:pin['image'] for pin in snapshot}
    head=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    tree=subprocess.check_output(['git','rev-parse','HEAD^{tree}'],cwd=ROOT,text=True).strip()
    # Secret canaries from this run are compared in-memory; never printed or put in the manifest.
    secrets=[v.encode() for v in json.loads((run/'private/credentials.json').read_text(encoding='utf-8')).values() if isinstance(v,str)]
    accounts=json.loads((run/'private/database-accounts.json').read_text(encoding='utf-8'))
    secrets += [account['password'].encode() for roles in accounts.values() for account in roles.values()]
    secrets += [(run/f'private/{side}-db/root-password').read_bytes() for side in ['native','dataflow']]
    secrets += [p.read_bytes() for p in (run/'private/ca').glob('*.der') if not p.name.endswith('-public.der')]
    configs={}
    for image in sorted(set(images.values())):
        config=json.loads(subprocess.check_output(['docker','image','inspect',image],text=True))[0]
        raw=json.dumps(config).encode()
        if any(secret in raw for secret in secrets):raise RuntimeError('Secret in image configuration; publication blocked')
        history=subprocess.check_output(['docker','history','--no-trunc','--format','{{json .}}',image])
        if any(secret in history for secret in secrets):raise RuntimeError('Secret in image history; publication blocked')
        configs[image]={'os':config['Os'],'architecture':config['Architecture'],'layers':config['RootFS']['Layers']}
    archive=target/'g7-images.tar'
    subprocess.run(['docker','image','save','--output',str(archive),*sorted(set(images.values()))],check=True)
    # Scan every saved byte for actual run secrets, with overlap across chunks; no extraction.
    with archive.open('rb') as stream:
        scan_stream(stream,secrets)
    expanded_layers=scan_layers(archive,secrets)
    manifest={'format':'g7-image-bundle-v1','createdAt':now(),'sourceCommit':head,'sourceTree':tree,'sourceDigest':source_digest(),
        'platform':'linux/amd64','images':images,'imageMetadata':configs,'imageTar':archive.name,'imageTarBytes':archive.stat().st_size,
        'imageTarSha256':sha(archive),'containsVolumes':False,'containsRuntimeCredentials':False,
        'expandedCompressedLayersScanned':expanded_layers,
        'offlineVerified':False,'dependencies':'Git, PowerShell, Docker Desktop, Python3.11+, Node24+; browser packages may need network'}
    bundle=target/'utbridora-g7.bundle'
    subprocess.run(['git','bundle','create',str(bundle),'HEAD','refs/heads/feature/utb-dataflow-g7-duy'],cwd=ROOT,check=True)
    subprocess.run(['git','bundle','verify',str(bundle)],cwd=ROOT,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
    manifest['sourceBundle']={'name':bundle.name,'bytes':bundle.stat().st_size,'sha256':sha(bundle)}
    for name in ['compose.g7-dev.yaml','g7-demo.ps1','g7-demo.cmd','load-images.ps1']:
        shutil.copyfile(ROOT/'dataflow/dev/g7-duy'/name,target/name)
    (target/'README.txt').write_text('G7 Docker DEV — local handoff, not a deployment.\nVerify manifest SHA-256 before load.\nClone utbridora-g7.bundle into a NEW folder, set origin to the approved GitHub URL, pin sourceCommit.\nRun load-images.ps1 from this bundle, then run the source checkout g7-demo.cmd demo -Images <absolute manifest.json>.\nRequires the host prerequisites in G7_OWNER_QUICK_START.md. Browser/dependency downloads may require network. Offline is NOT claimed.\nNo credentials, DB dumps or data volumes are included. Fresh generates new keys/UUIDs; never use fresh to bypass expiry of an existing project.\n',encoding='utf-8')
    write_json(target/'manifest.json',manifest)
    checks=[]
    for path in sorted(target.iterdir()):
        if path.is_file():checks.append(sha(path)+'  '+path.name)
    (target/'SHA256SUMS.txt').write_text('\n'.join(checks)+'\n',encoding='ascii')
    write_json(run/'FINAL-R1/image-bundle.json',{'path':str(target),'manifest':manifest,'checksums':checks})
    print(json.dumps({'path':str(target),'bytes':archive.stat().st_size,'sha256':manifest['imageTarSha256'],'sourceCommit':head,'offlineVerified':False}))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('destination');args=parser.parse_args();main(args.destination)
