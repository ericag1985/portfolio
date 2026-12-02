# Accessibility report on every UI PR

## Goal

Every PR that changes UI gets one accessibility report comment. The comment
is posted only after the review agent finishes and is edited in place on
later pushes. Each finding has an ID, so anyone with write access can ask for
a fix with `@claude fix A11Y-n`. The PR doesn't go to Grok for review until it
has no new blocking issues.

Use one tool per job, with no overlapping scanners:

| Job                                        | Tool                            |
| ------------------------------------------ | ------------------------------- |
| Bad JSX in source                          | `eslint-plugin-jsx-a11y` strict |
| Rule checks (names, roles, ARIA, contrast) | axe-core via Playwright         |
| Judgment (alt text, heading sense)         | Claude agent                    |

Keyboard and behavior checks are PR 2, and agent keyboard exploring is PR 3.
Both are out of scope here.

## Inputs

- The built site (`dist/`) and the built Storybook (`dist/storybook`),
  from the existing `npm run build` and `npm run build-storybook`.
- Storybook's `dist/storybook/index.json`, which lists the stories to scan.
  Stories that set `parameters.a11y.test: 'off'` (sticker sheets and
  foundations, per the component-authoring skill) are skipped, as they are in
  Storybook's own axe test. The report header says how many were skipped.
- The PR's base branch, built and scanned the same way, so findings can be
  marked new or existing.
- The previous report comment, if there is one. A hidden JSON block in it
  carries the ID map (see API).

## API

### Running it

- `npm run a11y:scan` runs axe against everything and writes
  `a11y-report/head.json` (raw per-theme results plus the target list).
  `--artifacts <dir>` also saves an accessibility-tree snapshot and a
  screenshot of every target for the agent. `A11Y_CHROMIUM_PATH` points it
  at a different Chromium when the installed one doesn't match Playwright.
- `npm run a11y:render` builds the report from `head.json` and any of
  `base.json`, `lint.json`, `agent.json`, and `previous.md` that exist. It
  writes `results.json`, `comment.md`, and `summary.json`
  (`{ "blocking": n }`).

Both run locally with no GitHub access.

### `results.json` finding shape

```ts
type Finding = {
  id: string; // "A11Y-3", stable across runs (see IDs)
  key: string; // see IDs
  source: 'axe' | 'lint' | 'agent';
  rule: string; // e.g. "button-name"; agent findings use a short slug
  ruleUrl?: string; // axe or jsx-a11y rule docs
  wcag: { sc: string; name: string; level: 'A' | 'AA' | 'AAA'; url: string }[]; // empty = best practice
  impact: 'critical' | 'serious' | 'moderate' | 'minor' | 'review';
  where: { kind: 'story' | 'page' | 'file'; name: string };
  themes: ('light' | 'dark')[];
  selector?: string; // first failing element; for lint, the line
  more: number; // how many more elements fail the same rule in the same place
  summary: string; // one line, plain language
  fixHint?: string; // one line
  status: 'new' | 'existing' | 'fixed';
  fix: 'auto' | 'needs-input' | 'judgment'; // recorded only; nothing acts on it yet
};
```

`fix` defaults by rule and the agent can override it. axe `incomplete`
results go to the agent to confirm or drop. Without an agent, they're
shown under "Needs a human look".

### IDs

- A finding's `key` is a hash of source, rule, and story, page, or file. It
  leaves out the theme, so the same issue in light and dark is one finding
  with both themes listed. For tool findings it also leaves out the
  selector, so one rule failing on several elements in one place is one
  finding with a `more` count.
- The comment ends with
  `<!-- a11y-ids {"next":6,"ids":{"<key>":"A11Y-1",...},"open":[...]} -->`.
  Keys already in `ids` keep their ID, and new keys get `next`. `open`
  lists the keys that were open last run, so the next run can say what got
  fixed.

### WCAG links

Each finding links to its success criterion's W3C Understanding page
(`https://www.w3.org/WAI/WCAG22/Understanding/<slug>.html`) and shows its
number, name, and level. axe rules that only carry the `best-practice` tag
show "Best practice, no WCAG criterion" instead.

## Comment format

The renderer must produce this structure. The sample below is the golden
fixture for the renderer test (content is made up).

```md
<!-- a11y-report -->

### ❌ Accessibility: 2 new issues block merge

Commit `a1b2c3d` · 14 stories × light/dark · 3 site pages · [full run](…)

|                    | New in this PR | Already on main |
| ------------------ | -------------- | --------------- |
| Blocks merge       | **2**          | 0               |
| Should fix         | 1              | 3               |
| Needs a human look | 2              | –               |

#### Fix before merge

**A11Y-1** Icon-only button has no name · critical
`Button / IconOnly` · light + dark · `button.ds-btn--icon`
Screen readers say only "button". Add an `aria-label`.
[WCAG 4.1.2 Name, Role, Value (A)](…) · [axe: button-name](…)

**A11Y-2** Text contrast 3.1:1, needs 4.5:1 · serious
…

#### Should fix

**A11Y-3** Landmark has no label · moderate
`About` page · `nav`
Best practice, no WCAG criterion · [axe: landmark-unique](…)

#### Needs a human look

**A11Y-4** Alt text "image" doesn't describe the photo
`About` page · agent
[WCAG 1.1.1 Non-text Content (A)](…)

<details><summary>Already on main (3)</summary>

- A11Y-6 Link text "here" · `Footer` · [2.4.4](…)
  </details>

<details><summary>Not checked automatically</summary>

- Real VoiceOver / NVDA pass
- Plain-language and reading level
  </details>

Fix with `@claude fix A11Y-1 A11Y-2`, or fix by hand and push. This comment updates.

<!-- a11y-ids {…} -->
```

When nothing blocks, the heading is `### ✅ Accessibility: no new issues`,
or `### ✅ Accessibility: nothing blocks merge` when there are new
non-blocking findings (which are then listed as above).
Findings fixed since the last run are listed in one line ("A11Y-1 and A11Y-2
are fixed since the last run."), and the "Already on main" and
"Not checked automatically" sections stay collapsed.

Rules:

- The verdict is the first line.
- Blocking = `status: new` and impact `critical` or `serious`, from axe or
  lint. Agent findings never block.
- Agent findings appear only under "Needs a human look".
- Empty sections are left out.

## Pipeline (`.github/workflows/a11y.yml`)

1. Triggers on `pull_request` (opened, synchronize, reopened,
   ready_for_review) with `paths: ['src/**', '.storybook/**']`.
2. Builds the site and Storybook for the PR and for the base branch. The
   base scan is cached by base SHA and scanner hash (`a11y-base.yml` saves
   one for every push to main), so the base is only built and scanned on a
   miss. See `tasks/faster-checks.md`.
3. Runs `a11y:scan` on both, then marks each finding `new`, `existing`, or
   `fixed`.
4. Runs the Claude agent (`anthropics/claude-code-action`, prompt mode),
   which gets:
   - axe results, including `incomplete` (needs review) items
   - the accessibility tree and a screenshot of each changed story or page
   - the PR diff

   The agent writes `agent.json` with its judgment findings and a `fix`
   value for every finding. It does not edit code or post comments.

5. `a11y:render` builds the comment. A script then creates the comment (found
   by its `<!-- a11y-report -->` marker) or edits the existing one. Nothing
   is posted before this step, and the report also goes to the job summary.
6. Handoff:
   - If there are new blockers, the job adds `a11y-blocked`, removes
     `needs-review`, and fails the check.
   - If it's clean, the job removes `a11y-blocked`. If the PR isn't a draft,
     it also adds `needs-review` and
     pings the review webhook (the same `ALICE_REVIEW_WEBHOOK_*` secrets
     `claude.yml` uses).
7. Fork PRs: secrets aren't available, so the agent step and the comment are
   skipped. Only the axe report goes to the job summary.

## Files touched

- `tasks/a11y-report.md`
- `.github/workflows/a11y.yml` (new)
- `.github/workflows/claude.yml`: the appended system prompt says to skip
  `needs-review` on UI PRs
- `scripts/a11y/` (new): scan, diff, render, post, and the agent prompt
- `scripts/a11y/*.test.ts`, with the golden comment fixture
- `vitest.config.ts`: include `scripts/**/*.test.ts` in the unit project
- `eslint.config.ts`: `jsx-a11y` `recommended` → `strict`
- `package.json`: `a11y:scan` and `a11y:render` scripts
- `AGENTS.md`: the UI-PR handoff and how to handle `@claude fix A11Y-n`
- Source files, only to fix new `jsx-a11y` strict errors
- The `a11y-blocked` label (created with `gh api`)

## Acceptance criteria

- [ ] `npm run a11y:scan` scans every story in `index.json` in light and
      dark, plus every site page, and writes `results.json` in the shape
      above.
- [ ] Findings found in both themes merge into one finding with both
      themes listed.
- [ ] IDs stay the same across runs through the hidden ID map. New findings
      get the next number.
- [ ] Each finding carries a WCAG link, or the best-practice label.
- [ ] Each finding is marked `new`, `existing`, or `fixed` against the base
      branch.
- [ ] Each finding has a `fix` value. Nothing acts on it yet.
- [ ] The agent runs after the scan and only writes `agent.json`.
- [ ] One comment is posted only after the agent finishes, and later pushes
      edit it.
- [ ] The renderer test matches the golden fixture for both the blocked and
      the clean state.
- [ ] New blockers: `a11y-blocked` is added, `needs-review` is not, and the
      check fails.
- [ ] Clean: `a11y-blocked` is removed, `needs-review` is added, and the
      review webhook is pinged.
- [ ] The workflow doesn't run on PRs that change no UI, and Claude adds
      `needs-review` on those as before.
- [ ] Fork PRs get a job-summary-only report.
- [ ] `jsx-a11y` is on `strict` and lint passes.
- [ ] `AGENTS.md` describes the UI-PR handoff and the
      `@claude fix A11Y-n` / `@claude fix:` multi-line form, where the
      user's text is used as-is.

## Out of scope

- Keyboard, focus, reflow, zoom, text spacing, state, and forced-colors
  checks (PR 2).
- Agent keyboard exploring (PR 3).
- Acting on `fix: auto`, such as suggested changes or auto-commits (a
  future PR).
- Other scanners (IBM Equal Access, Alfa, Pa11y) and screen reader
  automation.
- The demo PR with planted issues (`demo/a11y-broken`). That branch targets
  this one and is never merged.

## Done

`npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run build`,
`npm run build-storybook`, `npm run a11y:scan`, `npm run a11y:render`.
