# Let ready-when-green mark PRs ready

## Goal

When every check on a PR's head commit has passed, `ready-when-green.yml`
marks the PR ready, swaps `ready-when-green` for `needs-review`, and pings
the reviewer. Today it detects green, then `gh pr ready` fails with
`Resource not accessible by integration (markPullRequestReadyForReview)`
(runs 46754800692 and 46753996751 on PR #34). The step exits on that error,
so the hand-off never happens.

## Inputs

- `.github/workflows/ready-when-green.yml`
- `tasks/ready-when-green.md` (the original spec)
- Failing runs 46754800692 and 46753996751

### Cause

There's no REST endpoint for leaving draft. `gh pr ready` calls the GraphQL
mutation `markPullRequestReadyForReview`, and with `github.token` that
mutation needs `contents: write` as well as `pull-requests: write`. The
workflow grants `contents: read`, so the call is refused even though the
label calls (`issues: write`) succeed.

Options:

1. **`contents: write` on this job (chosen).** It's one line and needs no
   new secrets. The risk is small: `workflow_run` always runs the
   default-branch copy of the file, the job checks nothing out and runs no
   PR code, and it only calls the PR and label APIs.
2. **A GitHub App token** (`actions/create-github-app-token`). The write
   scope is narrower, and events the App causes can trigger other
   workflows. But Erica would have to create and install an App and store
   its ID and key as secrets. Not needed to fix this bug.
3. **A personal access token.** Ruled out: it's tied to one person, it
   expires, and its scope is too broad.

## API

`ready-when-green.yml`, from the point where every check has passed:

- `permissions` becomes `contents: write, checks: read, pull-requests: write,
  issues: write`, with a comment saying why `contents: write` is there.
- If the PR is a draft, it runs `gh pr ready`. **If that fails, the job
  doesn't stop:**
  - It records the failure and logs `::error::` with gh's message.
  - It still removes `ready-when-green`, adds `needs-review`, and pings the
    reviewer, so the work reaches review. Holding it back would leave the
    PR stuck in exactly the state this bug causes.
  - It posts one PR comment saying the PR couldn't be marked ready and
    should be marked ready by hand.
  - After the hand-off, the job exits 1, so the run shows red.
- Everything else (waiting while checks run, doing nothing on a stale head
  or a failure, no duplicate `needs-review`) stays as it is.

## Files touched

- `tasks/ready-when-green-permission.md`
- `.github/workflows/ready-when-green.yml`

## Acceptance criteria

- [ ] The job has `contents: write`, with a comment giving the reason.
- [ ] If `gh pr ready` fails, the label swap, `needs-review`, and ping still
      happen, a PR comment and an `::error::` say what failed, and the job
      exits non-zero.
- [ ] If it succeeds, the behavior is the same as today.
- [ ] The workflow YAML parses, `npm run lint` passes, and `bash -n` passes
      on the step script.
- [ ] After merge, this is verified on a new throwaway demo PR, not an
      existing one. It can't be tested before merge, because `workflow_run`
      uses the default branch's copy of the file. The steps:
  1. Create `demo/ready-when-green` from `main` and open a draft PR titled
     `[demo] ready-when-green check, do not merge`.
  2. Push one commit that changes a story under `src/`, so CI and A11y both
     run, and plants a lint error. Add `ready-when-green`.
  3. Check that the PR stays a draft with `ready-when-green`. The
     ready-when-green run reports "Not green (Lint)" and changes nothing.
  4. Push a commit that fixes the lint error. Once every check passes,
     check that the PR is ready, `ready-when-green` is gone,
     `needs-review` is on, the run is green, and no fallback comment was
     posted.
  5. Report the results in this PR, then close the demo PR unmerged and
     delete its branch. Grok will be pinged once for the demo PR. The
     title tells it not to review.

## Out of scope

- Moving to a GitHub App token (option 2).
- The A11y `Hand off` job. Known side effect: if the fallback fires and a
  person then marks the PR ready, that job adds `needs-review` again (a
  no-op) and pings the reviewer a second time.
- Branch protection or required checks.
