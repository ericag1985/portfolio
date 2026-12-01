# Make the A11y agent dependable and keep a fix log

## Goal

The A11y report never silently loses an issue, gives the same answer from
run to run, and keeps a log of everything fixed during the PR.

On #22, a fresh run dropped two planted issues that an earlier run had
caught:

- The grey-text contrast item vanished. axe marked it `incomplete`, which
  sends it to the agent, and the agent left it out.
- The agent skipped the placeholder-only input and didn't rewrite axe's
  wording in plain language.

On #21, the report also claimed a contrast item was "fixed" after the agent
confirmed it under a new ID.

## Inputs

- `scripts/a11y/` as merged in #19.
- The planted issues on #22 (`src/site/stories/A11yDemo.stories.tsx`).

## API

### Agent output (`agent.json`)

A new required map, `incomplete`, gives a verdict for every `incomplete`
axe item on a changed story or page, keyed by the item's `key`:

```ts
incomplete: Record<
  string,
  {
    verdict: 'confirm' | 'dismiss';
    reason: string; // one line
    summary?: string; // plain-language rewrite, for confirm
    fixHint?: string;
    wcag?: string[];
  }
>;
```

- **confirm:** the item stays under 🔵 with **its axe key and ID**. The
  agent's summary and fix hint are used.
- **dismiss:** the item moves to a collapsed "Dismissed by the agent"
  list, with its ID and the agent's reason. It doesn't count as open or
  fixed.
- **No verdict:** the item stays under 🔵 with axe's wording, as it does
  today.

`notes` (plain-language summary and fix hint) is now expected for **every**
axe violation on a changed story or page.

### Fix log

- The hidden state in the comment adds
  `fixed: { [key]: { id, summary, sha } }`.
- `open` becomes `{ [key]: summary }`, so a fixed item keeps its summary.
  The array form of `open` written by #19 still parses.
- A key that was open last run and isn't now, and wasn't dismissed, goes
  into `fixed` with the current head commit.
- Base findings this PR fixes (`status: 'fixed'`) go into the log too.
- A logged key that shows up again leaves the log and is open again, with
  the same ID.

### Report

- New collapsed section after the 🔵 section:

  ```md
  <details><summary>🟢 Fixed in this PR (2)</summary>

  - ~~A11Y-1~~ Icon-only button has no name · fixed in `9f8e7d6`
  - ~~A11Y-2~~ Focusable button inside aria-hidden · fixed in `9f8e7d6`

  </details>
  ```

- New collapsed section, "Dismissed by the agent (n)", with
  `- A11Y-7 summary · reason`.
- The "A11Y-1 is fixed since the last run." line is removed. The log
  replaces it.
- Collapsed sections, in order: 🟢 Fixed in this PR, Dismissed by the agent,
  Already on main, Not checked automatically.

### Agent prompt

For every changed story or page, the agent goes through a checklist and
covers each item: images · links · buttons and clickable elements · form
fields (including placeholder-only labels) · headings · contrast. It gives a
verdict for every `incomplete` item and a `notes` entry for every axe
violation.

## Files touched

- `tasks/a11y-agent-fix-log.md`
- `scripts/a11y/types.ts`, `findings.ts`, `render.ts`, `agent-prompt.md`
- `scripts/a11y/fixtures.ts`, `report.test.ts`, `__golden__/*.md`
- `AGENTS.md`, only if the report description there changes

## Acceptance criteria

- [ ] A confirmed `incomplete` item keeps its axe ID and uses the agent's
      wording.
- [ ] A dismissed item is listed under "Dismissed by the agent" with its
      reason, and is neither open nor fixed.
- [ ] An `incomplete` item with no verdict still shows under 🔵.
- [ ] Fixed items go into the 🟢 log with ID, summary, and commit, and stay
      there on later runs.
- [ ] An item that comes back leaves the log and is open again with the same
      ID.
- [ ] State written by #19 (with `open` as an array) still parses.
- [ ] The golden fixtures show the fix log and a dismissed item. Unit tests
      cover all of the above.
- [ ] `npm run lint`, `npm run typecheck`, and `npm run test:unit` pass.
- [ ] After merge, a fresh run on #22 reports all 8 planted issues, and axe
      findings use plain-language summaries.

## Out of scope

- `.github/workflows/`, labels, and the handoff.
- New scanners or checks (PR 2: behavior checks).
- Acting on `fix: auto`.
