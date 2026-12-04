#!/bin/bash
# For GitHub Actions: install icp-cli and load the CI key (secret IC_CI_PEM) as identity "ci".
# The CI key can only upload website files and add (never change) forecast record entries.
set -euo pipefail
npm install -g --silent @icp-sdk/icp-cli >/dev/null
umask 077
printf '%s\n' "$IC_CI_PEM" > "$RUNNER_TEMP/ci.pem"
icp identity import ci --from-pem "$RUNNER_TEMP/ci.pem" --storage plaintext >/dev/null
rm -f "$RUNNER_TEMP/ci.pem"
