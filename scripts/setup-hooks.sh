#!/usr/bin/env sh
# Points git at the versioned hooks in .githooks/. Runs automatically on `bun install`.
set -eu
root=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "Not a git checkout; skipping hook setup."; exit 0; }
cd "$root"
git config core.hooksPath .githooks
chmod +x .githooks/* scripts/*.sh
echo "Git hooks installed (core.hooksPath=.githooks)."
