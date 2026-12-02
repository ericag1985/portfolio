# Hand off however the PR becomes green and labeled

## Goal

A PR with `ready-when-green` is handed to review once every check on its
head commit has passed, whichever came last: the checks or the label. Today
`ready-when-green.yml` only looks when CI or A11y finishes, so a label added
after the last check finished is never acted on. PR #38 got stuck this
way: CI went green at 15:28:22, the workflow logged "No ready-when-green
label; nothing to do." at 15:28:27, and the label came at 15:32:57.

It can happen on the runner too: Claude pushes, writes the description, and
labels last, and CI can finish first. A `labeled` trigger alone doesn't
cover that, because `claude.yml` labels with `github.token`, and events made
with it start no workflows.

And after a runner round, the only path left is a `workflow_run` when CI or
A11y finishes, and that can't be counted on. #34's runner push on Dec 1 got
none. On Dec 2, #41's round-1 fix (CI green at 15:59:53) got none either,
but that fell inside a GitHub Actions incident: no `workflow_run`
deliveries at all after 15:47, even for CI runs from `ericag1985`. Whether
runner pushes are a special case is unproven. Either way, the runner's
hand-off shouldn't depend on it.

Also: a person marking a PR ready hands it off through the A11y workflow's
`Hand off` job, but that workflow only runs for UI changes. A PR without
them, marked ready by hand, never gets `needs-review`.

## Inputs

- `.github/workflows/ready-when-green.yml` (logic and permissions as of
  #35)
- `.github/workflows/claude.yml`
- `.github/workflows/review-ping.yml` (its job also runs on `labeled`)
- The A11y workflow's `paths` filter, `src/**` and `.storybook/**`

## API

### `scripts/ready-when-green.sh <pr>`

The hand-off logic, moved out of the workflow, unchanged except as noted.
Env: `GH_TOKEN`, `GITHUB_REPOSITORY`, optional `WEBHOOK_URL` and
`WEBHOOK_AUTH`, optional `RUN_SHA`, and `MODE`.

- `MODE=label` (default): needs `ready-when-green`. If `RUN_SHA` is set and
  isn't the head, it waits for that run, as today.
- `MODE=marked-ready`: a person marked the PR ready. If the PR touches
  `src/` or `.storybook/`, it stops: the A11y `Hand off` job owns that.
  Otherwise it acts as if the label were there. If the checks aren't green
  yet, it adds `ready-when-green`, so the next CI run finishes the hand-off.
- Fork PRs: it does nothing.
- Checks it leaves out: its own (`Ready when green`) and `Ping reviewer`,
  which runs on every `labeled` event and could still be queued.
- Removing `ready-when-green` claims the hand-off. If that fails because the
  label is already gone, another run is handing off, so it stops. No double
  ping.
- Marking ready, the error comment when that fails, `needs-review`, and the
  ping work as today.
- `WAIT_SECONDS` (default 0): while checks are missing or still running,
  it re-reads the PR and its checks every `POLL_SECONDS` (default 20) until
  they've all finished or the time runs out, instead of leaving it to the
  next `workflow_run`. A failed check, a missing label (another run handed
  off), or a fork stops it at once. When time runs out it leaves the label
  as it is.

### Callers

Each one checks out only the default branch's copy of the script and runs
no PR code.

| Caller                                                          | When                                                     |
| --------------------------------------------------------------- | -------------------------------------------------------- |
| `ready-when-green.yml`, `workflow_run`                          | CI or A11y finishes (as today)                           |
| `ready-when-green.yml`, `pull_request_target: labeled`          | `ready-when-green` added by a person or a local session  |
| `ready-when-green.yml`, `pull_request_target: ready_for_review` | A person marks a PR ready (`marked-ready`)               |
| `claude.yml`, new `Ready when green` job after the Claude job   | Claude's run ends; waits up to 25 minutes for the checks |

All share the concurrency group `ready-when-green-<pr>`.

## Files touched

- `tasks/ready-when-green-label.md`
- `scripts/ready-when-green.sh` (new)
- `scripts/ready-when-green.test.ts` (new)
- `.github/workflows/ready-when-green.yml`
- `.github/workflows/claude.yml`
- `AGENTS.md` (Build step 3 and the A11y hand-off paragraph)

## Acceptance criteria

- [ ] Unit tests run the script against a fake `gh` and cover: no label;
      green, which hands off once; checks still running; a check failing; a
      stale `RUN_SHA`; the label already claimed; `Ping reviewer` still
      queued; `needs-review` already there; `gh pr ready` failing; a fork;
      and `marked-ready` on a UI PR, on a green non-UI PR, and on a pending
      one.
- [ ] `npm run format`, `npm run lint`, and `npm run test:unit` pass, and
      the workflow YAML parses.
- [ ] Unit tests for waiting: running checks that then pass hand off; a
      head with no checks that then gets them hands off; a check failing
      while waiting stops at once; the label going while waiting stops; and
      running out of time leaves the label.
- [ ] After merging: the next runner round (`@claude` on a PR) is handed
      off without anyone touching it, once its checks pass.
- [ ] After merging: on a PR whose CI is already green, adding
      `ready-when-green` marks it ready with `needs-review`. (PR #38, which
      is stuck that way, is the test.) This can't run before merging:
      `pull_request_target` runs `main`'s copy of the workflow.

## Out of scope

- Live tests of the `claude.yml` job and of `ready_for_review` before
  merging: both only run from `main`'s copy.
- The A11y `Hand off` job.
- The slow Playwright install in `claude.yml` (#38 fixes it for CI and
  A11y).

## Decisions

- Erica: fix both the late label and the non-UI ready gap.
- Erica: after round 1's runner push got no `workflow_run`,
  make whatever changes it takes for runner rounds to hand off. This adds
  `WAIT_SECONDS` and has `claude.yml`'s job wait.
