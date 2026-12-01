# Mark PRs ready only when CI is green

## Goal

A PR is marked ready for review only once every check on its head commit
has passed. On UI PRs that includes a clean A11y report, so a11y work never
goes to review until nothing blocks. Today Claude runs `gh pr ready` at the
end of every round, before CI has even started, so a PR could be ready for
review while its checks fail (a Prettier failure did this on a demo PR).

## Inputs

- `.github/workflows/claude.yml`: its end-of-round prompt, the
  `Hand off a clean UI PR` step, and the `Ping Alice for review` step.
- `.github/workflows/a11y.yml`'s `Hand off` job, which stays as it is.

## API

### Claude ends every round with a label

Build rounds, review-fix rounds, and a11y fix requests all end the same way:

1. `npm run format`, then `npm run lint`, before pushing.
2. Update the PR description, as today.
3. `gh pr edit --add-label ready-when-green`. Claude never runs `gh pr ready`
   and never adds `needs-review`. `gh pr ready` is removed from its allowed
   tools.

### `ready-when-green.yml` (new)

- Trigger: `workflow_run` for `CI` and `A11y`, `completed`.
- It acts only on a same-repo PR that has `ready-when-green` and whose head
  is the commit that just finished.
- When every check run on the head commit has finished and each one
  succeeded or was skipped (any still running: wait for its own
  completion; any failure: leave the PR as it is), it:
  - marks the PR ready, if it's a draft
  - removes `ready-when-green`
  - adds `needs-review` and pings the review webhook, unless `needs-review`
    is already there

### `claude.yml` clean-up

The `Hand off a clean UI PR` and `Ping Alice for review` steps are removed.
`ready-when-green.yml` does both jobs now, after CI.

### `package.json`

New script: `"format": "prettier --write ."`.

## Files touched

- `tasks/ready-when-green.md`
- `.github/workflows/ready-when-green.yml` (new)
- `.github/workflows/claude.yml`
- `package.json`
- `AGENTS.md`: Build step 3, the a11y fix-request rules, and Review step 1
- The `ready-when-green` label (created with `gh api`)

## Acceptance criteria

- [ ] Claude's end-of-round prompt adds `ready-when-green`, runs `format` and
      `lint` first, and never marks a PR ready or adds `needs-review`.
- [ ] `ready-when-green.yml` marks a labeled PR ready and hands it off only
      when every check on its head passed. It waits while checks are
      running, and does nothing on a failure or a stale head.
- [ ] The `claude.yml` hand-off and ping steps are gone.
- [ ] `npm run format` exists. `npm run lint` passes, and the workflow YAML
      parses.
- [ ] After merge, a fix request on a demo PR leaves it a draft while
      anything blocks, and marks it ready with `needs-review` once
      everything is green.

## Out of scope

- The A11y workflow's `Hand off` job, which still handles PRs that a person
  marks ready.
- Branch protection or required checks.
