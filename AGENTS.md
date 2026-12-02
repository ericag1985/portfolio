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

| Label              | Meaning                                  |
| ------------------ | ---------------------------------------- |
| `ready-when-green` | Claude is done; waiting for green checks |
| `needs-review`     | Claude is done with a round; Grok's turn |
| `needs-erica`      | Waiting on an **Erica decides** item     |
| `grok-approved`    | Stamped (see Stamp)                      |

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
2. Before pushing, Claude runs `npm run format`, `npm run lint`, and the
   checks listed in the spec's Acceptance criteria, and fixes what fails.
3. Claude ends every build or fix round the same way, even when something
   is unfinished:
   - Update the PR description: tick each criterion that's met, and add a
     Verification section listing the checks run and their results.
   - List anything not done, with the reason, under "Not done" in the
     description. That's for Grok and Erica to decide, not a reason to stop.
   - Add `ready-when-green` (`gh pr edit --add-label ready-when-green`).
     Claude never marks a PR ready itself and never adds `needs-review`.

   CI then runs on the push. When every check on the PR's head commit has
   passed (on a UI PR, that includes a clean A11y report),
   `ready-when-green.yml` marks the PR ready, removes `ready-when-green`, adds
   `needs-review`, and pings Grok. If anything fails, the PR stays as it is
   until the next round. It checks when CI or A11y finishes and when the
   label is added, so it doesn't matter whether the checks or the label come
   last. If GitHub drops or delays that event, a sweep every 15 minutes
   hands off any open PR with the label whose checks have all passed. After a
   runner Claude round, `claude.yml` waits for the checks itself (up to 25
   minutes), so the hand-off doesn't depend on a `workflow_run` arriving after
   the runner's push.

   A person who marks a PR ready by hand gets the same hand-off: on a UI PR
   from the A11y workflow's `Hand off` job (below), and on any other PR from
   `ready-when-green.yml` once every check has passed.

Claude can't attach screenshots from the runner, so specs shouldn't require
them. Erica checks visuals in Storybook herself.

### Accessibility report

On UI PRs, the A11y workflow (`.github/workflows/a11y.yml`) runs axe and
`jsx-a11y`, then a review agent, then posts one report comment. Later pushes
edit that comment. Each finding has an ID like `A11Y-3` that stays the same
across runs.

- **New serious or critical findings block.** The workflow adds
  `a11y-blocked`, the check fails, and the PR doesn't go to Grok. Agent
  findings never block, with one exception: a contrast failure the agent
  confirms keeps axe's impact, because contrast is measured.
- **Once the report is clean** (and the PR isn't a draft), the workflow
  removes `a11y-blocked`, adds `needs-review`, and pings Grok. If the report
  came back clean while the PR was still a draft, `needs-review` is added
  when the PR is marked ready: by `ready-when-green.yml` after Claude's
  rounds, and by the A11y workflow's `Hand off` job when a person marks it
  ready. Marking a PR ready doesn't rescan
  it. All of the workflow's label changes happen in `Hand off`, which runs
  after the report. `needs-review` never goes on a UI PR before a clean report. Grok
  reads the report as part of its review and doesn't re-flag what it already
  says.
- **If the agent didn't run on a commit,** the report keeps its earlier
  findings open, unchanged, and says so. Nothing is marked fixed until the
  agent runs again.

To fix findings, anyone with write access comments with the IDs, one line
per ID when giving text:

```
@claude fix:
A11Y-1 label: "Close menu"
A11Y-4 alt: "Erica speaking at a design systems meetup"
```

When Claude gets a fix request:

- Read the report comment (`gh pr view --comments`) and fix only the IDs
  named.
- Use the commenter's text exactly. If it breaks a rule, say so in the
  reply, and still use it.
- Make one commit for the request, and reply once with one line per ID.
- End the round like any other, with `ready-when-green`. The PR is marked
  ready only once the report is all clear and every other check has passed.
  Until then it stays as it is, draft or not.

### Review

1. Grok picks up PRs labeled `needs-review` and removes the label. Its
   routine is pinged whenever `needs-review` is added, from either path: on
   the runner, `ready-when-green.yml` and the A11y workflow ping it themselves, and
   anywhere else (such as a local session) `review-ping.yml` pings it on the
   label. It also wakes on PR opened, pushed, or commented. It reads the
   diff, the spec, and the CI result, not the whole repo.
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
