#!/bin/sh
# Builds dist/ from app/ at a commit (default HEAD) and stamps that commit's sha (R6), so the page always
# names exactly the source it serves. Usage: ./build.sh [ref]
set -eu
cd "$(dirname "$0")"
REF=${1:-HEAD}
if [ "$REF" = HEAD ] && [ -n "$(git status --porcelain -- app)" ]; then echo "app/ has uncommitted changes; commit first" >&2; exit 1; fi
SHA=$(git rev-parse "$REF^{commit}")
rm -rf dist && mkdir -p dist
git archive "$SHA" app | tar -x -C dist --strip-components 1
sed -i '' "s/__BUILD_SHA__/$SHA/g" dist/index.html
echo "$SHA"
