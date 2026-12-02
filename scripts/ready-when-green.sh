#!/usr/bin/env bash
# Hands a PR to review once every check on its head commit has passed: marks
# it ready, swaps `ready-when-green` for `needs-review`, and pings the
# reviewer. See tasks/ready-when-green.md and tasks/ready-when-green-label.md.
#
# Usage: scripts/ready-when-green.sh <pr-number>
#
# Env:
#   GH_TOKEN, GITHUB_REPOSITORY   as in any workflow step
#   WEBHOOK_URL, WEBHOOK_AUTH     optional; the review routine's webhook
#   RUN_SHA                       optional; the commit a finished workflow
#                                 ran on. A run for an older head waits for
#                                 the run on the current one.
#   MODE                          "label" (default) needs `ready-when-green`.
#                                 "marked-ready" is a person marking the PR
#                                 ready: see below.
#   WAIT_SECONDS                  optional, default 0. How long to keep
#                                 polling while checks are missing or still
#                                 running, before leaving it to the next
#                                 finished run. A failed check stops at once.
#   POLL_SECONDS                  optional, default 20. Time between polls.
#
# Callers run the default branch's copy of this script, never a PR's: the
# token can write contents (marking ready needs it).
set -euo pipefail

PR=$1
MODE=${MODE:-label}
RUN_SHA=${RUN_SHA:-}
repo=$GITHUB_REPOSITORY
labels_api="repos/$repo/issues/$PR/labels"

WAIT_SECONDS=${WAIT_SECONDS:-0}
POLL_SECONDS=${POLL_SECONDS:-20}
deadline=$(($(date +%s) + WAIT_SECONDS))

# Matches the A11y workflow's `paths` filter.
touches_ui() {
  local page=1 files
  while :; do
    files=$(gh api "repos/$repo/pulls/$PR/files?per_page=100&page=$page" --jq '.[].filename')
    [ -n "$files" ] || return 1
    if grep -qE '^(src|\.storybook)/' <<<"$files"; then return 0; fi
    page=$((page + 1))
  done
}

has_label() { case " $labels " in *" $1 "*) return 0 ;; esac; return 1; }

# Not green yet. A PR marked ready by hand gets the label, so the next CI or
# A11y run to finish hands it off.
not_yet() {
  echo "$1"
  if [ "$MODE" = "marked-ready" ] && ! has_label ready-when-green; then
    gh api "$labels_api" -f 'labels[]=ready-when-green' > /dev/null
    echo "Added ready-when-green; the next check to finish will hand it off."
  fi
  exit 0
}

# With WAIT_SECONDS, checks that haven't all finished are polled until they
# have, instead of left to the next workflow_run. claude.yml needs this:
# GitHub starts no workflow_run for runs from the runner's own pushes, so
# after a runner round nothing else would look again.
while :; do
  pr=$(gh api "repos/$repo/pulls/$PR")
  head=$(jq -r .head.sha <<<"$pr")
  labels=$(jq -r '[.labels[].name] | join(" ")' <<<"$pr")

  if [ "$(jq -r .head.repo.full_name <<<"$pr")" != "$repo" ]; then
    echo "PR #$PR is from a fork; nothing to do."
    exit 0
  fi

  if [ "$MODE" = "marked-ready" ]; then
    # A person marked it ready. On a UI PR the A11y workflow's Hand off job
    # handles that; any other PR is handled here, as if it had the label.
    if touches_ui; then
      echo "PR #$PR changes UI; the A11y workflow's Hand off job handles this."
      exit 0
    fi
  elif ! has_label ready-when-green; then
    # While waiting, this also means another run already handed it off.
    echo "No ready-when-green label; nothing to do."
    exit 0
  fi

  if [ -n "$RUN_SHA" ] && [ "$head" != "$RUN_SHA" ]; then
    echo "This run was for $RUN_SHA, but the head is now $head; waiting for that run."
    exit 0
  fi

  # Every check on the head commit except this hand-off's own, and Review
  # ping's, which runs on every label added and may not have finished yet.
  checks=$(gh api "repos/$repo/commits/$head/check-runs?per_page=100" \
    --jq '[.check_runs[] | select(.name != "Ready when green" and .name != "Ping reviewer")]')
  total=$(jq length <<<"$checks")
  pending=$(jq '[.[] | select(.status != "completed")] | length' <<<"$checks")
  failed=$(jq -r '[.[] | select(.status == "completed" and (.conclusion | IN("success", "skipped", "neutral") | not)) | .name] | join(", ")' <<<"$checks")
  echo "Checks on $head: $total total, $pending still running."

  if [ -n "$failed" ]; then
    not_yet "Not green ($failed); the PR stays as it is."
  fi
  # No checks yet means CI hasn't registered its runs (a push just happened):
  # nothing has been checked, so that isn't green either.
  if [ "$total" -gt 0 ] && [ "$pending" -eq 0 ]; then
    break
  fi
  if [ "$(date +%s)" -lt "$deadline" ]; then
    sleep "$POLL_SECONDS"
    continue
  fi
  if [ "$total" -eq 0 ]; then
    not_yet "No checks on the head yet; the first check to finish will run this again."
  fi
  not_yet "Waiting: the last check to finish will run this again."
done

# Removing the label claims the hand-off. Several callers can get here for
# the same commit (a finished run, the label being added, the end of
# Claude's run), and only the one that removes it goes on, so the reviewer
# is pinged once.
if has_label ready-when-green; then
  if ! gh api -X DELETE "$labels_api/ready-when-green" > /dev/null 2>&1; then
    echo "ready-when-green is already gone; another run is handing this off."
    exit 0
  fi
fi

# If marking ready fails, the PR still goes to review: holding it back would
# leave it stuck as a draft. The failure is reported on the PR and the run
# ends red once the hand-off is done.
ready_error=""
if [ "$(jq .draft <<<"$pr")" = "true" ]; then
  if ! ready_error=$(gh pr ready "$PR" --repo "$repo" 2>&1); then
    echo "::error::Couldn't mark PR #$PR ready: $ready_error"
  else
    ready_error=""
  fi
fi

if has_label needs-review; then
  echo "Already has needs-review."
else
  gh api "$labels_api" -f 'labels[]=needs-review' > /dev/null
  # Labels set with github.token can't trigger other workflows, so the
  # review routine is pinged directly.
  if [ -n "${WEBHOOK_URL:-}" ]; then
    curl -fsS -X POST "$WEBHOOK_URL" \
      -H "Authorization: ${WEBHOOK_AUTH:-}" \
      -H 'Content-Type: application/json' \
      -d "{\"repo\":\"$repo\",\"pr\":$PR}"
  fi
fi

if [ -n "$ready_error" ]; then
  run_url="${GITHUB_SERVER_URL:-https://github.com}/$repo/actions/runs/${GITHUB_RUN_ID:-}"
  gh api "repos/$repo/issues/$PR/comments" -F body=@- > /dev/null <<MSG
Every check passed and this PR went to review, but it couldn't be marked ready for review, so it's still a draft. Please mark it ready by hand.

\`gh pr ready\` said: \`$ready_error\` ([run]($run_url))
MSG
  exit 1
fi
