#!/bin/sh
# Build app/ at a commit (default HEAD), copy the recordings in, deploy to Cloudflare Workers.
# Usage: ./deploy.sh [ref]
set -eu
cd "$(dirname "$0")"
SHA=$(./build.sh "${1:-HEAD}")
if [ -d ../recordings ]; then mkdir -p dist/rec && cp ../recordings/*.webm ../recordings/*.mp4 dist/rec/ 2>/dev/null || true; fi
npx --yes wrangler@4 deploy
echo "deployed $SHA"
