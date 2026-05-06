#!/usr/bin/env bash
# Usage: ./scripts/deploy.sh [branch]
# Pulls the given branch (or stays on current) and bakes the git hash into HTML asset refs.

set -e

BRANCH="${1:-}"

if [ -n "$BRANCH" ]; then
  git fetch origin
  git checkout "$BRANCH"
  git pull origin "$BRANCH" 2>/dev/null || true
fi

COMMIT=$(git rev-parse --short HEAD)
echo "Deploying commit $COMMIT"

find . -name "*.html" \( -path "./admin/*" -o -maxdepth 1 \) \
  -exec sed -i "s/__COMMIT__/$COMMIT/g" {} +

echo "Asset version strings set to $COMMIT"

# Restart the Node.js service — adjust unit name if yours differs
if systemctl is-active --quiet peachplease 2>/dev/null; then
  sudo systemctl restart peachplease
  echo "Service restarted"
fi

echo "Done"
