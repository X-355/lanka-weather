#!/bin/sh
# Copy the site into dist/ and stamp asset URLs with the commit, exactly as the GitHub Pages build does.
set -e
cd "$(dirname "$0")"
rm -rf dist
cp -r ../site dist
v=$(git rev-parse --short=8 HEAD 2>/dev/null || echo local)
sed -i "s/?v=dev/?v=$v/g" dist/index.html dist/assets/*.js
cp _headers dist/_headers
