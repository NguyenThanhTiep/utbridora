#!/bin/sh
set -eu
# The one-shot importer writes the identity of its own newly-created database.
test "${PARTNER_DEMO_DOCKER_RUNTIME:-false}" = true
test -s /data/partner-demo/partner-demo.properties
rm -f /data/partner-demo/ready
exec java -XX:MaxRAMPercentage=75 -jar /app/app.jar
