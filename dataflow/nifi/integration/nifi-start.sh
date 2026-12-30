#!/bin/sh
set -eu
umask 077
cd /opt/nifi/nifi-current
. /opt/nifi/scripts/common.sh
IFS= read -r SINGLE_USER_CREDENTIALS_USERNAME
IFS= read -r SINGLE_USER_CREDENTIALS_PASSWORD
IFS= read -r NIFI_SENSITIVE_PROPS_KEY
IFS= read -r DF_NIFI_STORE_PASSWORD
if IFS= read -r DF_FIX02_START_POLICY; then
 [ "$DF_FIX02_START_POLICY" = HOLD_FOR_FIX02_VALIDATION ] || exit 2
 test -s ./conf/g3b2b-api.p12 || exit 2
 test -s ./conf/flow.json.gz || exit 2
 for df_repository in state flowfile_repository content_repository provenance_repository; do
  test -d "./$df_repository" || exit 2
 done
 prop_replace nifi.flowcontroller.autoResumeState false
fi
export SINGLE_USER_CREDENTIALS_USERNAME SINGLE_USER_CREDENTIALS_PASSWORD NIFI_SENSITIVE_PROPS_KEY DF_NIFI_STORE_PASSWORD
if [ ! -f ./conf/g3b2b-api.p12 ]; then
 keytool -genkeypair -alias localhost -keyalg EC -groupname secp256r1 -dname CN=localhost -ext SAN=dns:localhost,ip:127.0.0.1 -validity 7 -storetype PKCS12 -keystore ./conf/g3b2b-api.p12 -storepass:env DF_NIFI_STORE_PASSWORD -keypass:env DF_NIFI_STORE_PASSWORD >/dev/null 2>&1
fi
prop_replace nifi.security.keystore ./conf/g3b2b-api.p12
prop_replace nifi.security.keystoreType PKCS12
prop_replace nifi.security.keystorePasswd "$DF_NIFI_STORE_PASSWORD"
prop_replace nifi.security.keyPasswd "$DF_NIFI_STORE_PASSWORD"
prop_replace nifi.security.truststore ./conf/g3b2b-api.p12
prop_replace nifi.security.truststoreType PKCS12
prop_replace nifi.security.truststorePasswd "$DF_NIFI_STORE_PASSWORD"
keytool -exportcert -rfc -alias localhost -keystore ./conf/g3b2b-api.p12 -storepass:env DF_NIFI_STORE_PASSWORD -file /tmp/g3b2b-public.pem >/dev/null 2>&1
prop_replace nifi.provenance.repository.max.storage.size '128 MB'
prop_replace nifi.provenance.repository.max.storage.time '1 day'
exec /opt/nifi/scripts/start.sh
