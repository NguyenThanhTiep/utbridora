#!/bin/sh
# Explicit local rollback. Never used against the VPS database.
set -eu
test "${UTBRIDORA_DEV_RESTORE:-}" = RESTORE_PRE_DATASET_LOCAL || { echo 'Missing local rollback scope' >&2; exit 1; }
test "${MYSQL_DATABASE:-}" = utbridora || exit 1
: "${MYSQL_ROOT_PASSWORD:?Missing MySQL root password}"
dump=$1
case "$dump" in /tmp/before-dataset-reset-*.sql) ;; *) echo 'Unexpected backup path' >&2; exit 1;; esac
grep -qx 'RESTORE_CHECK_PASS_TABLES_AND_ROW_COUNTS_NOT_FULL_APPLICATION_RECOVERY' "$dump.restore-verified.txt"
tail -n 1 "$dump.restore-verified.txt" | sha256sum -c - >/dev/null
if grep -Eiq '^[[:space:]]*(USE[[:space:]]|CREATE[[:space:]]+DATABASE|DROP[[:space:]]+DATABASE)|`utbridora`[.]' "$dump"; then exit 1; fi
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
query() { mysql --host=127.0.0.1 --port="${MYSQL_TCP_PORT:-3306}" --user=root "$@"; }
query -e 'DROP DATABASE IF EXISTS `utbridora`; CREATE DATABASE `utbridora` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;'
query --database=utbridora < "$dump"
echo 'LOCAL_PRE_DATASET_SQL_RESTORED'
