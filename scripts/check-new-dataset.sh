#!/bin/sh
set -eu
test "${MYSQL_DATABASE:-}" = utbridora || { echo 'Unexpected schema' >&2; exit 1; }
: "${MYSQL_PASSWORD:?Missing MySQL password}"
: "${MYSQL_USER:?Missing MySQL user}"
export MYSQL_PWD="$MYSQL_PASSWORD"
query() { mysql --host=127.0.0.1 --port="${MYSQL_TCP_PORT:-3306}" --user="$MYSQL_USER" --database=utbridora --batch --skip-column-names -e "$1"; }
for pair in users:2081 organizations:35 student_profiles:2000 student_projects:4976 demands:120 placements:200 internship_cases:200 internship_groups:40 internship_tasks:600 internship_task_assignments:1200 internship_submissions:1120 internship_evaluations:200; do
    table=${pair%:*}
    expected=${pair#*:}
    test "$(query "SELECT COUNT(*) FROM \`$table\`")" = "$expected" || { echo "New dataset count differs: $table" >&2; exit 1; }
done
test "$(query "SELECT COUNT(*) FROM portable_demo_receipts WHERE fixture_id='UTBRIDORA_DATASET_20261128_V1' AND state='DONE'")" = 1 || { echo 'New dataset receipt missing' >&2; exit 1; }
test "$(query "SELECT COUNT(*) FROM portable_demo_receipts WHERE fixture_id<>'UTBRIDORA_DATASET_20261128_V1'")" = 0 || { echo 'Legacy dataset receipt present' >&2; exit 1; }
test "$(query "SELECT COUNT(*) FROM users WHERE id LIKE 'd3142026-%'")" = 0 || { echo 'Legacy accounts present' >&2; exit 1; }
echo 'NEW_DATASET_COUNTS_PASS_2000_STUDENTS_2080_SLOTS_PLUS_BOOTSTRAP_ADMIN'
