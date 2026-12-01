# Run the A11y hand-off after the report

## Goal

The A11y workflow hands off from one job that runs after the report, so the
Checks list reads in order and the hand-off rules live in one place. On #27,
`Hand off on ready` showed as skipped before `A11y report` had even
started. That was correct, because the event wasn't `ready_for_review`, but
it looked like the hand-off had been skipped.

## Inputs

- `.github/workflows/a11y.yml` as of #25. Today it has a `Hand off` step
  inside the `A11y report` job and a separate `Hand off on ready` job.

## API

- `A11y report` exposes `blocking` (the count from `summary.json`) as a job
  output. It no longer adds or removes labels.
- A single `Hand off` job replaces both the step and the `Hand off on ready`
  job. It has `needs: report` and `if: always()`, and runs only for
  same-repo PRs:
  - **The report ran:** if it errored before writing a count, do nothing.
    With blockers, add `a11y-blocked` and remove `needs-review`. When clean,
    remove `a11y-blocked`, and if the PR isn't a draft, add `needs-review`
    and ping the reviewer.
  - **The report was skipped (`ready_for_review`):** read the newest
    non-skipped `A11y report` check on the head commit. On success, add
    `needs-review` and ping. Otherwise, do nothing.
- Draft state is read when the hand-off runs, not from the event payload.

## Files touched

- `tasks/a11y-handoff-after-report.md`
- `.github/workflows/a11y.yml`
- `AGENTS.md`: the hand-off description

## Acceptance criteria

- [ ] `Hand off` runs after `A11y report` on every event and appears after
      it in the Checks list.
- [ ] The report job no longer changes labels. The hand-off job applies the
      same rules as before.
- [ ] On `ready_for_review`, the scan is skipped and the hand-off uses the
      head commit's last A11y check.
- [ ] A report that errors without a count changes no labels.
- [ ] The workflow YAML parses, and `npm run lint` passes.
- [ ] After merge: the all-clear demo shows `A11y report`, then `Hand off`.
      Marked ready, it gets `needs-review`.

## Out of scope

- Report content, scanning, or the agent.
- `claude.yml`.
