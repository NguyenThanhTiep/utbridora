"""UT.Bridora V2-02. Synthetic data only. Run from AI_Advisory/scripts."""
import json
from pathlib import Path

def build():
    samples = [
        ('MATCH','Java, Spring Boot, MySQL','Xây dựng REST API quản lý kho với Spring Boot và MySQL.'),
        ('MATCH','Java, Git, JUnit','Viết kiểm thử dịch vụ quản lý đơn hàng bằng JUnit.'),
        ('MATCH','Java, Spring Boot, MySQL','Xây dựng REST API quản lý kho với Spring Boot và MySQL.'),
        ('MATCH','Java, PostgreSQL','Viết dịch vụ tra cứu sách bằng Java và JDBC.'),
        ('MATCH','Java, Docker, Redis','Đóng gói dịch vụ Java và lưu bộ nhớ đệm Redis.'),
        ('MATCH',None,None),
        ('FAIL','Java, Spring Boot, MySQL','Xây dựng REST API quản lý kho với Spring Boot và MySQL.'),
        ('UNKNOWN',None,None)]
    rows=[dict(id=f'DEMO-{i:02}',canonical_order=i,result=status,skills=skills,projects=project,source_version='T2-demo-1')
          for i,(status,skills,project) in enumerate(samples,1)]
    return dict(demo=True,advisory_enabled=False,run_id='DEMO-RUN-01',run_status='COMPLETED',
                demand=dict(title='Thực tập sinh Java Backend',description='Phát triển REST API bằng Spring Boot và MySQL.',source_version='T5-demo-1'),
                candidates=rows)

def main():
    root=Path(__file__).resolve().parent
    if root.name.lower()!='scripts':
        raise SystemExit('Đặt v2_02.py trong V2/AI_Advisory/scripts rồi chạy lại.')
    p=root.parent/'data'/'demo_v2_02.json'
    p.parent.mkdir(exist_ok=True)
    data=build()
    if p.exists():
        if json.loads(p.read_text(encoding='utf-8-sig'))!=data:
            raise SystemExit('Tệp đã có nội dung khác. Giữ nguyên, không ghi đè.')
    else:
        with p.open('x',encoding='utf-8') as f:
            json.dump(data,f,ensure_ascii=False,indent=2)
    saved=json.loads(p.read_text(encoding='utf-8'))
    if saved!=data:
        raise SystemExit('Dữ liệu đọc lại không khớp.')
    rows=saved['candidates']
    matches=[r for r in rows if r['result']=='MATCH']
    missing=[r['id'] for r in matches if not (r['skills'] or r['projects'])]
    print('V2-02 | DEMO | Đã kiểm tra tệp JSON')
    print(f'{len(rows)} hồ sơ | MATCH {len(matches)} | FAIL 1 | UNKNOWN 1')
    print('Thiếu nội dung:',missing,'| Cặp thử đồng điểm: DEMO-01 và DEMO-03')
    print(p)
if __name__=='__main__':
    main()
