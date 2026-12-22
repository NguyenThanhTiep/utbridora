"""UT.Bridora • V2-07 • Synthetic local demonstration only."""
import argparse,json,secrets,webbrowser
from html import escape
from datetime import datetime,timezone,timedelta
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from scripts.v2_06 import ROOT,TTL,gate,validate,build

def load(path,now=None):
    base=build()
    current=json.loads((ROOT/'data/demo_v2_02.json').read_text(encoding='utf-8-sig'))
    doc=json.loads(path.read_text(encoding='utf-8-sig'))
    created=validate(doc,base)
    user=dict(role='school',school_id='S-DEMO',purpose='SCHOOL_AI_ADVISORY',read=True,delegated=True,fields=True)
    now=now or datetime.now(timezone.utc)
    status=gate('read',user,current,base,created,now,True)
    if status!='ALLOW':
        return status,'',0
    if doc['model']!='bge-m3:latest' or doc['dimension']!=1024:
        raise ValueError('Model')
    end=created+TTL
    fmt=lambda d:d.astimezone(timezone(timedelta(hours=7))).strftime('%d/%m/%Y %H:%M:%S')
    rows=''
    for r in doc['advisory']:
        c=base['candidates'][r['canonical_order']-1]
        score=r['score']
        val=f'{score:.6f}' if score is not None else 'Chưa đủ dữ liệu'
        rows+=f"""<tr><td>{r['rank'] or '—'}</td><td><b>{escape(c['id'])}</b><br>{escape(c['skills'] or 'Chưa có kỹ năng')}</td>
        <td>{escape(c['projects'] or 'Chưa có dự án')}</td><td>{r['canonical_order']}</td><td><b>{val}</b></td></tr>"""
    body=f"""<h1>{escape(base['demand']['title'])}</h1><p>{escape(base['demand']['description'])}</p>
    <section><b>6 hồ sơ MATCH</b><b>5 có điểm</b><b>1 thiếu nội dung</b></section>
    <p>Thứ tự gốc được giữ nguyên trong hệ thống. Bảng gợi ý chỉ hỗ trợ cán bộ nhà trường xem xét.</p>
    <div><table><thead><tr><th>Hạng AI</th><th>Hồ sơ và kỹ năng</th><th>Dự án</th><th>Gốc</th><th>Cosine</th></tr></thead><tbody>{rows}</tbody></table></div>
    <p>DEMO-01 và DEMO-03 đồng điểm nên giữ thứ tự gốc. DEMO-06 chưa có điểm hoặc hạng. Điểm cosine đo độ tương đồng văn bản, không phải xác suất trúng tuyển.</p>
    <footer>BGE-M3 · 1024 chiều · Giờ Việt Nam<br>Tạo lúc {fmt(created)} · Hết hạn {fmt(end)}</footer>"""
    return status,body,min(30,(end-now).total_seconds())

STYLE="""<html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>UT.Bridora • V2-07</title>
<style>body{font:16px/1.5 system-ui;background:#eff5f6;color:#16334b;margin:4% auto;padding:0 4%;max-width:1100px}
main{background:white;border-radius:18px;padding:4%}header,b{color:#00695c}header{font-weight:700;letter-spacing:1px}
section{display:flex;gap:12px;flex-wrap:wrap}section b{padding:12px 20px;background:#e2f5ee;border-radius:10px}
div{overflow:auto}table{border-collapse:collapse;min-width:760px;width:100%}td,th{padding:13px;text-align:left;border-bottom:1px solid #dde6ea}
th{background:#173652;color:white}td:last-child{font-variant-numeric:tabular-nums}footer{color:#536879}</style>
<main><header>UT.BRIDORA &nbsp; / &nbsp; V2-07 &nbsp; · &nbsp; DEMO NHÀ TRƯỜNG</header>"""

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--demo',action='store_true')
    p.add_argument('--open',action='store_true')
    a=p.parse_args()
    if not a.demo:
        print('OFF | Chỉ dành cho dữ liệu giả lập.')
        return
    path=max((ROOT/'outputs').glob('demo_advisory_*.json'),default=None)
    if not path:
        p.error('Không có kết quả. Chạy V2-03 đến V2-05 trước.')
    route='/'+secrets.token_urlsafe(20)
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args): pass
        def do_GET(self):
            if self.path!=route or self.headers.get('Host')!=host:
                return self.send_error(404)
            try:
                status,body,delay=load(path)
            except Exception as exc:
                print('Kiểm tra thất bại:',type(exc).__name__)
                status,body,delay='INVALID','',0
            if status!='ALLOW':
                body=f'<h1>{status}</h1><p>Không hiển thị danh sách. Nếu hết hạn, tạo lại kết quả bằng V2-03 đến V2-05 rồi mở lại V2-07.</p>'
            else:
                body+=f'<script>setTimeout(()=>{{document.body.replaceChildren();location.reload()}},{max(1,int(delay*1000))})</script>'
            payload=(STYLE+body+'</main></html>').encode()
            self.send_response(200 if status=='ALLOW' else 403)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Cache-Control','no-store')
            self.send_header('Referrer-Policy','no-referrer')
            self.send_header('Content-Length',str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
    with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
        host='127.0.0.1:'+str(server.server_port)
        url='http://'+host+route
        print(path.name,url,'Ctrl+C để dừng',sep='\n',flush=True)
        if a.open: webbrowser.open(url)
        try: server.serve_forever()
        except KeyboardInterrupt: pass
if __name__=='__main__': main()
