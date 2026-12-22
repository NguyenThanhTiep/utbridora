"""Local synthetic fixture only. No production eligibility changes."""
import argparse,json,os,tempfile
from pathlib import Path
from datetime import datetime,timezone
from urllib.request import Request,build_opener,ProxyHandler
import numpy as np
from scripts.v2_02 import build

ROOT=Path(__file__).resolve().parent.parent
MODEL='bge-m3:latest'

def embed(texts):
    body=json.dumps(dict(model=MODEL,input=texts,truncate=False)).encode()
    req=Request('http://127.0.0.1:11435/api/embed',data=body,headers={'Content-Type':'application/json'})
    with build_opener(ProxyHandler({})).open(req,timeout=120) as response:
        return json.load(response)['embeddings']

def run(data,encode=embed):
    if data!=build() or data.get('demo') is not True or data.get('advisory_enabled') is not False:
        raise ValueError('Chỉ hỗ trợ đúng bộ DEMO V2-02. Không gửi dữ liệu khác.')
    demand=data['demand']
    texts=[demand['title']+'\n'+demand['description']]
    rows=[]
    for c in data['candidates']:
        if c['result']!='MATCH':
            continue
        row={k:c[k] for k in ('id','canonical_order','source_version')}
        row.update(rank=None,score=None)
        rows.append(row)
        text='\n'.join(c[k].strip() for k in ('skills','projects') if c.get(k)).strip()
        if not text:
            row['reason']='MISSING_CONTENT'
            continue
        if text not in texts:
            texts.append(text)
        row['index']=texts.index(text)
    v=np.asarray(encode(texts),dtype=np.float64)
    if v.shape!=(len(texts),1024) or not np.isfinite(v).all():
        raise ValueError('Sai số lượng, kích thước hoặc giá trị vector')
    norms=np.linalg.norm(v,axis=1)
    if not np.isfinite(norms).all() or (norms<=0).any():
        raise ValueError('Vector không hợp lệ')
    v=v/norms[:,None]
    for r in rows:
        if 'index' in r:
            r['score']=round(float(np.clip(v[0]@v[r.pop('index')],-1,1)),6)
    rows.sort(key=lambda r:(r['score'] is None,-(r['score'] or 0),r['canonical_order']))
    for i,r in enumerate(rows,1):
        if r['score'] is not None:
            r['rank']=i
    return rows

def check(rows):
    by={r['id']:r for r in rows}
    if len(rows)!=6 or set(by)!={f'DEMO-{i:02}' for i in range(1,7)}:
        raise ValueError('Sai tập MATCH')
    a,b=by['DEMO-01'],by['DEMO-03']
    if a['score']!=b['score'] or not a['rank']<b['rank']:
        raise ValueError('Sai thứ tự đồng điểm')
    if rows[-1]['id']!='DEMO-06' or rows[-1]['score'] is not None or rows[-1]['rank'] is not None:
        raise ValueError('Sai xử lý thiếu nội dung')
    if [r['rank'] for r in rows]!=[1,2,3,4,5,None]:
        raise ValueError('Sai thứ hạng')

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--demo',action='store_true')
    if not p.parse_args().demo:
        print('OFF | Dùng --demo để chạy thử trên dữ liệu giả lập.')
        return
    data=json.loads((ROOT/'data/demo_v2_02.json').read_text(encoding='utf-8-sig'))
    rows=run(data)
    check(rows)
    now=datetime.now(timezone.utc)
    result=dict(demo=True,run_id=data['run_id'],created_at=now.isoformat(),model=MODEL,
                demand=data['demand'],dimension=1024,advisory=rows)
    folder=ROOT/'outputs'
    folder.mkdir(exist_ok=True)
    target=folder/now.strftime('demo_advisory_%Y%m%d_%H%M%S_%f.json')
    with tempfile.NamedTemporaryFile(mode='w',encoding='utf-8',dir=folder,delete=False) as f:
        json.dump(result,f,ensure_ascii=False,indent=2,allow_nan=False)
    os.replace(f.name,target)
    print('DEMO | BGE-M3 | 1024 chiều | 6 MATCH | 5 có điểm')
    print('Mã          Gốc   Hạng    Cosine')
    for r in rows:
        score='null' if r['score'] is None else format(r['score'],'.6f')
        print(f"{r['id']:12}{r['canonical_order']:<6}{str(r['rank'] or 'null'):<8}{score}")
    print('PASS | Tập MATCH, đồng điểm, thiếu nội dung')
    print(target)

if __name__=='__main__':
    main()
