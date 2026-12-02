# No false green in the hand-off

## Goal

`ready-when-green.sh` hands a PR to review only when the checks that must
run on it have actually run and passed. A skipped check, or a run GitHub is
holding for approval, never counts as green.

On Dec 2, a demo PR's fix round was handed off with no CI or A11y run at
all. Both runs were waiting for approval (`action_required`), so the head
had no real checks. Its only other check was the `Sweep` job, skipped,
which `ready-when-green.yml` leaves on every commit it runs for. The script
counted that as one passing check, so the "no checks yet" guard let it
through.

## Inputs

- `scripts/ready-when-green.sh` and its tests
- `scripts/ready-when-green-sweep.test.ts` (shares the check fixtures)
- `.github/workflows/ready-when-green.yml`
- `.github/workflows/ci.yml` (job names)

## API

### `ready-when-green.sh`

- Skipped checks still don't fail a PR, but they no longer count as having
  run.
- Required checks: CI's five jobs (`Lint`, `Unit tests`, `Build site`,
  `Build Storybook`, `Storybook tests`), plus `A11y report` on a PR that
  changes UI (the A11y workflow's `paths`). Until each has a run that isn't
  skipped, the PR is waiting, as with a check still running, and the output
  names what's missing.
- Renaming one of those jobs makes hand-offs wait until the list is
  updated. It fails safe: never a false green.

### `ready-when-green-sweep.yml` (new)

The `Sweep` job moves here from `ready-when-green.yml`, unchanged. It runs
only on its schedule and by hand, so it leaves no check on PR commits.

## Files touched

- `tasks/no-false-green.md`
- `scripts/ready-when-green.sh`
- `scripts/ready-when-green.test.ts`
- `scripts/ready-when-green-sweep.sh` (it matches the script's "waiting"
  messages to report what happened)
- `scripts/ready-when-green-sweep.test.ts`
- `.github/workflows/ready-when-green.yml`
- `.github/workflows/ready-when-green-sweep.yml` (new)

## Acceptance criteria

- [ ] Tests cover: a head with only skipped checks isn't green; a missing
      CI job keeps the PR waiting and names it; a UI PR without an
      `A11y report` run waits, and one with a passing report is handed off;
      a skipped `A11y report` (from a `ready_for_review` event) doesn't
      count as its run.
- [ ] Every existing hand-off test still passes, with fixtures that include
      the required checks.
- [ ] `npm run format`, `npm run lint`, and `npm run test:unit` pass, and
      `actionlint` and `shellcheck` are clean.
- [ ] After merging: a demo PR's next fix round waits while its CI and A11y
      runs wait for approval, then is handed off once they've run green.

## Out of scope

- Why GitHub asks for approval on runs from `github-actions[bot]` pushes,
  or approving them automatically. The approval itself is a setting or a
  GitHub policy; this change only makes sure it can't cause a false green.
- Skipping closed PRs in event-triggered runs.

## Decisions

- Erica: asked for a guard against false green after the demo PR was
  handed off on Dec 2.
- Requiring CI's and A11y's checks by name was added in the session to
  cover runs that never start. Erica can drop it and keep only "skipped
  doesn't count as run".
