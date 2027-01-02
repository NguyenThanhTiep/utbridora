"""Trust this run's public CA in one new Firefox profile using its bundled NSS, never host trust."""
import argparse,ctypes,hashlib,json,os,re
from pathlib import Path
from g7 import current,no_links
if os.environ.get("UTB_GATEC_RUN"):
    import gatec_adapter
    current=gatec_adapter.current
    if Path(os.environ["UTB_GATEC_RUN"]).resolve()!=gatec_adapter.RUN:raise RuntimeError("GateC Firefox run mismatch")

def paths(run,profile,nss_dir):
    profile=Path(profile).resolve();nss_dir=Path(nss_dir).resolve();run=run.resolve()
    if profile.parent!=run/'private' or not re.fullmatch(r'firefox-[a-f0-9-]{36}',profile.name):raise RuntimeError('Only a new owned Firefox profile is allowed')
    if profile.exists():raise RuntimeError('Existing browser profiles are never adopted')
    if not nss_dir.is_relative_to(run/'browser-cache'):raise RuntimeError('NSS must come from this run browser cache')
    no_links(nss_dir);no_links(profile.parent)
    for name in ['firefox.exe','nss3.dll']:
        if not (nss_dir/name).is_file():raise RuntimeError('Owned Windows Firefox/NSS distribution required')
    return profile,nss_dir

def trust(profile,nss_dir):
    if os.name!='nt':raise RuntimeError('This scoped NSS adapter is Windows-only')
    intent,run=current();profile,nss_dir=paths(run,profile,nss_dir)
    ca=run/'private/ca/ca.pem';no_links(ca);data=ca.read_bytes()
    if b'PRIVATE KEY' in data or not data.startswith(b'-----BEGIN CERTIFICATE-----'):raise RuntimeError('Public CA certificate required')
    profile.mkdir()
    class CertTrust(ctypes.Structure):_fields_=[('ssl',ctypes.c_uint),('email',ctypes.c_uint),('objects',ctypes.c_uint)]
    dll_dir=os.add_dll_directory(str(nss_dir));nss=ctypes.CDLL(str(nss_dir/'nss3.dll'))
    def bind(name,args,result):
        function=getattr(nss,name);function.argtypes=args;function.restype=result;return function
    ptr=ctypes.c_void_p;chars=ctypes.c_char_p;integer=ctypes.c_int;trustptr=ctypes.POINTER(CertTrust)
    init=bind('NSS_InitReadWrite',[chars],integer);shutdown=bind('NSS_Shutdown',[],integer)
    getdb=bind('CERT_GetDefaultCertDB',[],ptr);decode=bind('CERT_DecodeCertFromPackage',[chars,integer],ptr)
    getslot=bind('PK11_GetInternalKeySlot',[],ptr);needpin=bind('PK11_NeedUserInit',[ptr],integer)
    initpin=bind('PK11_InitPin',[ptr,chars,chars],integer);freeslot=bind('PK11_FreeSlot',[ptr],None)
    importcert=bind('PK11_ImportCert',[ptr,ptr,ctypes.c_ulong,chars,integer],integer)
    decodetrust=bind('CERT_DecodeTrustString',[trustptr,chars],integer)
    changetrust=bind('CERT_ChangeCertTrust',[ptr,ptr,trustptr],integer)
    find=bind('CERT_FindCertByNickname',[ptr,chars],ptr);gettrust=bind('CERT_GetCertTrust',[ptr,trustptr],integer)
    destroy=bind('CERT_DestroyCertificate',[ptr],None)
    def ok(code,step):
        if code!=0:raise RuntimeError('NSS profile CA operation failed: '+step)
    initialized=False;certificate=None;slot=None;found=None
    try:
        ok(init(('sql:'+str(profile)).encode('utf-8')),'init');initialized=True
        slot=getslot()
        if not slot:raise RuntimeError('NSS internal profile slot unavailable')
        if needpin(slot):ok(initpin(slot,None,b''),'initialize new empty profile slot')
        certificate=decode(data,len(data))
        if not certificate:raise RuntimeError('NSS could not decode this public CA')
        nickname=('G7-'+intent['ownerId']).encode('ascii');db=getdb();flags=CertTrust()
        ok(decodetrust(ctypes.byref(flags),b'CT,,'),'decode CA trust')
        ok(importcert(slot,certificate,0,nickname,0),'import public certificate')
        ok(changetrust(db,certificate,ctypes.byref(flags)),'set SSL CA trust')
        found=find(db,nickname);readback=CertTrust()
        if not found:raise RuntimeError('NSS CA readback unavailable')
        ok(gettrust(found,ctypes.byref(readback)),'read trust')
        if (readback.ssl,readback.email,readback.objects)!=(flags.ssl,0,0):raise RuntimeError('NSS CA trust readback differs')
    finally:
        if found:destroy(found)
        if certificate:destroy(certificate)
        if slot:freeslot(slot)
        if initialized:ok(shutdown(),'shutdown')
        dll_dir.close()
    print(json.dumps({'trust':'OWNED_CA_FIREFOX_PROFILE_ONLY','caSha256':hashlib.sha256(data).hexdigest(),'globalTrustChanged':False,'ignoreTlsErrors':False}))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--profile',required=True);parser.add_argument('--nss-dir',required=True);args=parser.parse_args();trust(args.profile,args.nss_dir)
