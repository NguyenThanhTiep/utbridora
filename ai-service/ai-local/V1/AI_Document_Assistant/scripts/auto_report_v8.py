"""UT.Bridora | python -X utf8 -m scripts.auto_report_v8 [files...] [--offline] [--open]"""
import argparse
from collections import Counter
from datetime import datetime
from html import escape as e
import json
from pathlib import Path
import re
import unicodedata
from urllib.request import Request, build_opener, ProxyHandler
import webbrowser

ROOT = Path(__file__).resolve().parent.parent
URL = 'http://127.0.0.1:18092'
HTTP = build_opener(ProxyHandler({}))
FIELDS = {
    'Tên doanh nghiệp': ['Tên công ty','Tên đăng ký'],
    'Mã doanh nghiệp': ['Mã số doanh nghiệp'],
    'Địa chỉ': ['Địa chỉ đăng ký','Địa chỉ trụ sở'],
    'Người liên hệ': [], 'Email': ['Email liên hệ','Thư điện tử'],
    'Điện thoại': ['Số điện thoại','Điện thoại liên hệ'],
    'Mã minh chứng': ['Mã tài liệu minh chứng'],
    'Trạng thái hồ sơ': ['Trạng thái','Tình trạng hồ sơ']
}
KEYS = {a.casefold():k for k,v in FIELDS.items() for a in [k]+v}


def clean(s):
    return ' '.join(unicodedata.normalize('NFC',s).split())


def read(path):
    rows, notes = [], []
    def add(loc, text):
        for line in text.splitlines():
            if clean(line):
                rows.append((loc,clean(line)))
    ext = path.suffix.lower()
    if ext == '.pdf':
        import pymupdf as fitz
        with fitz.open(path) as pdf:
            if pdf.needs_pass:
                raise ValueError('PDF có mật khẩu.')
            for i,page in enumerate(pdf,1):
                text = page.get_text()
                if not text.strip():
                    notes.append(f'Trang {i} không có lớp chữ đọc được. Chưa xử lý OCR.')
                add(f'Trang {i}',text)
    elif ext == '.docx':
        from docx import Document
        from docx.text.paragraph import Paragraph
        from docx.table import Table
        from docx.oxml.ns import qn
        doc = Document(path)
        p = t = 0
        for el in doc.element.body:
            if el.tag == qn('w:p'):
                p += 1
                add(f'Đoạn {p}',Paragraph(el,doc).text)
            elif el.tag == qn('w:tbl'):
                t += 1
                for i,row in enumerate(Table(el,doc).rows,1):
                    add(f'Bảng {t} · hàng {i}',' | '.join(clean(c.text) for c in row.cells))
    elif ext == '.txt':
        for i,line in enumerate(path.read_text(encoding='utf-8-sig').splitlines(),1):
            add(f'Dòng {i}',line)
    else:
        raise ValueError('Chỉ hỗ trợ PDF, DOCX và TXT UTF-8.')
    return rows,notes


def extract(rows,notes):
    fields = {}
    for i,(loc,line) in enumerate(rows):
        parts = re.split(r'\s*[|:：]\s*',line,maxsplit=1)
        key = KEYS.get(parts[0].casefold())
        if not key:
            continue
        value = parts[1].strip() if len(parts)>1 else ''
        quote = line
        if not value and len(parts)==1 and i+1<len(rows):
            other,v = rows[i+1]
            if loc.startswith('Trang') and loc!=other:
                continue
            if '|' in v or v.rstrip(':').casefold() in KEYS or len(v)>180:
                continue
            value = v
            quote += ' / '+v
            if loc!=other:
                loc += ' – '+other
        if not value or '|' in value:
            continue
        if key=='Trạng thái hồ sơ':
            value = re.split(r'\.\s+',value,1)[0].rstrip('.')
        entry = dict(value=value,location=loc,quote=quote)
        group = fields.setdefault(key,[])
        if not any(x['value'].casefold()==value.casefold() for x in group):
            group.append(entry)
    for k,group in fields.items():
        if len(group)>1:
            notes.append('Có nhiều giá trị cho trường '+k+'. Cần đối chiếu từng nguồn.')
    return fields


def report_fields(rows, daily):
    fields = {}
    def add(key, val, loc, line):
        if val:
            fields.setdefault(key, []).append(dict(value=val,location=loc,quote=line))

    meta = {'họ và tên':'Người thực hiện','người thực hiện':'Người thực hiện',
            'ngày':'Ngày báo cáo','ngày báo cáo':'Ngày báo cáo',
            'vai trò trong dự án':'Vai trò','môi trường thực hành':'Môi trường',
            'nội dung nghiên cứu':'Nội dung nghiên cứu'}
    if daily:
        meta['trạng thái']='Trạng thái công việc'
    sections = [('khó khăn','Khó khăn'),('vướng mắc','Khó khăn'),
                ('kế hoạch','Kế hoạch'),('ngày mai','Kế hoạch'),
                ('kết quả','Kết quả'),('công việc','Công việc'),
                ('minh chứng',None),('tài liệu tham khảo',None)]
    section = None
    for i,(loc,line) in enumerate(rows):
        if i==0:
            add('Tiêu đề',line,loc,line)
            continue
        parts = re.split(r'\s*[:|：]\s*',line,maxsplit=1)
        key = parts[0].casefold()
        if key in meta and len(parts)==2:
            add(meta[key],parts[1],loc,line)
            continue
        if re.match(r'^(Hình\s+\d+|J\d+[.])',line,re.I):
            continue
        heading = re.sub(r'^\d+[.)]\s*','',key)
        if re.match(r'^\d+[.)]\s+',line) or heading in [x[0] for x in sections]:
            section = next((value for prefix,value in sections if heading.startswith(prefix)),None)
            if section and len(parts)==2 and '|' not in line:
                add(section,parts[1],loc,line)
            continue
        if section and not line.startswith('Nhóm nội dung |'):
            add(section,line.lstrip('• '),loc,line)
    return fields


def analyze(rows,notes):
    title=rows[0][1].casefold()
    if 'daily report' in title or 'báo cáo ngày' in title:
        fields=report_fields(rows,True)
        missing=[k for k in ('Người thực hiện','Ngày báo cáo','Công việc','Kết quả','Khó khăn','Kế hoạch') if k not in fields]
        if missing:
            notes.append('Chưa nhận diện được mục riêng cho ' + ', '.join(missing) + '.')
        return 'Báo cáo ngày',fields
    if 'báo cáo tự học' in title or 'báo cáo nghiên cứu' in title:
        return 'Báo cáo học tập và nghiên cứu',report_fields(rows,False)
    fields=extract(rows,notes)
    if 'Tên doanh nghiệp' in fields and 'Mã doanh nghiệp' in fields:
        return 'Thông tin doanh nghiệp',fields
    return 'Tài liệu văn bản',fields


def overview(r):
    f=r['fields']
    def get(k):
        values=f.get(k,[])
        return values[0]['value'] if len(values)==1 else ''
    if r['kind']=='Thông tin doanh nghiệp':
        parts=[get('Tên doanh nghiệp')]
        for k in ['Mã doanh nghiệp','Địa chỉ','Trạng thái hồ sơ']:
            if get(k):
                parts.append(k+' '+get(k))
        return ' · '.join(x for x in parts if x)
    if 'Tiêu đề' in f:
        items=[get('Người thực hiện'),get('Ngày báo cáo'),get('Trạng thái công việc'),get('Nội dung nghiên cứu')]
        items.extend(v['value'] for v in f.get('Công việc',[])[:2])
        return ' · '.join(x for x in items if x)
    return ''


def caption(text):
    return bool(re.match(r'^\s*(?:chú thích\s*[:：]|(?:hình|ảnh|figure)\s*(?:\d|:))',text,re.I))


def highlights(rows):
    # Lấy câu tiêu biểu trên toàn bộ văn bản, giữ nguyên câu và vị trí.
    candidates = []
    counts = Counter()
    seen = set()
    for loc,line in rows:
        if caption(line):
            continue
        for sentence in re.split(r'(?<=[.!?])\s+(?=[A-ZÀ-Ỹ])',line):
            if len(sentence)<30 or sentence in seen or 'UT.BRIDORA /' in sentence:
                continue
            seen.add(sentence)
            words = set(re.findall(r'\b\w{4,}\b',sentence.casefold()))
            counts.update(words)
            candidates.append((loc,sentence,words))
    def score(i):
        text,words = candidates[i][1:]
        return sum(counts[w] for w in words)/(1+len(words))**0.75 + (i==0)*2 + min(len(text),150)/100
    chosen = sorted(range(len(candidates)),key=score,reverse=True)[:5]
    return [dict(location=candidates[i][0],quote=candidates[i][1][:360]+('…' if len(candidates[i][1])>360 else '')) for i in sorted(chosen)]


def api(route,body=None):
    data = json.dumps(body,ensure_ascii=False).encode() if body else None
    req = Request(URL+route,data=data,headers={'Content-Type':'application/json'})
    with HTTP.open(req,timeout=120 if data else 3) as resp:
        return json.load(resp)


def select_rows(rows, fields):
    # Giữ toàn bộ tài liệu ngắn. Với báo cáo dài, ưu tiên công việc và kết quả.
    if len(rows)<=8:
        return [dict(location=l,quote=t) for l,t in rows]
    selected=[]
    def append(item):
        if not caption(item['quote']) and item['quote'] not in [x['quote'] for x in selected]:
            selected.append(dict(location=item['location'],quote=item['quote']))
    for key in ('Nội dung nghiên cứu','Công việc','Kết quả','Khó khăn','Kế hoạch',
                'Tên doanh nghiệp','Mã doanh nghiệp','Địa chỉ','Trạng thái hồ sơ'):
        for x in fields.get(key,[])[:2]:
            append(x)
    if fields.get('Kết quả'):
        append(fields['Kết quả'][-1])
    for x in highlights(rows):
        if not x['quote'].startswith('Hình '):
            append(x)
    if len(selected)<3:
        for loc,line in rows:
            if len(selected)>=5:
                break
            append(dict(location=loc,quote=line))
    return selected[:8]


def verify(result,known):
    refs=result.get('sources')
    answer=result.get('answer')
    if (result.get('status')!='success' or result.get('source_check')!='matched'
        or not isinstance(answer,str) or not isinstance(refs,list) or not refs
        or not all(isinstance(x,str) and x in known for x in refs)
        or len(set(refs))!=1):
        return False
    label=refs[0]
    # Accept repetitions and outer formatting, reject extra reference IDs.
    remainder=answer.replace(label,'')
    return (label in answer and not re.search(r'\bDOC\s*\d',remainder,re.I)
            and not re.search(r'\[\s*(?:chunk|trang)\s*\d',remainder,re.I))


def local_match(result,known,fields):
    # Match complete records only. Never display generated text.
    ans=result.get('answer')
    refs=result.get('sources')
    if (result.get('status')!='success' or result.get('source_check')!='unknown_reference'
        or not isinstance(ans,str) or not isinstance(refs,list) or len(refs)!=1
        or not isinstance(refs[0],str) or refs[0] not in known or refs[0] not in ans):
        return None
    label=refs[0]
    src=known[label]
    quote=src['text']
    if quote.endswith('…') or sum(x['text']==quote for x in known.values())!=1:
        return None
    allowed={quote}
    values=set()
    for key,group in fields.items():
        for x in group:
            if x['quote']==quote and [x['location']]==src['locations']:
                if len(group)!=1:
                    return None
                v=x['value']
                values.add(v)
                for name in [key]+FIELDS.get(key,[]):
                    if quote in (name+' | '+v,name+' / '+v,name+': '+v):
                        allowed.update([name+': '+v,name+' | '+v,name+' / '+v])
    found=False
    for line in ans.replace(label,'').splitlines():
        line=re.sub(r'^(?:\[(?:Từ khóa|Nguồn|Tài liệu|Nội dung)\]|Nguồn|Nội dung)\s*:\s*','',line.strip()).strip()
        if line in ('','.'):
            continue
        if line.endswith('.'):
            line=line[:-1]
        if len(line)>=2 and (line[0],line[-1]) in [('"','"'),('“','”')]:
            line=line[1:-1]
        if line in allowed or line+'.' in allowed:
            found=True
        elif line not in values:
            return None
    return label if found else None


def multi_quotes(result,known):
    refs=result.get('sources')
    answer=result.get('answer')
    if (result.get('status')!='success' or result.get('source_check')!='matched'
        or not isinstance(refs,list) or len(refs)<2 or not isinstance(answer,str)
        or not all(isinstance(k,str) and k in known for k in refs)
        or len(set(refs))!=len(refs)):
        return None
    pattern=r'(?:\[Nguồn:\s*(\[DOC\d+,[^\[\]]+\])\]|(?:Nguồn:\s*)?(\[DOC\d+,[^\[\]]+\]))'
    marks=list(re.finditer(pattern,answer))
    keys=[m[1] or m[2] for m in marks]
    if keys!=refs or answer[:marks[0].start()].strip():
        return None
    accepted=[]
    rejected=[]
    for i,mark in enumerate(marks):
        end=marks[i+1].start() if i+1<len(marks) else len(answer)
        part=answer[mark.end():end].strip()
        key=keys[i]
        if part and part==known[key]['text'] and not part.endswith('…'):
            accepted.append(key)
        else:
            rejected.append(key)
    return accepted,rejected


def summarize(report,saved=None):
    audit=report['api_check']
    audit.update(status='calling', attempts=[])
    units=report['highlights'][:4]
    if not units:
        audit.update(status='empty')
        return
    contexts=[]
    known={}
    for i,item in enumerate(units,1):
        key=f'DOC{i:03}'
        loc=item['location']
        page=re.fullmatch(r'Trang (\d+)',loc)
        quote=item['quote']
        text=quote if len(quote)<=350 else quote[:349]+'…'
        ctx=dict(id=key,text=text)
        if page:
            ctx['page']=int(page[1])
            sec='trang '+page[1]
        else:
            sec=f'Chunk {i}'
            ctx['section']=sec
        contexts.append(ctx)
        known[f'[{key}, {sec}]']=dict(text=text,locations=[loc])
    audit.update(contexts=contexts,allowed_labels=list(known))
    labels=' hoặc '.join(known)
    for prompt in [
        'Chọn một đoạn tiêu biểu nhất về nội dung hoặc kết quả. Chép nguyên văn đoạn đó rồi ghi Nguồn kèm đúng một nhãn sau đây '+labels+'. Không thêm thông tin.',
        'Đoạn nào thể hiện nội dung chính? Chỉ ghi Nguồn kèm một nhãn có cả ngoặc vuông trong danh sách '+labels+'.']:
        if saved is None:
            if 'roadmap_counts' in report:
                prompt=('Chọn đúng một đoạn nêu phạm vi công việc và tiến độ chung. Chỉ trả về một nhãn nguồn, không chép nội dung. ' if not audit['attempts'] else 'Chỉ ghi nhãn của một đoạn nêu việc còn chờ. ')+'Chọn một trong các nhãn '+labels
            result=api('/v1/analyze',dict(question=prompt,contexts=contexts))
        else:
            if saved['contexts']!=contexts:
                raise ValueError('Ngữ cảnh không trùng với log')
            result=saved['attempts'][len(audit['attempts'])]
            if result['question']!=prompt:
                raise ValueError('Câu hỏi khác log')
            audit.update(replay=True,model=saved.get('model'))
        refs=result.get('sources')
        answer=result.get('answer','')
        attempt=dict(question=prompt,answer=answer,status=result.get('status'),
                     source_check=result.get('source_check'),sources=refs)
        audit['attempts'].append(attempt)
        audit.update(source_check=result.get('source_check'),sources=refs,model=result.get('model'))
        pairs=multi_quotes(result,known)
        if pairs and pairs[0]:
            good,bad=pairs
            attempt.update(verified=not bad,accepted_labels=good,rejected_labels=bad)
            audit.update(status='partial' if bad else 'selected',accepted_labels=good,rejected_labels=bad)
            report['selected']=[known[k] for k in good]
            if bad:
                report['notes'].append(f'Khớp nguyên văn {len(good)}/{len(refs)} đoạn. Đã loại đoạn thiếu hoặc khác nguồn '+', '.join(bad)+'.')
            return
        attempt['verified']=verify(result,known)
        if attempt['verified']:
            audit['accepted_label']=refs[0]
            audit['status']='selected'
            report['selected']=[known[refs[0]]]
            return
        local=local_match(result,known,report['fields'])
        if local:
            audit.update(status='local_match',local_label=local)
            report['quote_match']=known[local]
            return
    audit['status']='unverified'
    report['notes'].append('Không đối chiếu được lựa chọn AI. Xem dữ liệu gốc bên dưới.')


def roadmap(rows,report):
    if not re.match(r'^(?:báo cáo\s+)?lộ trình\b',rows[0][1],re.I):
        return
    fields={}
    blocks={}
    def add(k,loc,line,value=None):
        fields.setdefault(k,[]).append(dict(value=value or line,location=loc,quote=line))
    add('Tiêu đề',*rows[0])
    for i,(loc,line) in enumerate(rows[1:],1):
        if i==1 and '•' in line:
            add('Người thực hiện',loc,line,line.split('•')[0].strip())
            date=re.search(r'Cập nhật ngày\s+(\d+/\d+/\d+)',line,re.I)
            if date:
                add('Ngày cập nhật',loc,line,date[1])
        if re.match(r'^Đề xuất cho nhóm\b',line,re.I):
            add('Đề xuất',loc,line)
        elif i<6 and 'phụ trách' in line.casefold() and '|' not in line:
            add('Phạm vi và tiến độ',loc,line)
        match=re.fullmatch(r'(Bảng \d+) · hàng (\d+)',loc)
        if not match:
            continue
        table,n=match.groups()
        cells=[v.strip() for v in line.split('|')]
        if n=='1':
            headers=[v.casefold() for v in cells[:2]]
            blocks[table]={('task','phần việc'):'Tiến độ',('nội dung','kết quả'):'Kiểm thử',
                           ('ngày','đầu việc'):'Kế hoạch đề xuất'}.get(tuple(headers))
            continue
        kind=blocks.get(table)
        if kind and len(cells)>=3:
            add(kind,loc,line)
    tasks=fields.get('Tiến độ',[])
    pending=[x for x in tasks if re.match(r'^(chưa thực hiện|chưa triển khai|chưa bắt đầu|đang chờ|tạm dừng)\b',x['quote'].split('|',2)[2].strip(),re.I)]
    focus=fields.get('Phạm vi và tiến độ',[])[:1]+pending+fields.get('Đề xuất',[])[:1]
    extras=fields.get('Kiểm thử',[])+tasks+fields.get('Kế hoạch đề xuất',[])
    picks=[]
    for x in focus+extras:
        if x not in picks:
            picks.append(x)
    if not picks:
        return
    report.update(kind='Lộ trình triển khai',fields=fields,overview=rows[0][1],
                  highlights=[dict(location=x['location'],quote=x['quote']) for x in picks[:6]],
                  roadmap_counts={k:len(fields.get(k,[])) for k in ('Tiến độ','Kiểm thử','Kế hoạch đề xuất')},
                  pending=pending)

def road_html(r):
    out=['<h3>Tóm tắt theo tài liệu</h3>']
    def show(k,x):
        out.append('<p><b>'+e(k)+'</b><br>'+e(x['value'])+' <small> · '+e(x['location'])+'</small></p>')
    for k in ['Người thực hiện','Ngày cập nhật','Phạm vi và tiến độ']:
        for x in r['fields'].get(k,[]):
            show(k,x)
    for x in r['pending']:
        show('Việc còn chờ',x)
    for x in r['fields'].get('Đề xuất',[]):
        show('Hướng tiếp theo',x)
    for k,count in r['roadmap_counts'].items():
        if not count:
            continue
        out.append(f'<details open><summary><b>{e(k)} ({count})</b></summary><table>')
        for x in r['fields'][k]:
            a,b,c=x['quote'].split('|',2)
            out.append('<tr><th>'+e(a)+'</th><td>'+e(b)+'</td><td>'+e(c)+'<br><small>'+e(x['location'])+'</small></td></tr>')
        out.append('</table></details>')
    return ''.join(out)

def process(path,mode):
    report = dict(version='V8',file=path.name,fields={},highlights=[],notes=[],draft=None,selected=[],api_check=dict(status="skipped"))
    notes = report['notes']
    try:
        rows,warnings = read(path)
        notes.extend(warnings)
        report['line_count'] = len(rows)
        if not rows:
            raise ValueError('Không đọc được văn bản. Kiểm tra tệp hoặc dùng OCR cho bản scan.')
        report['kind'],fields = analyze(rows,notes)
        report['fields']=fields
        conflict=any(n.startswith('Có nhiều giá trị') for n in notes)
        report['overview']='Có thông tin mâu thuẫn. Xem từng giá trị và vị trí trong bảng.' if conflict else overview(report)
        report['highlights']=select_rows(rows,fields)
        if not report['overview']:
            report['overview']=' · '.join(x['quote'] for x in report['highlights'][:3])[:650]
        roadmap(rows,report)
        if len(rows)<=8:
            notes.append('Tài liệu ngắn. Xem đủ các dòng đọc được bên dưới. Hình ảnh không được nhận dạng.')
        if mode!='ready':
            notes.append(mode)
        elif not any(x.startswith("Có nhiều giá trị") for x in notes):
            try:
                summarize(report)
            except Exception as ex:
                report['api_check']['status']='error'
                notes.append('Lỗi API local. Vẫn giữ phần trích xuất. '+str(ex))
    except Exception as ex:
        report['error'] = str(ex)
    return report


def html(reports):
    out = ['''<!DOCTYPE html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>UT.Bridora · Báo cáo tài liệu</title>
<style>body{margin:0 auto;padding:28px 5%;max-width:940px;background:#eff5f5;color:#17334a;font:16px/1.55 system-ui;overflow-wrap:anywhere}article{padding:3%;background:white;margin:20px 0;border-radius:15px}h1,h2{line-height:1.25}h3,small,b{color:#006958}table{border-collapse:collapse;width:100%}td,th{padding:9px;text-align:left;border-bottom:1px solid #dae5e4;vertical-align:top}th{width:26%}aside{padding:14px;background:#fff5d9;margin:12px 0}summary{cursor:pointer}pre{white-space:pre-wrap} @media print{article+article{break-before:page}tr{break-inside:avoid}}</style><body><b>UT.BRIDORA &nbsp; / &nbsp; LOCAL AI</b><h1>Báo cáo đọc tài liệu · V8</h1><p>Tổng quan và trích dẫn lấy từ văn bản gốc. AI chỉ hỗ trợ chọn đoạn. Cần người kiểm tra trước khi sử dụng. Không xác minh chữ ký hoặc tự phê duyệt hồ sơ.</p>''']
    for r in reports:
        out.append('<article><h2>'+e(r['file'])+'</h2>')
        if 'error' in r:
            out.append('<aside>'+e(r['error'])+'</aside></article>')
            continue
        out.append(f"<b>{e(r['kind'])}</b> · {r['line_count']} dòng có nội dung")
        if r.get('overview'):
            out.append('<h3>Tổng quan trích trực tiếp từ file</h3><p>'+e(r['overview'])+'</p>')
        if 'roadmap_counts' in r:
            out.append(road_html(r))
        if r['selected']:
            out.append('<h3>Đoạn AI trích khớp nguyên văn</h3>' if r['api_check'].get('accepted_labels') else '<h3>Đoạn AI chọn · trích từ nguồn</h3>')
            for item in r['selected']:
                out.append('<blockquote style="border-left:4px solid #087665;padding-left:14px;white-space:pre-wrap">'+e(item['text'])+'<br><small>'+e(', '.join(item['locations']))+'</small></blockquote>')
        if r.get('quote_match'):
            item=r['quote_match']
            out.append('<h3>Ứng dụng đối chiếu được nội dung · API chưa xác nhận nhãn</h3><p>'+e(item['text'])+' · '+e(', '.join(item['locations']))+'</p>')
        if r['fields'] and 'roadmap_counts' not in r:
            out.append('<details><summary><b>Chi tiết các trường và nguồn</b></summary><table>')
            for key,group in r['fields'].items():
                for x in group:
                    out.append(f"<tr><th>{e(key)}</th><td>{e(x['value'])}</td><td><details><summary>{e(x['location'])}</summary>{e(x['quote'])}</details></td></tr>")
            out.append('</table></details>')
        for note in r['notes']:
            out.append('<aside>'+e(note)+'</aside>')
        if r['highlights'] and 'roadmap_counts' not in r:
            out.append('<h3>'+('Toàn bộ dòng văn bản đọc được' if r['line_count']<=8 else 'Trích đoạn tiêu biểu')+'</h3>')
            for x in r['highlights']:
                out.append('<p>'+e(x['quote'])+' <small> · '+e(x['location'])+'</small></p>')
        out.append('</article>')
    return ''.join(out)+'</body></html>'


def main():
    print("UT.Bridora | Auto Report V8")
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--replay',type=Path,help='Đọc lại log V4–V7, không gọi API')
    parser.add_argument('files',nargs='*',type=Path)
    parser.add_argument('--offline',action='store_true',help='Chỉ trích xuất, không gọi API')
    parser.add_argument('--open',action='store_true')
    args=parser.parse_args()
    if args.replay:
        reports=json.loads(args.replay.read_text(encoding='utf-8-sig'))
        for r in reports:
            if r.get('version') not in ('V4','V5','V6','V7'):
                parser.error('Cần report.json của V4 đến V7')
            old=r['api_check']
            r['original_api_check']=old
            if old.get('attempts'):
                r.update(api_check={},selected=[],notes=[n for n in r['notes'] if not n.startswith(('Không đối chiếu được lựa chọn AI', 'Chưa xác nhận được một nguồn','API chưa xác nhận nguồn'))])
                r.pop('quote_match',None)
                try:
                    summarize(r,old)
                except (IndexError,KeyError,ValueError):
                    r['api_check']['status']='unverified'
                    r['notes'].append('Log thiếu dữ liệu hoặc khác ngữ cảnh.')
            r.update(version='V8',replay_from=r['version'])
            print(r['file'],r['api_check']['status'])
        return save(reports,args)
    if not args.files:
        from tkinter import Tk, filedialog
        root=Tk()
        root.withdraw()
        args.files=list(map(Path,filedialog.askopenfilenames(title='Chọn tài liệu để lập báo cáo',filetypes=[('Tài liệu','*.pdf *.docx *.txt')])))
        root.destroy()
    if not args.files:
        return 0
    mode='Chế độ trích xuất trực tiếp, không gọi AI.'
    if not args.offline:
        mode='API Hậu chưa sẵn sàng. Báo cáo chỉ gồm nội dung trích trực tiếp.'
        try:
            if api('/ready').get('status')=='ready':
                mode='ready'
        except Exception as exc:
            print('API:',exc)
    reports=[]
    for path in args.files:
        print('Đang đọc',path.name,flush=True)
        r=process(path,mode)
        reports.append(r)
        for note in r['notes']:
            print(note)
        if r.get('roadmap_counts'):
            print(r['roadmap_counts'])
        print(r.get('error') or f"{len(r['fields'])} trường | Kiểm tra API: {r['api_check']['status']}")
    return save(reports,args)


def save(reports,args):
    print("V8 | Tệp đạt kiểm tra nhãn đầy đủ:",sum(r['api_check']['status']=='selected' for r in reports),"/",len(reports))
    print("V8 | Khớp một phần:",sum(r['api_check']['status']=='partial' for r in reports))
    print("V8 | Ứng dụng đối chiếu riêng:",sum(r['api_check']['status']=='local_match' for r in reports))
    print("V8 | Chưa đối chiếu hoặc lỗi:",sum('error' in r or r['api_check']['status'] in ('unverified','error') for r in reports))
    print("V8 | Bỏ qua AI:",sum('error' not in r and r['api_check']['status']=='skipped' for r in reports))
    dest=ROOT/'outputs'/'reports'/datetime.now().strftime('%Y%m%d_%H%M%S_%f')
    dest.mkdir(parents=True)
    (dest/'report.json').write_text(json.dumps(reports,ensure_ascii=False,indent=2),encoding='utf-8')
    page=dest/'report.html'
    content=html(reports)
    if args.replay:
        content=content.replace('</h1>','</h1><p>Đối chiếu lại log đã lưu. Chưa đọc lại tệp gốc hoặc gọi lại AI.</p>',1)
    page.write_text(content,encoding='utf-8')
    print(page)
    if args.open:
        webbrowser.open(page.as_uri())
    return 1 if any('error' in r for r in reports) else 0


if __name__=='__main__':
    raise SystemExit(main())
