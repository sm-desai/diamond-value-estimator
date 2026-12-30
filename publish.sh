#!/bin/sh
# Rebuild, run the safety check, then send the changes to GitHub.
# Usage: ./publish.sh "What changed"
set -eu
cd "$(dirname "$0")"
[ "$(git branch --show-current)" = main ] || { echo "Switch to the main branch first."; exit 1; }
git remote get-url origin >/dev/null 2>&1 || { echo "This folder isn't connected to GitHub yet."; exit 1; }
python3 tools/build.py
python3 tools/check.py
git add -A
git diff --cached --quiet || git commit -q -m "${1:-Update the estimator}"
python3 tools/check.py
git push origin main
echo "Published."
