#!/usr/bin/env sh
# Points git at the versioned hooks in .githooks/. Run once after cloning.
set -eu
cd "$(git rev-parse --show-toplevel)"
git config core.hooksPath .githooks
chmod +x .githooks/* scripts/*.sh
echo "Git hooks installed (core.hooksPath=.githooks)."
