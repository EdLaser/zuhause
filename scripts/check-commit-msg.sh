#!/usr/bin/env sh
# Validates a commit message against Conventional Commits 1.0.0.
# Usage: check-commit-msg.sh <file-with-message>   (or message on stdin with "-")
set -eu

TYPES="feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert"
MAX_HEADER=100

if [ "${1:-}" = "-" ] || [ -z "${1:-}" ]; then
  msg=$(cat)
else
  msg=$(cat "$1")
fi

# Ignore comment lines (git commit template) and take the first non-empty line.
header=$(printf '%s\n' "$msg" | grep -v '^#' | sed '/^[[:space:]]*$/d' | head -n 1)

# Let git-generated messages through.
case "$header" in
  Merge\ *|Revert\ \"*|fixup!\ *|squash!\ *|amend!\ *|Initial\ commit) exit 0 ;;
esac

pattern="^($TYPES)(\([a-z0-9._/-]+\))?!?: [^ ].*[^.]$"

fail() {
  printf '\n\033[31m✖ Invalid commit message:\033[0m %s\n\n' "$header" >&2
  printf '  %s\n\n' "$1" >&2
  cat >&2 <<HELP
  Expected: <type>(<optional scope>)!?: <description>

  Types:    $(printf '%s' "$TYPES" | sed 's/|/, /g')
  Examples: feat(planner): add drag-and-drop for furniture
            fix: keep walls snapped after undo
            feat(api)!: rename room endpoint

  See CONTRIBUTING.md and https://www.conventionalcommits.org
HELP
  exit 1
}

[ -n "$header" ] || fail "Message is empty."
printf '%s' "$header" | grep -Eq "$pattern" \
  || fail "Header does not match '<type>(scope): description' (lowercase type, no trailing period)."
[ "${#header}" -le "$MAX_HEADER" ] || fail "Header is ${#header} characters; keep it at most $MAX_HEADER."

# If there is a body, it must be separated from the header by a blank line.
second=$(printf '%s\n' "$msg" | grep -v '^#' | sed -n '2p')
[ -z "$second" ] || fail "Leave a blank line between the header and the body."

exit 0
