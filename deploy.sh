#!/bin/sh
# Build (stamps the committed sha), copy the recordings in, deploy to Cloudflare Workers.
set -eu
cd "$(dirname "$0")"
SHA=$(./build.sh)
if [ -d ../recordings ]; then mkdir -p dist/rec && cp ../recordings/*.webm ../recordings/*.mp4 dist/rec/ 2>/dev/null || true; fi
npx --yes wrangler@4 deploy
echo "deployed $SHA"
