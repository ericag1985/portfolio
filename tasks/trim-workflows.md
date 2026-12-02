# Trim workflow duplication

## Goal

The workflows say each thing once. Node setup, the Playwright browser cache,
the A11y base-scan cache key, and the review ping each live in one place, so
changing one of them is one edit. `@claude` runs stop paying for the
uncached `--with-deps` browser install that #42 removed from CI and A11y,
and no job can run for GitHub's 6-hour default. The specs of merged work
leave `tasks/`: each one stays in its PR and in git history.

## Inputs

- The workflow audit from Dec 2 (in the session with Erica)
- `.github/workflows/*.yml`
- `scripts/ready-when-green.sh` and its tests

## API

### `.github/actions/setup` (new composite action)

Runs `setup-node` (Node 22, npm cache) and `npm ci`. With
`playwright: 'true'`, it also restores or installs the Playwright Chromium
headless shell, cached by Playwright version, without `--with-deps`. Callers
check out first.

### `.github/actions/a11y-base-key` (new composite action)

Input `sha`, output `key`: the A11y base-scan cache key, built from the hash
of the scanner files and the lockfile, plus the SHA. `a11y.yml` and
`a11y-base.yml` both use it, so the key can't drift.

### `scripts/ping-review.sh <pr>` (new)

Posts `{"repo", "pr"}` to `WEBHOOK_URL` with `WEBHOOK_AUTH`, and does
nothing when `WEBHOOK_URL` is unset. `ready-when-green.sh`, the A11y
workflow's `Hand off` job, and `review-ping.yml` call it instead of their
own `curl`. As now, the jobs that hold a write token run the default
branch's copy.

## Files touched

- `tasks/trim-workflows.md`
- `.github/actions/setup/action.yml` (new)
- `.github/actions/a11y-base-key/action.yml` (new)
- `scripts/ping-review.sh` (new)
- `scripts/ready-when-green.sh`, `scripts/ready-when-green-sweep.sh`
  (comments only, for the second)
- `tasks/*.md` except this spec (deleted)
- `.github/workflows/ci.yml`, `a11y.yml`, `a11y-base.yml`, `claude.yml`,
  `pages.yml`, `ready-when-green.yml`, `review-ping.yml`

## Acceptance criteria

- [ ] `ci.yml`, `a11y.yml`, `a11y-base.yml`, `claude.yml`, and `pages.yml`
      use `.github/actions/setup` and repeat no Node or Playwright setup.
- [ ] `claude.yml` installs the browser through the cached `--only-shell`
      path, not `--with-deps`.
- [ ] The base-scan key is defined only in `.github/actions/a11y-base-key`.
- [ ] The review-ping `curl` appears only in `scripts/ping-review.sh`.
- [ ] Every job in `ci.yml` and `pages.yml` has `timeout-minutes`.
- [ ] Cleanups: `pages.yml` drops `actions: read`; `claude.yml` drops the
      default `fetch-depth: 1`; CI's concurrency group drops its redundant
      `ci-` prefix.
- [ ] `tasks/` holds only this spec, and no file points at a deleted spec:
      code comments cite the spec's PR (for example, "See #42") instead.
- [ ] `npm run format`, `npm run lint`, and `npm run test:unit` pass, and
      every workflow and action YAML parses.
- [ ] On this PR, CI passes with the same checks as before.
- [ ] After merging: the next push to `main` runs Pages and A11y base green,
      the next UI PR's A11y report passes and hits the base-scan cache, and
      the next `@claude` run's setup takes under 15 s on a cache hit. (A11y
      runs only on UI PRs and `claude.yml` only on comments, so neither runs
      on this PR.)

## Out of scope

- Renaming the `ALICE_REVIEW_WEBHOOK_*` secrets. Erica would have to
  re-create them in the repo settings. That can be its own change.
- Bumping `actions/upload-artifact@v4`. Its newer versions can't be
  checked from the build session.
- Merging CI's parallel jobs. Minutes are free on this public repo, and one
  check per stage is on purpose.
- The A11y report finding its own comment only among the first 100 (a
  separate follow-up).
- Any change to what the checks test or when workflows trigger.

## Decisions

- Erica: approved the audit's items 1–5 and its small cleanups as one PR,
  and asked to clear out `tasks/` in the same PR.
- The secret rename and the `upload-artifact` bump were left out, as above.
