# Faster A11y report and Storybook tests

## Goal

Cut the A11y report from about 195 s to under 90 s, and Storybook tests
from 147–338 s to under 45 s. The report, its IDs, the hand-off, and the
blocking behavior stay the same.

Measured before this change (CI runs for PRs #31–#35, plus local scans):

- Storybook tests: the tests take 8–12 s. "Install Playwright browser" takes
  17–338 s. The slow runs are `apt-get` fetching 9 font packages (CJK, Thai,
  unifont, X11 fonts) for `--with-deps` from a slow mirror. The browser
  download is about 5 s.
- A11y report: install 15–41 s (once 256 s), build 9 s, scan 54–65 s,
  build and scan base 58–72 s, agent 22–35 s.
- The scan waits more than it works: 62 s wall time, 9 s CPU. With both
  themes in parallel and 4 pages per theme, PR #32's branch scans in 16 s
  instead of 68 s, with identical output.
- The scan starts before a story's `play` function finishes (about 500 ms
  early), and can collide with Storybook's own axe run ("Axe is already
  running"). Tooltip snapshots flip between runs today because of it.

## Inputs

- `scripts/a11y/scan.ts`
- `.github/workflows/a11y.yml`
- `.github/workflows/ci.yml` (Storybook tests job)
- `tasks/a11y-report.md`

## API

- `npm run a11y:scan` takes `--concurrency <n>`: pages open at once per
  theme (default 4). Both themes run at the same time. `head.json` keeps its
  shape and order.
- Before running axe on a story, the scan waits for Storybook's render
  phase (`play` included) to reach `finished`, `errored`, or `aborted`.
  Each story is scanned in its final state after `play`.

## Changes

1. **Playwright install** (both jobs): cache `~/.cache/ms-playwright`, keyed
   by the installed Playwright version, and drop `--with-deps`. The runner
   already has the browser's libraries; `--with-deps` only adds non-Latin
   fonts. On a cache hit the install is skipped.
2. **Parallel scan** with the render-phase wait (see API).
3. **Base scan cache**:
   - Key: `a11y-base-<hash of scan.ts, findings.ts, types.ts,
package-lock.json>-<base SHA>`. A PR that changes the scanner or the
     axe or Playwright version misses and falls back to the full base build,
     so new and existing findings are still compared like for like.
   - New `a11y-base.yml` runs on every push to `main`, builds and scans it,
     and saves the cache.
   - A PR run that misses saves its own base scan, so later rounds on that
     PR hit the cache even before the `main` run exists.
   - If the base scan fails, nothing is saved and every finding counts as
     new, as today.

## Files touched

- `tasks/faster-checks.md`
- `scripts/a11y/scan.ts`
- `.github/workflows/a11y.yml`
- `.github/workflows/a11y-base.yml` (new)
- `.github/workflows/ci.yml` (Storybook tests job only)
- `tasks/a11y-report.md` (pipeline section notes the cache)

## Acceptance criteria

- [ ] `npm run format`, `npm run lint`, `npm run typecheck`, and
      `npm run test:unit` pass, golden fixtures included.
- [ ] A local scan of `main` and of PR #32's branch gives the same findings
      at `--concurrency 1` and `4`.
- [ ] On this PR, Storybook tests passes on a cold-cache run and a warm one,
      and the warm run takes under 45 s.
- [ ] Demo PRs off this branch (#39 with #32's planted issues, #40 like
      #33) get the same tool findings, verdict, blocking count, and labels
      as #32 and #33, and a second push to one of them hits the base cache.
      These ran before this PR replaced #38.
- [ ] The PR description has a before-and-after timing table from those
      real runs.
- [ ] After merging: new demo PRs off `main` get the full report,
      including the agent review, which can't run while `a11y.yml` differs
      from `main`. A second push to one of them hits the base cache, and its
      A11y report takes under 90 s.

## Out of scope

- Scanning only changed stories. A full scan is about 16 s after this
  change; scanning less saves at most about 12 s, risks missing token or
  shared-component regressions, and breaks the "fixed since the last run"
  line.
- Reusing `dist/` as an artifact. The PR build takes 9 s; waiting on another
  job and downloading its output costs more.
- Storybook tests sharding, another runner, or dropping its story-level axe
  checks. The tests take about 10 s and are the local gate.
- Agent review time.

## Decisions

- Erica: scanning each story's final state after `play` is fine.
- Erica: the two demo PRs stay open; if they work, they replace #32 and #33
  as the demo PRs.
- Erica: close #38, #39, and #40 and start over from a fresh branch off
  `main`. #38 was branched from a stale `main` and later had `main` merged
  in. The new demo PRs are opened off `main` after this merges, so their
  first report includes the agent. #32 and #33 stay open until then.
