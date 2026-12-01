# Ping the reviewer when needs-review is added outside the runner

## Goal

When a PR gets `needs-review` from outside the runner, for example from a
local session with Erica's `gh` auth, the review webhook is pinged, so Grok
picks the PR up without waiting for a push or a comment.

## Inputs

- The "Ping Alice for review" step in `.github/workflows/claude.yml`.
- The `ALICE_REVIEW_WEBHOOK_URL` and `ALICE_REVIEW_WEBHOOK_AUTH` secrets.

## API

New workflow `.github/workflows/review-ping.yml`:

- Trigger: `pull_request` with `types: [labeled]`.
- Runs only when `github.event.label.name == 'needs-review'` and the PR isn't
  from a fork.
- One step, the same curl as `claude.yml`: POST to
  `secrets.ALICE_REVIEW_WEBHOOK_URL` with the header
  `Authorization: <secrets.ALICE_REVIEW_WEBHOOK_AUTH>`, `Content-Type:
application/json`, and body `{"repo": "<owner/repo>", "pr": <number>}`.
  It exits 0 if the URL secret is empty.

The ping in `claude.yml` stays. Labels set with `github.token` don't trigger
workflows, so runner rounds (and the A11y hand-off) don't ping twice.

## Files touched

- `tasks/review-ping.md`
- `.github/workflows/review-ping.yml` (new)
- `AGENTS.md`: `needs-review` from either path pings the reviewer

## Acceptance criteria

- [ ] `review-ping.yml` runs only for the `needs-review` label on same-repo
      PRs, and posts the same request as `claude.yml`.
- [ ] It exits 0 when the URL secret is empty.
- [ ] `claude.yml` is unchanged.
- [ ] `AGENTS.md` says `needs-review` from either path pings the reviewer.
- [ ] `npm run lint` passes, and the workflow YAML parses.

## Out of scope

- Changes to the ping in `claude.yml` or `a11y.yml`.
- Other labels or events.
