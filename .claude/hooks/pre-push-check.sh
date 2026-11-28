#!/usr/bin/env bash
# PreToolUse hook for the Bash tool: guards `git push`.
#
# When Claude runs a git push, this runs the merchant console's tests and
# production build against the committed HEAD (what the push sends, not the
# working tree), in a temporary copy so it never touches the dev server's
# .next directory. If either fails, the push is blocked (exit 2) and the
# reason, plus where to read the output, goes back to Claude. Any other Bash
# command passes straight through.

set -uo pipefail

APP_DIR="build-battle/merchant-console"

input=$(cat)
command=$(jq -r '.tool_input.command // ""' <<<"$input")
cwd=$(jq -r '.cwd // empty' <<<"$input")

# Match `git push`, allowing global options in between (`git -C dir push`),
# but not subcommands that merely take a `push` argument (`git stash push`).
push_re='(^|[;&|(`[:space:]])git([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+push([[:space:]]|$)'
if ! grep -Eq "$push_re" <<<"$command"; then
  exit 0
fi

root=$(git -C "${cwd:-${CLAUDE_PROJECT_DIR:-.}}" rev-parse --show-toplevel 2>/dev/null) || exit 0

# Nothing to check if this repository has no merchant console at HEAD.
if ! git -C "$root" cat-file -e "HEAD:$APP_DIR/package.json" 2>/dev/null; then
  exit 0
fi

if [ ! -d "$root/$APP_DIR/node_modules" ]; then
  echo "Push blocked: $root/$APP_DIR/node_modules is missing, so the tests and build cannot run. Run \`npm install\` in $APP_DIR first." >&2
  exit 2
fi

work=$(mktemp -d "${TMPDIR:-/tmp}/pre-push-check.XXXXXX")
git -C "$root" archive HEAD "$APP_DIR" | tar -x -C "$work"
ln -s "$root/$APP_DIR/node_modules" "$work/$APP_DIR/node_modules"

test_log="$work/test.log"
build_log="$work/build.log"
failed=()

(cd "$work/$APP_DIR" && npm test) >"$test_log" 2>&1 || failed+=("tests (npm test)")
(cd "$work/$APP_DIR" && npm run build) >"$build_log" 2>&1 || failed+=("build (npm run build)")

if [ ${#failed[@]} -eq 0 ]; then
  rm -rf "$work"
  exit 0
fi

head_sha=$(git -C "$root" rev-parse --short HEAD)
{
  echo "Push blocked: pre-push check failed on HEAD ($head_sha) of $APP_DIR."
  for step in "${failed[@]}"; do
    case "$step" in
      tests*) echo "  - FAILED: $step. Full output: cat \"$test_log\"" ;;
      build*) echo "  - FAILED: $step. Full output: cat \"$build_log\"" ;;
    esac
  done
  echo "Fix and commit, then push again. Last lines of each failing step:"
  for step in "${failed[@]}"; do
    case "$step" in
      tests*) echo "--- tests ---"; tail -n 15 "$test_log" ;;
      build*) echo "--- build ---"; tail -n 15 "$build_log" ;;
    esac
  done
} >&2
exit 2
