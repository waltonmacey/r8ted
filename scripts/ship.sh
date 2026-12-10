#!/usr/bin/env bash
# One command to publish: `npm run ship`.
# Checks you are on main with everything committed, validates the catalogs,
# pushes main to GitHub, then builds and deploys the site to GitHub Pages.
set -euo pipefail

branch=$(git rev-parse --abbrev-ref HEAD)
if [ "$branch" != "main" ]; then
  echo "You are on '$branch'. Merge it into main first:"
  echo "  git checkout main && git merge $branch"
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "You have uncommitted changes. Commit them first:"
  echo "  git add -A && git commit -m \"describe the change\""
  exit 1
fi

echo "== Checking catalogs"
node scripts/validate-catalogs.mjs

echo "== Pushing main to GitHub"
git push origin main

echo "== Building and deploying to GitHub Pages"
npm run deploy

echo "== Done. Live in about a minute at https://waltonmacey.github.io/r8ted/"
