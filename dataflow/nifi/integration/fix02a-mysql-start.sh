#!/bin/sh
set -eu
umask 077
IFS= read -r DF_ROOT
IFS= read -r DF_APP
IFS= read -r DF_OBSERVER
printf '%s' "$DF_ROOT" > /run/df-secrets/root-password
printf '[client]\nuser=root\npassword=%s\n' "$DF_ROOT" > /run/df-secrets/root.cnf
printf '[client]\nuser=df_probe\npassword=%s\n' "$DF_APP" > /run/df-secrets/app.cnf
printf '[client]\nuser=df_observer\npassword=%s\n' "$DF_OBSERVER" > /run/df-secrets/observer.cnf
unset DF_ROOT DF_APP DF_OBSERVER
export MYSQL_ROOT_PASSWORD_FILE=/run/df-secrets/root-password
exec /usr/local/bin/docker-entrypoint.sh mysqld --innodb-buffer-pool-size=128M --max-connections=20 --require-secure-transport=ON --local-infile=OFF
