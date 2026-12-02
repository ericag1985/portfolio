#!/usr/bin/env bash
# Pings the review routine about a PR. Labels set with github.token start no
# workflows, so every path that adds `needs-review` with it calls this
# directly; review-ping.yml calls it for labels added any other way.
#
# Usage: scripts/ping-review.sh <pr-number>
#
# Env:
#   GITHUB_REPOSITORY             as in any workflow step
#   WEBHOOK_URL, WEBHOOK_AUTH     the review routine's webhook; without a
#                                 URL (a fork, or a repo without the
#                                 secret), this does nothing.
set -euo pipefail

[ -n "${WEBHOOK_URL:-}" ] || exit 0
curl -fsS -X POST "$WEBHOOK_URL" \
  -H "Authorization: ${WEBHOOK_AUTH:-}" \
  -H 'Content-Type: application/json' \
  -d "{\"repo\":\"$GITHUB_REPOSITORY\",\"pr\":$1}"
