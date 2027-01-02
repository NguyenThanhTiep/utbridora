"""Deterministic synthetic inputs for a recorded capture time, including Monday before10am."""
import csv,datetime as dt,io,json,re

VN=dt.timezone(dt.timedelta(hours=7))
def render_fixture(text,name,week,captured_at):
    week=dt.date.fromisoformat(week);capture=dt.datetime.fromisoformat(captured_at.replace('Z','+00:00')).astimezone(VN)
    start=dt.datetime.combine(week,dt.time.min,VN)
    event=max(start,capture-dt.timedelta(seconds=1))
    if not start<=event<start+dt.timedelta(days=7):raise ValueError('Captured fixture no longer belongs to intended week; create a new scope, never rewrite old input')
    delta=week-dt.date(2026,12,21)
    shifted=re.sub(r'2026-12-2[1-7]',lambda m:(dt.date.fromisoformat(m.group())+delta).isoformat(),text)
    stamp=event.isoformat(timespec='seconds')
    if name=='tasks.json':
        value=json.loads(shifted);value['capturedAt']=capture.isoformat(timespec='seconds')
        for record in value['records']:
            record['createdAt']=stamp;record['updatedAt']=stamp
        return json.dumps(value,ensure_ascii=False,indent=2)+'\n'
    if name!='journal.csv':raise ValueError('Allowlisted synthetic fixture input required')
    reader=csv.DictReader(io.StringIO(shifted));records=list(reader)
    for record in records:
        # Keep deliberately malformed dates/foreign subjects/duplicates for real quality processing.
        if re.fullmatch(r'\d{4}-\d{2}-\d{2}',record['workDate']):
            try:dt.date.fromisoformat(record['workDate'])
            except ValueError:pass
            else:record['workDate']=event.date().isoformat()
        record['updatedAt']=stamp
    output=io.StringIO(newline='');writer=csv.DictWriter(output,fieldnames=reader.fieldnames,lineterminator='\n');writer.writeheader();writer.writerows(records)
    return output.getvalue()
