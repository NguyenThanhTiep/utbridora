#!/bin/sh
set -eu
umask 077
cd /opt/nifi/nifi-current
. /opt/nifi/scripts/common.sh
IFS= read -r SINGLE_USER_CREDENTIALS_USERNAME
IFS= read -r SINGLE_USER_CREDENTIALS_PASSWORD
IFS= read -r DF_SERVICE_KEY
IFS= read -r DF_TRUST_PASSWORD
IFS= read -r NIFI_SENSITIVE_PROPS_KEY
export SINGLE_USER_CREDENTIALS_USERNAME SINGLE_USER_CREDENTIALS_PASSWORD NIFI_SENSITIVE_PROPS_KEY
printf '%s' "$DF_SERVICE_KEY" > /run/df-secrets/service-key
if [ ! -f ./conf/g3b1-api.p12 ]; then
  DF_STORE_PASSWORD=$(cat /proc/sys/kernel/random/uuid)
  export DF_STORE_PASSWORD
  keytool -genkeypair -alias localhost -keyalg EC -groupname secp256r1 -dname CN=localhost -ext SAN=dns:localhost,ip:127.0.0.1 -validity 7 -storetype PKCS12 -keystore ./conf/g3b1-api.p12 -storepass:env DF_STORE_PASSWORD -keypass:env DF_STORE_PASSWORD >/dev/null 2>&1
else
  DF_STORE_PASSWORD=$(sed -n 's/^nifi.security.keystorePasswd=//p' ./conf/nifi.properties)
  export DF_STORE_PASSWORD
fi
prop_replace nifi.security.keystore ./conf/g3b1-api.p12
prop_replace nifi.security.keystoreType PKCS12
prop_replace nifi.security.keystorePasswd "$DF_STORE_PASSWORD"
prop_replace nifi.security.keyPasswd "$DF_STORE_PASSWORD"
prop_replace nifi.security.truststore ./conf/g3b1-api.p12
prop_replace nifi.security.truststoreType PKCS12
prop_replace nifi.security.truststorePasswd "$DF_STORE_PASSWORD"
keytool -exportcert -rfc -alias localhost -keystore ./conf/g3b1-api.p12 -storepass:env DF_STORE_PASSWORD -file /tmp/g3b1-public.pem >/dev/null 2>&1
openssl pkcs12 -in ./conf/g3b1-api.p12 -passin env:DF_STORE_PASSWORD -nocerts -nodes -out /run/df-secrets/fixture-key.pem >/dev/null 2>&1
export DF_TRUST_PASSWORD
keytool -importcert -noprompt -alias localhost -file /tmp/g3b1-public.pem -keystore /run/df-secrets/fixture-trust.p12 -storetype PKCS12 -storepass:env DF_TRUST_PASSWORD >/dev/null 2>&1
prop_replace nifi.provenance.repository.max.storage.size '128 MB'
prop_replace nifi.provenance.repository.max.storage.time '1 day'
exec /opt/nifi/scripts/start.sh
