#!/usr/bin/env bash
# PreToolUse hook for the Bash tool: guards `git push`.
#
# When Claude runs a git push, this runs the merchant console's tests and
# production build against the committed HEAD (what the push sends, not the
# working tree), in a temporary copy so it never touches the dev server's
# .next directory. If either fails, the push is blocked (exit 2) and the
# reason, plus where to read the output, goes back to Claude. Any other Bash
# command passes straight through.
#
# Fails closed: if a push is (or might be) happening and the checks cannot
# run for any reason (a missing tool, unreadable input, no repository, a
# failed copy), the push is blocked rather than waved through. Timeouts and
# crashes are blocked too, via "onFailure": "block" in .claude/settings.json.

set -uo pipefail

APP_DIR="build-battle/merchant-console"

block() {
  echo "Push blocked: $*" >&2
  exit 2
}

input=$(cat)

# Match `git push`, allowing global options in between (`git -C dir push`),
# but not subcommands that merely take a `push` argument (`git stash push`).
# Uses bash's own regex matching so it needs no external grep.
push_re='(^|[;&|(`[:space:]])git([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+push([[:space:]]|$)'

if ! command -v jq >/dev/null 2>&1 \
  || ! command=$(jq -er '.tool_input.command // ""' <<<"$input" 2>/dev/null); then
  # Cannot read the command reliably. Let it through only if the raw input
  # cannot possibly contain a push.
  [[ $input == *push* ]] || exit 0
  block "the pre-push check could not read the command (jq is missing or the hook input is not valid JSON), so it cannot tell whether this is a git push. Install jq (e.g. \`brew install jq\`) and try again."
fi
cwd=$(jq -r '.cwd // empty' <<<"$input" 2>/dev/null)

[[ $command =~ $push_re ]] || exit 0

for tool in git tar npm mktemp; do
  command -v "$tool" >/dev/null 2>&1 \
    || block "the pre-push check needs \`$tool\`, which is not on PATH, so the tests and build cannot run."
done

dir="${cwd:-${CLAUDE_PROJECT_DIR:-.}}"
root=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) \
  || block "the pre-push check could not find a git repository from $dir, so it cannot check what is being pushed. Run the push from inside the repository."

# Nothing to check if this repository has no merchant console at HEAD.
if ! git -C "$root" cat-file -e "HEAD:$APP_DIR/package.json" 2>/dev/null; then
  exit 0
fi

if [ ! -d "$root/$APP_DIR/node_modules" ]; then
  block "$root/$APP_DIR/node_modules is missing, so the tests and build cannot run. Run \`npm install\` in $APP_DIR first."
fi

work=$(mktemp -d "${TMPDIR:-/tmp}/pre-push-check.XXXXXX") \
  || block "the pre-push check could not create a temporary directory for the build."
git -C "$root" archive HEAD "$APP_DIR" | tar -x -C "$work" \
  || block "the pre-push check could not copy HEAD of $APP_DIR into $work."
ln -s "$root/$APP_DIR/node_modules" "$work/$APP_DIR/node_modules" \
  || block "the pre-push check could not link node_modules into $work."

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
