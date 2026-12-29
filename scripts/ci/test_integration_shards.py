import tempfile
import json
import unittest
from pathlib import Path
from integration_shards import check_reports, discover, partition, make_plan


class IntegrationShardsTest(unittest.TestCase):
    def test_browser_inventory_has_its_own_runner_and_all_other_suites_remain_covered(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / 'src/test/java/vn/utbridora/auth'
            source.mkdir(parents=True)
            names = ['CorePlatformIT', 'StudentImportIT', 'OtherIT', 'NewIT', 'LastIT', 'AnotherIT']
            for name in names:
                (source / (name + '.java')).write_text('package vn.utbridora.auth;\nclass ' + name + ' {}', encoding='utf-8')
            config = root / 'scripts/ci/integration-timings.json'
            config.parent.mkdir(parents=True)
            config.write_text(json.dumps({}), encoding='utf-8')
            for count in (1, 2, 3, 4, 5, 6):
                groups = [make_plan(root, i, count)['classes'] for i in range(1, count + 1)]
                self.assertEqual(discover(root), sorted(c for group in groups for c in group))
                self.assertTrue(all(groups))
                if count > 1:
                    self.assertEqual(['vn.utbridora.auth.CorePlatformIT'], groups[0])
                if count > 2:
                    self.assertEqual(['vn.utbridora.auth.StudentImportIT'], groups[1])

    def test_complete_disjoint_balanced_partition_including_new_classes(self):
        classes = ['p.SlowIT', 'p.MediumIT', 'p.NewIT', 'p.OtherIT']
        for count in (3, 4):
            with self.subTest(shards=count):
                groups = partition(classes, {'p.SlowIT': 90, 'p.MediumIT': 50}, count)
                self.assertEqual(sorted(classes), sorted(name for group in groups for name in group))
                self.assertTrue(all(groups))
                self.assertEqual(groups, partition(list(reversed(classes)), {'p.SlowIT': 90, 'p.MediumIT': 50}, count))

    def test_discovery_matches_failsafe_defaults(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / 'src/test/java/p'
            source.mkdir(parents=True)
            for name in ['ITFirst', 'LastIT', 'LastITCase', 'NormalTest', 'SomeITHelper']:
                (source / f'{name}.java').write_text('package p;\nclass ' + name + ' {}', encoding='utf-8')
            self.assertEqual(['p.ITFirst', 'p.LastIT', 'p.LastITCase'], discover(root))

    def test_missing_and_extra_reports_fail(self):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            plan = {'classes': ['p.FirstIT', 'p.SecondIT']}
            (folder / 'TEST-first.xml').write_text('<testsuite name="p.FirstIT"><testcase/></testsuite>')
            with self.assertRaises(ValueError):
                check_reports(plan, folder)
            (folder / 'TEST-second.xml').write_text('<testsuite name="p.SecondIT"><testcase/></testsuite>')
            self.assertEqual(2, check_reports(plan, folder))
            (folder / 'TEST-extra.xml').write_text('<testsuite name="p.ExtraIT"><testcase/></testsuite>')
            with self.assertRaises(ValueError):
                check_reports(plan, folder)

    def test_failed_empty_and_duplicate_suites_fail(self):
        for report in ['<testcase><failure/></testcase>', '', '<testcase><error/></testcase>']:
            with self.subTest(report=report), tempfile.TemporaryDirectory() as directory:
                folder = Path(directory)
                path = folder / 'TEST-first.xml'
                path.write_text(f'<testsuite name="p.FirstIT">{report}</testsuite>')
                with self.assertRaises(ValueError):
                    check_reports({'classes': ['p.FirstIT']}, folder)
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            for name in ['first', 'duplicate']:
                (folder / f'TEST-{name}.xml').write_text('<testsuite name="p.FirstIT"><testcase/></testsuite>')
            with self.assertRaises(ValueError):
                check_reports({'classes': ['p.FirstIT']}, folder)


if __name__ == '__main__':
    unittest.main()
