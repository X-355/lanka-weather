#!/bin/bash
# Upload the built site (the same files GitHub Pages publishes) to the website canister. Only changed files go up.
set -euo pipefail
cd "$(dirname "$0")"
[ -f .icp/data/mappings/ic.ids.json ] || { echo "No mainnet canisters yet; skipping."; exit 0; }
rm -rf dist && mkdir dist && cp -r ../site/. dist/ && cp _headers dist/_headers
icp sync website -e ic --identity ci
