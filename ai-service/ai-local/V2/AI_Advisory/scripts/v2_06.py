"""V2-06 — offline policy simulator for the synthetic V2-02 fixture only."""
import argparse, json, math
from datetime import datetime,timedelta,timezone
from pathlib import Path
from copy import deepcopy
from scripts.v2_02 import build
from scripts.v2_03_05 import check

ROOT=Path(__file__).resolve().parents[1]
TTL=timedelta(hours=24)

def validate(doc,base):
    if doc['demo'] is not True or doc['run_id']!=base['run_id'] or doc['demand']!=base['demand']:
        raise ValueError('Sai bộ dữ liệu demo')
    rows=doc['advisory']
    check(rows)
    for row in rows[:-1]:
        s=row['score']
        if type(s) not in (float,int) or not math.isfinite(s) or not -1<=s<=1 or round(s,6)!=s:
            raise ValueError('Điểm không hợp lệ')
    if rows[:-1]!=sorted(rows[:-1],key=lambda x:(-x['score'],x['canonical_order'])):
        raise ValueError('Sai thứ tự')
    for x in base['candidates']:
        if x['result']=='MATCH':
            y=next(r for r in rows if r['id']==x['id'])
            if any(y[k]!=x[k] for k in ('source_version','canonical_order')):
                raise ValueError('Sai phiên bản hoặc thứ tự gốc')
    created=datetime.fromisoformat(doc['created_at'])
    if created.utcoffset() is None:
        raise ValueError('Thiếu múi giờ')
    return created.astimezone(timezone.utc)

def gate(action,user,current,base,created,now,enabled=False):
    if not enabled: return 'OFF'
    if action not in ('create','read','cache','publish'): return 'DENY'
    if user.get('role')!='school' or user.get('school_id')!='S-DEMO': return 'DENY'
    if user.get('purpose')!='SCHOOL_AI_ADVISORY': return 'DENY'
    cap='create' if action in ('create','publish') else 'read'
    if user.get(cap) is not True or user.get('delegated') is not True or user.get('fields') is not True:
        return 'DENY'
    if current.get('run_status')!='COMPLETED': return 'NOT_COMPLETED'
    if current!=base: return 'STALE'
    if now<created: return 'FUTURE'
    if now>=created+TTL: return 'EXPIRED'
    return 'ALLOW'

def simulate(base,created):
    u=dict(role='school',school_id='S-DEMO',purpose='SCHOOL_AI_ADVISORY',
           delegated=True,fields=True,create=True,read=True)
    cases=[]
    def test(name,action,want,delta=timedelta(),state=None,on=True,**change):
        got=gate(action,{**u,**change},base if state is None else state,base,created,created+delta,on)
        print('PASS' if got==want else 'FAIL',name,got)
        cases.append(dict(case=name,actual=got,expected=want))
    test('Mặc định tắt','create','OFF',on=False)
    test('Trường tạo yêu cầu','create','ALLOW')
    test('Trường đọc','read','ALLOW')
    test('Doanh nghiệp tạo','create','DENY',role='enterprise')
    test('Doanh nghiệp đọc','read','DENY',role='enterprise')
    test('Khác trường','read','DENY',school_id='OTHER')
    test('Sai mục đích','create','DENY',purpose='OTHER')
    test('Chỉ được đọc','create','DENY',create=False)
    test('Chỉ được tạo','read','DENY',read=False)
    test('Thu hồi khi xử lý','publish','DENY',delegated=False)
    test('Thu hồi khi đọc cache','cache','DENY',read=False)
    test('Thiếu quyền đọc trường dữ liệu','read','DENY',fields=False)
    test('Run chưa xong','create','NOT_COMPLETED',state=dict(base,run_status='RUNNING'))
    newer=deepcopy(base)
    newer['candidates'][0]['source_version']='T2-demo-2'
    test('T2 đổi phiên bản','cache','STALE',state=newer)
    newer=deepcopy(base)
    newer['demand']['source_version']='T5-demo-2'
    test('T5 đổi phiên bản','read','STALE',state=newer)
    test('Ngay trước 24 giờ','cache','ALLOW',TTL-timedelta(microseconds=1))
    test('Đúng 24 giờ','read','EXPIRED',TTL)
    test('Cache sau 24 giờ','cache','EXPIRED',TTL+timedelta(seconds=1))
    test('Thời gian bất hợp lệ','read','FUTURE',-timedelta(seconds=1))
    return u,cases

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--demo',action='store_true')
    ap.add_argument('--input',type=Path)
    a=ap.parse_args()
    if not a.demo:
        print('OFF | Chỉ chạy với --demo')
        return
    folder=ROOT/'outputs'
    p=a.input or max(folder.glob('demo_advisory_*.json'),default=None)
    if not p or not p.is_file(): ap.error('Không thấy kết quả V2-03 đến V2-05')
    doc=json.loads(p.read_text(encoding='utf-8-sig'))
    base=build()
    current=json.loads((ROOT/'data/demo_v2_02.json').read_text(encoding='utf-8-sig'))
    created=validate(doc,base)
    u,cases=simulate(base,created)
    now=datetime.now(timezone.utc)
    decision=gate('read',u,current,base,created,now,True)
    passed=sum(t['actual']==t['expected'] for t in cases)
    out=folder/now.strftime('demo_policy_%Y%m%d_%H%M%S_%f.json')
    with out.open('x',encoding='utf-8') as f:
        json.dump(dict(simulation=True,input=p.name,created_at=created.isoformat(),
            expires_at=(created+TTL).isoformat(),checked_at=now.isoformat(),
            simulated_school_read=decision,tests=cases),f,ensure_ascii=False,indent=2)
    print(f'V2-06 | DEMO | {passed}/{len(cases)} | Quyền đọc giả lập hiện tại: {decision}')
    print('Hết hạn theo giờ Việt Nam:',(created+TTL).astimezone(timezone(timedelta(hours=7))).isoformat())
    print(out)
    if passed!=len(cases): raise SystemExit(1)

if __name__=='__main__':
    main()
