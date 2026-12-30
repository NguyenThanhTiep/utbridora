#!/bin/sh
set -eu
umask 077
cd /opt/nifi/nifi-current
. /opt/nifi/scripts/common.sh
IFS= read -r SINGLE_USER_CREDENTIALS_USERNAME
IFS= read -r SINGLE_USER_CREDENTIALS_PASSWORD
IFS= read -r NIFI_SENSITIVE_PROPS_KEY
IFS= read -r DF_FIX02A_STORE_PASSWORD
IFS= read -r DF_FIX02A_MODE
case "$DF_FIX02A_MODE" in
 FRESH) test ! -e ./conf/fix02a-api.p12; test ! -s ./conf/flow.json.gz;;
 VALIDATED)
  test -s ./conf/fix02a-api.p12
  test -s ./conf/flow.json.gz
  for df_repository in state flowfile_repository content_repository provenance_repository database_repository; do test -d "./$df_repository"; done;;
 *) exit 2;;
esac
export SINGLE_USER_CREDENTIALS_USERNAME SINGLE_USER_CREDENTIALS_PASSWORD NIFI_SENSITIVE_PROPS_KEY DF_FIX02A_STORE_PASSWORD
if [ "$DF_FIX02A_MODE" = FRESH ]; then
 keytool -J-Xmx64m -genkeypair -alias localhost -keyalg EC -groupname secp256r1 -dname CN=localhost -ext SAN=dns:localhost,ip:127.0.0.1 -validity 7 -storetype PKCS12 -keystore ./conf/fix02a-api.p12 -storepass:env DF_FIX02A_STORE_PASSWORD -keypass:env DF_FIX02A_STORE_PASSWORD >/dev/null 2>&1
fi
prop_replace nifi.security.keystore ./conf/fix02a-api.p12
prop_replace nifi.security.keystoreType PKCS12
prop_replace nifi.security.keystorePasswd "$DF_FIX02A_STORE_PASSWORD"
prop_replace nifi.security.keyPasswd "$DF_FIX02A_STORE_PASSWORD"
prop_replace nifi.security.truststore ./conf/fix02a-api.p12
prop_replace nifi.security.truststoreType PKCS12
prop_replace nifi.security.truststorePasswd "$DF_FIX02A_STORE_PASSWORD"
prop_replace nifi.flowcontroller.autoResumeState false
prop_replace nifi.provenance.repository.max.storage.size '128 MB'
prop_replace nifi.provenance.repository.max.storage.time '1 day'
keytool -J-Xmx64m -exportcert -rfc -alias localhost -keystore ./conf/fix02a-api.p12 -storepass:env DF_FIX02A_STORE_PASSWORD -file /tmp/fix02a-public.pem >/dev/null 2>&1
exec /opt/nifi/scripts/start.sh
