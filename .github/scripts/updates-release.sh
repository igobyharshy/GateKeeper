#!/usr/bin/env bash
# Makes sure release $1 exists in the public updates repository (igobyharshy/gatekeeper-updates),
# titled $2 with notes $3. Used by build.yml and desktop.yml before they upload an installer there.
# GitHub won't make a release in an empty repository, so a first README is added when there's none.
set -euo pipefail
R=igobyharshy/gatekeeper-updates
TAG=$1; TITLE=$2; NOTES=$3
gh release view "$TAG" -R "$R" >/dev/null 2>&1 && exit 0
if ! gh api "repos/$R/commits?per_page=1" >/dev/null 2>&1; then
  readme=$(printf '# Gatekeeper updates\n\nThe installers Gatekeeper downloads to update itself on Android and Windows.\n' | base64 | tr -d '\n')
  gh api -X PUT "repos/$R/contents/README.md" -f message="Add README" -f content="$readme" >/dev/null
  echo "::notice title=Updates repository::It was empty: added a README so it can hold releases"
fi
branch=$(gh api "repos/$R" --jq .default_branch)
# gh api prints GitHub's reason when it refuses (gh release create only says "Validation Failed").
gh api "repos/$R/releases" -f tag_name="$TAG" -f target_commitish="$branch" -f name="$TITLE" -f body="$NOTES" >/dev/null
