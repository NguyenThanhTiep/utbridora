"""Rà soát hồ sơ mẫu ngoại tuyến, dùng bộ đọc V8."""
import argparse,json,re,webbrowser
from datetime import datetime
from pathlib import Path
from html import escape as e
from scripts.auto_report_v8 import FIELDS,read,extract,ROOT

def review(path):
    rows,notes=read(path)
    if not rows:
        raise ValueError('Không có lớp chữ đọc được. Cần kiểm tra bản gốc hoặc OCR.')
    fields=extract(rows,notes)
    if not any(k in fields for k in ('Tên doanh nghiệp','Mã doanh nghiệp','Mã minh chứng')):
        raise ValueError('Chưa đủ dấu hiệu nhận diện hồ sơ doanh nghiệp mẫu.')
    checks=[]
    for key in FIELDS:
        values=fields.get(key,[])
        state='Đã trích'
        if not values:
            state='Chưa tìm thấy'
        elif len(values)>1:
            state='Nhiều giá trị'
        else:
            v=values[0]['value']
            if v.casefold() in ('n/a','-','—','chưa có','không có','...'):
                state='Cần bổ sung'
            elif key=='Email' and not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',v):
                state='Kiểm tra định dạng'
            elif key=='Điện thoại' and not re.fullmatch(r'\+?[0-9]{7,15}',re.sub(r'[ ().-]','',v)):
                state='Kiểm tra định dạng'
        checks.append(dict(field=key,state=state,entries=values))
    return dict(file=path.name,notes=notes,checks=checks,attention=[x['field'] for x in checks if x['state']!='Đã trích'])

def page(records):
    out=['''<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Rà soát hồ sơ V1</title>
<style>body{font:16px/1.55 system-ui;color:#16334b;background:#eff5f5;max-width:990px;margin:auto;padding:4%}article{background:white;border-radius:14px;padding:3%;margin:24px 0;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:10px;border-bottom:1px solid #dce5ea;vertical-align:top}summary,b{color:#00695c;cursor:pointer}.warn{color:#923700;background:#fff4db;padding:9px}small{color:#465b69}</style>
<b>UT.BRIDORA / V1 · BỘ MẪU</b><h1>Rà soát hồ sơ doanh nghiệp</h1>
<p>8 trường tham khảo. Mở vị trí nguồn để xem đoạn trích. Mã minh chứng không chứng minh tệp đính kèm tồn tại. Cán bộ trường kiểm tra bản gốc và quyết định.</p>''']
    for r in records:
        out.append('<article><h2>'+e(r['file'])+'</h2>')
        if 'error' in r:
            out.append('<p class="warn">'+e(r['error'])+'</p></article>')
            continue
        a=r['attention']
        out.append('<p class="warn">Cần xem lại · '+e(', '.join(a))+'</p>' if a else '<p>Đã trích 8 trường mẫu. Chưa xác minh tính hợp lệ của hồ sơ.</p>')
        out.extend('<p>'+e(note)+'</p>' for note in r['notes'])
        out.append('<table><tr><th>Trường</th><th>Giá trị và nguồn</th><th>Rà soát</th></tr>')
        for x in r['checks']:
            content=''.join(e(v['value'])+'<details><summary>'+e(v['location'])+'</summary><small>'+e(v['quote'])+'</small></details>' for v in x['entries'])
            cls='warn' if x['field'] in a else ''
            out.append(f'<tr><th>{e(x["field"])}</th><td>{content or "—"}</td><td class="{cls}">{e(x["state"])}</td></tr>')
        out.append('</table></article>')
    return ''.join(out)+'</html>'

def main():
    p=argparse.ArgumentParser()
    p.add_argument('files',nargs='*',type=Path)
    p.add_argument('--open',action='store_true')
    a=p.parse_args()
    if not a.files:
        from tkinter import Tk,filedialog
        win=Tk()
        win.withdraw()
        a.files=list(map(Path,filedialog.askopenfilenames(title='Chọn hồ sơ doanh nghiệp mẫu',filetypes=[('Hồ sơ','*.docx *.pdf *.txt')])))
        win.destroy()
    if not a.files:return
    records=[]
    for f in a.files:
        try:r=review(f)
        except Exception as ex:r=dict(file=f.name,error=str(ex))
        records.append(r)
        print(f.name,'|',r.get('error') or ('Cần xem lại: '+', '.join(r['attention']) if r['attention'] else 'Đã trích 8/8 trường mẫu'))
    dest=ROOT/'outputs'/'v1_review'/datetime.now().strftime('%Y%m%d_%H%M%S_%f')
    dest.mkdir(parents=True)
    (dest/'report.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
    html=dest/'report.html'
    html.write_text(page(records),encoding='utf8')
    print(html)
    if a.open:webbrowser.open(html.as_uri())
    return int(any('error' in r for r in records))
if __name__=='__main__':raise SystemExit(main())
