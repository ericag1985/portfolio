# Agent notes

When creating or changing a component-lab component or its stories, follow
`.cursor/skills/component-authoring/SKILL.md`.

Stateful behavior lives in a `useComponent.ts` hook next to the component.

Use JSDoc for anything non-obvious (why, constraints, accessibility behavior); don't comment the obvious.

## Workflow

Claude plans > Claude codes > Grok reviews > Claude fixes > Grok stamps >
Erica merges, or Grok does once she says yes.

Roles:

- **Erica** decides what gets built, approves every spec, settles every
  **Erica decides** item, and merges anything that isn't low-risk (see
  Merge). Nothing merges without her explicit yes, which she gives Grok in
  her chat with it.
- **Claude** (Claude Code, in a session with Erica or run by
  `.github/workflows/claude.yml` when a comment mentions `@claude`) writes
  specs, builds from them, fixes from review fix lists, and pushes to the
  PR's branch. It doesn't review, stamp, or merge.
- **Grok** (Grok Bot) reviews PRs and stamps them. It merges a low-risk PR
  only after Erica says yes in her chat with it. It never writes specs,
  writes or edits code, runs builds, or pushes anything.

All state lives in GitHub (specs, PRs, comments, labels). Don't rely on chat
history, except Erica's merge yes, which she gives Grok in chat. Each piece
of work is one draft PR, and every handoff is a comment or a label on it:

| Label           | Meaning                                  |
| --------------- | ---------------------------------------- |
| `needs-review`  | Claude is done with a round; Grok's turn |
| `needs-erica`   | Waiting on an **Erica decides** item     |
| `grok-approved` | Stamped (see Stamp)                      |

### Plan

1. Claude drafts the spec in a session with Erica. Nothing goes to GitHub
   until Erica approves it.
2. Claude creates `feat/<name>` from `main`, commits the approved spec as
   `tasks/<name>.md` (the first commit), pushes the branch, and opens a draft
   PR titled with the spec's goal.
3. Claude builds right away in the same session (see Build). To build later
   on the runner instead, anyone can comment
   `@claude build this PR from its spec`.

A spec has these sections: Goal, Inputs, API (if any), Files touched,
Acceptance criteria (checkboxes), and Out of scope. If the spec has to change
mid-build, Claude edits `tasks/<name>.md` on the same branch and says why in
the PR description. Scope changes need Erica's OK.

### Build

1. Claude builds on the PR's branch. It reads `AGENTS.md`, the spec, the
   files it names, and the component-authoring skill, not the rest of the
   repo.
2. Before pushing, Claude runs the checks listed in the spec's Acceptance
   criteria and fixes what fails.
3. Claude ends every build or fix round the same way, even when something
   is unfinished:
   - Update the PR description: tick each criterion that's met, and add a
     Verification section listing the checks run and their results.
   - List anything not done, with the reason, under "Not done" in the
     description. That's for Grok and Erica to decide, not a reason to stop.
   - Mark the PR ready for review (`gh pr ready`) and add `needs-review`
     (`gh pr edit --add-label needs-review`).

   CI then runs on the push, and Grok won't stamp until it's green.

Claude can't attach screenshots from the runner, so specs shouldn't require
them. Erica checks visuals in Storybook herself.

### Review

1. Grok picks up PRs labeled `needs-review` and removes the label. Its
   routine wakes on PR opened, pushed, or commented, not on label added, so
   after adding `needs-review`, a push or a comment is what triggers the
   review. It reads the diff, the spec, and the CI result, not the whole
   repo.
2. Grok posts one batched review per round: inline comments, plus a summary
   that tags each item **Fix before merge**, **Erica decides**, or **Nit**.
3. If anything is **Erica decides**, Grok adds `needs-erica` and waits for her
   answer in the PR.
4. Grok posts the fix list as a single PR comment that starts with `@claude`
   and has checkbox criteria. Review fixes never get a `tasks/` file.
5. Claude pushes the fixes to the same branch, ticks the fix list, and ends
   the round as in Build step 3. Grok re-reviews only the new commits.

Stop after three review rounds and hand it to Erica. A fourth round usually
means the spec is wrong.

### Stamp

Grok stamps a PR when every **Fix before merge** item is ticked, every
**Erica decides** item is settled, and CI is green. A stamp is the
`grok-approved` label plus a short comment: what was checked, and whether the
PR is low-risk. Any new push removes the stamp, and Grok re-checks the new
commits before stamping again.

### Merge

Squash merge, then delete the branch.

- **Grok may merge** a stamped PR only when it is low-risk (it changes only
  docs, tests, stories, or `tasks/`, and touches no component code, tokens,
  CI, or dependencies) **and** Erica has said an explicit yes to merging it
  in her chat with Grok. Without that yes, Grok leaves it for her.
- **Erica merges** everything else, after the stamp.
- When in doubt, it's Erica's.

### Rules for everyone

- Stay inside the spec's Files touched and Out of scope. Raise anything else
  in the PR description instead of widening the change.
- If a spec conflicts with the component-authoring skill, the skill wins. Say
  so in the PR.
- Always pull before pushing to a shared branch.
