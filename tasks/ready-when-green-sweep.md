# Sweep for PRs a dropped event left waiting

## Goal

A PR with `ready-when-green` and every check green is handed to review
within about 15 minutes, even when GitHub drops or delays the event that
should have done it. On Dec 2, `workflow_run` events went missing or
arrived up to 15 minutes late (#38 at 19:26, #41 at 15:59 and 16:31), and
#34's never came on Dec 1. Events stay the fast path; the sweep is the
safety net.

## Inputs

- `scripts/ready-when-green.sh` and its tests (from #41)
- `.github/workflows/ready-when-green.yml`

## API

### `scripts/ready-when-green-sweep.sh`

- Lists the repo's open PRs labeled `ready-when-green`.
- Runs `ready-when-green.sh` on each, in its default `label` mode, with no
  `RUN_SHA` and no wait. So a PR whose checks are still running or have
  failed is left as it is, a fork is skipped, and a PR whose hand-off
  another run already claimed is skipped.
- One PR failing doesn't stop the others; the job ends red if any failed.
- Prints one line per PR saying what happened.

### `ready-when-green.yml`

A second job, `Sweep`, on:

- `schedule`: every 15 minutes, at minutes 7, 22, 37, and 52 (away from
  the top of the hour, when GitHub delays scheduled runs most).
- `workflow_dispatch`, so anyone can run a sweep by hand.

Like the existing job, it runs `main`'s copy of the scripts and no PR code.
It relies on the existing label claim, so it can't double-ping when it races
an event run.

## Files touched

- `tasks/ready-when-green-sweep.md`
- `scripts/ready-when-green-sweep.sh` (new)
- `scripts/ready-when-green-sweep.test.ts` (new)
- `.github/workflows/ready-when-green.yml`
- `AGENTS.md` (one sentence in Build step 3)

## Acceptance criteria

- [ ] Tests run against a fake `gh` and cover: no labeled PRs does nothing;
      only open, labeled PRs are swept; a green PR is handed off and a
      pending one left alone; one PR failing doesn't stop the rest, and the
      job ends red.
- [ ] `npm run format`, `npm run lint`, and `npm run test:unit` pass, and
      the workflow YAML parses.
- [ ] After merging: a manual `workflow_dispatch` run and a scheduled run
      both complete and log a line per labeled PR (or "nothing to sweep").

## Out of scope

- Skipping closed PRs in event-triggered runs (a separate follow-up). The
  sweep only lists open PRs.
- `marked-ready` handling. The sweep only acts on the label.
- Changing the event triggers or `claude.yml`'s wait.
- Forcing a dropped event to test the sweep live. There's no way to cause
  one, so the real test is the next time GitHub drops one.

## Decisions

- Erica: approved as drafted, with a 15-minute interval.
- Known and accepted: the sweep has its own concurrency group
  (`ready-when-green-sweep`), so it doesn't share a pending slot with the
  per-PR event runs. A sweep and an event run can both work on the same PR;
  the label claim in `ready-when-green.sh` makes sure only one hands it off.
