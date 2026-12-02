#!/usr/bin/env bash
# Safety net for ready-when-green.sh: runs it on every open PR labeled
# `ready-when-green`, so a PR whose checks all passed still goes to review
# when GitHub drops or delays the event that should have handed it off.
# Events stay the fast path. See tasks/ready-when-green-sweep.md.
#
# Usage: scripts/ready-when-green-sweep.sh
#
# Env: as ready-when-green.sh (GH_TOKEN, GITHUB_REPOSITORY, WEBHOOK_URL,
# WEBHOOK_AUTH). Each PR runs in label mode with no RUN_SHA and no wait, so
# a PR whose checks are running or failed is left as it is, and one another
# run already claimed (by removing the label) is skipped.
#
# Prints one line per PR. Ends with status 1 if any PR's run failed, after
# trying every PR.
set -euo pipefail

repo=$GITHUB_REPOSITORY
handoff="$(dirname "$0")/ready-when-green.sh"

# The issues endpoint is the one that filters by label; it also lists
# issues, which have no `pull_request` key.
prs=()
page=1
while :; do
  # Stop on an empty page, not on one with only issues, so later pages of
  # PRs aren't hidden.
  items=$(gh api "repos/$repo/issues?state=open&labels=ready-when-green&per_page=100&page=$page" \
    --jq '.[] | if .pull_request then .number else "issue" end')
  [ -n "$items" ] || break
  while read -r n; do [ "$n" = issue ] || prs+=("$n"); done <<<"$items"
  page=$((page + 1))
done

if [ ${#prs[@]} -eq 0 ]; then
  echo "Nothing to sweep: no open PR has ready-when-green."
  exit 0
fi

# ready-when-green.sh says why it left a PR alone; anything else that exits
# 0 handed it off.
left_alone='No ready-when-green label|from a fork|Not green|No checks on the head yet|Waiting:|already gone'

failures=0
for pr in "${prs[@]}"; do
  set +e
  out=$(MODE=label RUN_SHA='' WAIT_SECONDS=0 bash "$handoff" "$pr" 2>&1)
  status=$?
  set -e

  echo "::group::PR #$pr"
  echo "$out"
  echo "::endgroup::"

  if [ "$status" -ne 0 ]; then
    failures=$((failures + 1))
    echo "PR #$pr: failed (exit $status): $(tail -n 1 <<<"$out")"
  elif reason=$(grep -E -m 1 "$left_alone" <<<"$out"); then
    echo "PR #$pr: left as it is: $reason"
  else
    echo "PR #$pr: handed off to review."
  fi
done

if [ "$failures" -gt 0 ]; then
  echo "::error::$failures of ${#prs[@]} PRs failed; see above."
  exit 1
fi
