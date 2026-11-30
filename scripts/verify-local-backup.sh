#!/bin/sh
# Restore-check one SQL backup in a uniquely named scratch schema before any reset.
set -eu
test "${MYSQL_DATABASE:-}" = utbridora || { echo 'Unexpected source schema' >&2; exit 1; }
: "${MYSQL_ROOT_PASSWORD:?Missing MySQL root password}"
dump=$1
scratch=$2
case "$dump" in /tmp/before-dataset-reset-*.sql) ;; *) echo 'Unexpected backup path' >&2; exit 1;; esac
case "$scratch" in bridora_backup_verify_*) ;; *) echo 'Unexpected verification schema' >&2; exit 1;; esac
case "$scratch" in *[!a-z0-9_]*) echo 'Invalid verification schema' >&2; exit 1;; esac
test -s "$dump" || { echo 'Backup missing or empty' >&2; exit 1; }
# A single-schema dump must never select/create another database during the check.
if grep -Eiq '^[[:space:]]*(USE[[:space:]]|CREATE[[:space:]]+DATABASE|DROP[[:space:]]+DATABASE)|`utbridora`[.]' "$dump"; then
    echo 'Backup contains database selection or source-qualified statements; preserve source' >&2; exit 1
fi
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
query() { mysql --host=127.0.0.1 --port="${MYSQL_TCP_PORT:-3306}" --user=root --batch --skip-column-names "$@"; }
test "$(query -e "SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name='$scratch'")" = 0 || { echo 'Verification schema already exists; preserve it' >&2; exit 1; }
cleanup() { query -e "DROP DATABASE IF EXISTS \`$scratch\`" >/dev/null; }
query -e "CREATE DATABASE \`$scratch\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
trap cleanup EXIT INT TERM
query --database="$scratch" < "$dump"
tables=$(query -e "SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA='utbridora' AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME")
for table in $tables; do
    case "$table" in *[!a-zA-Z0-9_]*) echo 'Unexpected table identifier' >&2; exit 1;; esac
    before=$(query -e "SELECT COUNT(*) FROM \`utbridora\`.\`$table\`")
    restored=$(query -e "SELECT COUNT(*) FROM \`$scratch\`.\`$table\`")
    test "$before" = "$restored" || { echo "Backup restore row count mismatch: $table" >&2; exit 1; }
done
test "$(query -e "SELECT COUNT(*) FROM information_schema.tables WHERE TABLE_SCHEMA='utbridora' AND TABLE_TYPE='BASE TABLE'")" = "$(query -e "SELECT COUNT(*) FROM information_schema.tables WHERE TABLE_SCHEMA='$scratch' AND TABLE_TYPE='BASE TABLE'")" || { echo 'Backup restore table count mismatch' >&2; exit 1; }
printf '%s\n' 'RESTORE_CHECK_PASS_TABLES_AND_ROW_COUNTS_NOT_FULL_APPLICATION_RECOVERY' > "$dump.restore-verified.txt"
sha256sum "$dump" >> "$dump.restore-verified.txt"
echo 'BACKUP_RESTORE_CHECK_PASS'
