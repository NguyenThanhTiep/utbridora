import csv,io,json,sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from fixture_inputs import render_fixture
ROOT=Path(__file__).resolve().parents[4]

class MondayCapture(unittest.TestCase):
    def test_monday_before_ten_has_no_future_created_updated_fields(self):
        original=(ROOT/'dataflow/backend/src/test/resources/g4a/tasks.json').read_text(encoding='utf-8')
        capture='2027-01-04T00:00:01+07:00'
        result=json.loads(render_fixture(original,'tasks.json','2027-01-04',capture))
        self.assertEqual(result['records'][0]['createdAt'],'2027-01-04T00:00:00+07:00')
        self.assertEqual(result['records'][0]['updatedAt'],result['records'][0]['createdAt'])
        self.assertEqual(len(result['records']),len(json.loads(original)['records']))
    def test_csv_keeps_invalid_date_foreign_subject_and_duplicates(self):
        original=(ROOT/'dataflow/backend/src/test/resources/g4a/journal.csv').read_text(encoding='utf-8')
        rendered=render_fixture(original,'journal.csv','2027-01-04','2027-01-04T00:00:01+07:00')
        rows=list(csv.DictReader(io.StringIO(rendered)))
        self.assertEqual(rows[0]['workDate'],'2027-01-04');self.assertEqual(rows[0],rows[6])
        self.assertTrue(any(row['workDate']=='2026-02-31' for row in rows))
        self.assertTrue(any(row['studentRef']=='OTHER-STUDENT' for row in rows))
        self.assertEqual(rendered,render_fixture(original,'journal.csv','2027-01-04','2027-01-04T00:00:01+07:00'))
    def test_capture_outside_week_rejected(self):
        with self.assertRaises(ValueError):render_fixture('{}','tasks.json','2027-01-04','2027-01-11T12:00:00+07:00')

if __name__=='__main__':unittest.main()
