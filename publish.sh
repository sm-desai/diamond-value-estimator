#!/bin/sh
# Update both versions from my-sales.csv, run the safety check, then send the
# public version to GitHub. Usage: ./publish.sh "What changed"
set -eu
cd "$(dirname "$0")"
if [ -f ../my-sales.csv ]; then python3 tools/sync.py; else python3 tools/build.py; fi
python3 tools/check.py
git remote get-url origin >/dev/null 2>&1 || { echo "Done. The GitHub version isn't online yet, so nothing was published."; exit 0; }
[ "$(git branch --show-current)" = main ] || { echo "Switch to the main branch first."; exit 1; }
git add -A
if [ "$(wc -l < src/public-sales.csv)" -gt 1 ] && ! git diff --quiet origin/main -- src/public-sales.csv 2>/dev/null; then
  echo "The public sales have changed. Anyone will be able to see and copy them, and old versions stay in GitHub's history."
  printf 'Do you have the right to share them? Type "yes" to publish: '
  read -r answer || answer=no
  [ "$answer" = yes ] || { git reset -q; echo "Nothing was published. Your local version is updated."; exit 1; }
fi
git diff --cached --quiet || git commit -q -m "${1:-Update the estimator}"
python3 tools/check.py
git push origin main
echo "Published."
