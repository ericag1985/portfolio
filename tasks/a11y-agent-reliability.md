# Keep the A11y report right when the agent doesn't run

## Goal

The A11y report stays correct across fix rounds. On #24, Claude pushed a
fix with a bot token, so `claude-code-action` refused to run the agent
("Workflow initiated by non-human actor"). The report then logged three
agent findings as 🟢 fixed even though nothing had changed, and the
confirmed contrast item fell back to axe's wording. The same round also
started two A11y runs, and one cancelled the other.

## Inputs

- `.github/workflows/a11y.yml`, and `scripts/a11y/` as of #23.
- The run on #24 at `291794e`.

## API

### 1. The agent runs after bot pushes

The agent step passes `allowed_bots: 'claude[bot],github-actions[bot]'` to
`claude-code-action`.

### 2. No agent output means no change to the agent's findings

- The hidden state keeps the last agent output it saw (`lastAgent`), and
  the serialized state escapes `>` so agent text can't end the HTML
  comment early.
- When a run has no `agent.json`, the report reuses `lastAgent`:
  - agent findings stay open
  - verdicts and wording on axe items stay as they were
  - nothing from the agent is logged as fixed
- The report then shows this line under the commit line:
  `⚠️ Agent review didn't run on this commit; its earlier findings weren't re-checked.`
- An `agent.json` that exists but is `{}` (no changed targets) counts as a
  run.

### 3. One A11y run per round

- `ready_for_review` no longer rescans. A separate `Hand off on ready` job
  looks at the A11y check on the PR's head commit:
  - success: it adds `needs-review` and pings the reviewer
  - failure: it does nothing
  - still running: it does nothing, because that run's own hand-off sees
    the PR as ready
- Concurrency moves to the scan job, so the hand-off job never cancels a
  scan.

### 4. A confirmed contrast failure blocks

When the agent confirms an axe `incomplete` `color-contrast` item, it keeps
axe's impact (usually `serious`) instead of `review`. It's listed under 🔴
and blocks like any other new serious finding. Contrast is measured, not a
judgment call. Other confirmed items stay under 🔵.

## Files touched

- `tasks/a11y-agent-reliability.md`
- `.github/workflows/a11y.yml`
- `.github/workflows/claude.yml`: its clean-UI-PR hand-off skips the
  skipped `A11y report` check that a `ready_for_review` event now leaves
- `scripts/a11y/types.ts`, `findings.ts`, `render.ts`, `report.test.ts`,
  `fixtures.ts`, `__golden__/*.md`
- `AGENTS.md`: the contrast exception and the agent-didn't-run note

## Acceptance criteria

- [ ] The agent step allows `claude[bot]` and `github-actions[bot]`.
- [ ] With no agent output, agent findings stay open with their IDs,
      confirmed wording is kept, nothing from the agent goes into the fix
      log, and the warning line shows.
- [ ] `{}` agent output counts as a run.
- [ ] Agent text containing `-->` doesn't break the hidden state.
- [ ] `ready_for_review` doesn't start a scan, and the hand-off job adds
      `needs-review` only when the head's A11y check succeeded.
- [ ] A confirmed contrast item is 🔴 and blocks. Other confirmed items
      stay 🔵.
- [ ] `npm run lint`, `npm run typecheck`, and `npm run test:unit` pass,
      and the workflow YAML parses.
- [ ] After merge, a fresh demo PR with an `@claude fix` round keeps the
      agent findings that weren't fixed open, and shows one A11y run per
      push.

## Out of scope

- New checks (PR 2: behavior checks).
- Acting on `fix: auto`.
- Making other agent findings block.
