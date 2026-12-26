"""UT.Bridora V2-08 • offline regression on synthetic results."""
import argparse,json,webbrowser,tempfile
from contextlib import redirect_stdout
from io import StringIO
from datetime import datetime,timezone,timedelta
from pathlib import Path
from html import escape
from unittest.mock import patch
from scripts import v2_07 as ui
from scripts.v2_06 import ROOT,TTL,validate,simulate,build
from scripts.v2_03_05 import run
import numpy as np

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--demo',action='store_true')
    parser.add_argument('--open',action='store_true')
    args=parser.parse_args()
    if not args.demo:
        print('OFF | Dùng --demo với dữ liệu giả lập')
        return
    folder=ROOT/'outputs'
    path=max(folder.glob('demo_advisory_*.json'),default=None)
    if not path:
        parser.error('Thiếu demo_advisory. Chạy scripts.v2_03_05 --demo trước.')
    base=build()
    raw=path.read_bytes()
    doc=json.loads(raw.decode('utf-8-sig'))
    try:
        created=validate(doc,base)
    except Exception as exc:
        raise SystemExit('FAIL | Kết quả đầu vào không hợp lệ: '+str(exc))
    now=datetime.now(timezone.utc)
    with redirect_stdout(StringIO()):
        _,cases=simulate(base,created)
    def test(name,ok):
        cases.append(dict(case=name,actual='PASS' if ok else 'FAIL',expected='PASS'))
    rows=doc['advisory']
    test('Đúng mô hình và kích thước',doc['model']=='bge-m3:latest' and doc['dimension']==1024)
    test('Toàn bộ MATCH, không có FAIL hoặc UNKNOWN',len(rows)==6 and {r['id'] for r in rows}=={x['id'] for x in base['candidates'] if x['result']=='MATCH'})
    test('Thứ tự gốc còn nguyên',all(base['candidates'][r['canonical_order']-1]['id']==r['id'] for r in rows))
    test('Thứ hạng và điểm giảm dần, đồng điểm theo thứ tự gốc',rows[:-1]==sorted(rows[:-1],key=lambda r:(-r['score'],r['canonical_order'])) and [r['rank'] for r in rows[:-1]]==list(range(1,6)))
    test('Thiếu nội dung giữ null',rows[-1]['id']=='DEMO-06' and rows[-1]['rank'] is None and rows[-1]['score'] is None)
    def encode(texts):
        v=np.zeros((len(texts),1024))
        v[0,0]=1
        for i in range(1,len(texts)):
            v[i,:2]=[3,4] if i==1 else [0,1]
        return v
    snapshot=json.dumps(base)
    trial=run(base,encode)
    test('Cosine 3/5 và thứ tự đồng điểm trên vector mô phỏng',[(r['id'],r['score']) for r in trial[:2]]==[('DEMO-01',0.6),('DEMO-03',0.6)])
    test('Hàm xếp hạng giữ nguyên đầu vào',snapshot==json.dumps(base))
    for desc,fn in [('thiếu vector',lambda t:encode(t)[:-1]),('vector rỗng',lambda t:encode(t)*0),('giá trị NaN',lambda t:np.full_like(encode(t),np.nan))]:
        try: run(base,fn)
        except ValueError: test('Từ chối '+desc,True)
        else: test('Từ chối '+desc,False)
    with tempfile.TemporaryDirectory() as tmp,patch.object(ui,'ROOT',Path(tmp)):
        d=Path(tmp)/'data'
        d.mkdir()
        f=d/'demo_v2_02.json'
        f.write_text(json.dumps(base),encoding='utf8')
        status,page,_=ui.load(path,created+timedelta(seconds=1))
        test('V2-07 hiển thị đủ sáu dòng đúng điểm theo JSON',status=='ALLOW' and page.count('<tr>')==7 and all(r['id'] in page and (r['score'] is None or format(r['score'],'.6f') in page) for r in rows))
        test('V2-07 chặn đúng 24 giờ',ui.load(path,created+TTL)[:2]==('EXPIRED',''))
        f.write_text(json.dumps(dict(base,run_id='OTHER')),encoding='utf8')
        test('V2-07 chặn nguồn thay đổi',ui.load(path,created)[:2]==('STALE',''))
    state=ui.load(path,now)[0]
    test('Tệp xếp hạng không thay đổi',path.read_bytes()==raw)
    passed=sum(c['actual']==c['expected'] for c in cases)
    total=len(cases)
    summary=f'{passed}/{total} ca kỹ thuật đạt'
    result=folder/now.strftime('v2_08_%Y%m%d_%H%M%S_%f')
    result.mkdir()
    (result/'tests.json').write_text(json.dumps(dict(demo=True,source=path.name,checked_at=now.isoformat(),current_access=state,passed=passed,total=total,quality='NOT_EVALUATED',cases=cases),ensure_ascii=False,indent=2),encoding='utf8')
    html="""<!doctype html><html lang=vi><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>UT.Bridora • Kiểm thử V2</title>
<style>body{margin:3% auto;max-width:900px;padding:2%;font:16px/1.5 system-ui;color:#18344d}b,h2{color:#006957}table{width:100%;border-collapse:collapse}th,td{text-align:left;border-bottom:1px solid #dae6ee;padding:8px}th{background:#18344d;color:white}aside{background:#eff6f5;padding:16px}.bad{background:#ffe0db}</style><b>UT.BRIDORA / V2-08 • DEMO</b>"""
    html+=f'<h1>{summary}</h1><p>{escape(path.name)} · Quyền đọc giả lập tại lúc kiểm tra <b>{escape(state)}</b></p><aside>Kiểm tra logic trên dữ liệu giả lập và kết quả đã lưu. Chưa đo chất lượng xếp hạng so với thứ tự gốc. Chưa kết nối phân quyền thật.</aside>'
    for title,group in [('Quyền và thời hạn',cases[:19]),('Dữ liệu, xếp hạng và hiển thị',cases[19:])]:
        html+=f'<h2>{title}</h2><table><tr><th>Ca thử</th><th>Mong đợi</th><th>Thực tế</th></tr>'
        for c in group:
            cls='' if c['expected']==c['actual'] else 'bad'
            html+=f'<tr class="{cls}"><td>{escape(c["case"])}</td><td>{escape(c["expected"])}</td><td>{escape(c["actual"])}</td></tr>'
        html+='</table>'
    report=result/'report.html'
    report.write_text(html+'</html>',encoding='utf8')
    print('V2-08 |',summary,'| Quyền đọc giả lập:',state)
    print(report)
    if args.open: webbrowser.open(report.as_uri())
    return int(passed!=total)
if __name__=='__main__': raise SystemExit(main())
