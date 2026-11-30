#!/bin/sh
# Only the explicit developer replacement wrapper invokes this after backup verification.
set -eu
test "${UTBRIDORA_DEV_RESET:-}" = REPLACE_WITH_DATASET_20261128 || { echo 'Missing new-dataset developer reset scope' >&2; exit 1; }
test "${MYSQL_DATABASE:-}" = utbridora || { echo 'Unexpected schema' >&2; exit 1; }
: "${MYSQL_ROOT_PASSWORD:?Missing local MySQL root password}"
test -s "${UTBRIDORA_VERIFIED_BACKUP:-}" || { echo 'Restore verification proof is required' >&2; exit 1; }
grep -qx 'RESTORE_CHECK_PASS_TABLES_AND_ROW_COUNTS_NOT_FULL_APPLICATION_RECOVERY' "$UTBRIDORA_VERIFIED_BACKUP" || { echo 'Invalid restore verification proof' >&2; exit 1; }
dump=${UTBRIDORA_VERIFIED_BACKUP%.restore-verified.txt}
case "$dump" in /tmp/before-dataset-reset-*.sql) ;; *) echo 'Unexpected verified backup path' >&2; exit 1;; esac
tail -n 1 "$UTBRIDORA_VERIFIED_BACKUP" | sha256sum -c - >/dev/null || { echo 'Backup changed after verification' >&2; exit 1; }
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
mysql --host=127.0.0.1 --port="${MYSQL_TCP_PORT:-3306}" --user=root <<'SQL'
DROP DATABASE `utbridora`;
CREATE DATABASE `utbridora` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
SQL
