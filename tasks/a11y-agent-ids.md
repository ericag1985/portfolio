# Keep agent finding IDs stable across runs

## Goal

The same issue keeps the same ID from run to run, and the 🟢 fix log lists
only what was really fixed. On #26, after a fix round that changed
A11Y-2, A11Y-3, and A11Y-7:

- A11Y-5 (placeholder-only input) and A11Y-8 ("here" link) were logged as
  fixed and came back as A11Y-9 and A11Y-10. Nothing about them had
  changed. The agent had named the same problems differently, and agent
  findings were identified by that name.
- A11Y-3 (contrast), which the agent had confirmed and Claude then fixed,
  showed under "Dismissed by the agent" instead of 🟢 Fixed.

## Inputs

- `scripts/a11y/` as of #25.
- The report on #26 at `584a8c7`.

## API

### Agent finding identity

- An agent finding's key is its source, story or page, and element
  (`selector`). The agent's `rule` name is no longer part of it. Without a
  selector, the rule is used.
- If two agent findings in one run land on the same element, the later
  one's key also includes its rule, so they stay separate.
- **Migration:** when the previous state's `lastAgent` has findings stored
  under the old key (which included the rule), their IDs and open state
  move to the new key. #26 keeps A11Y-9 and A11Y-10 instead of
  renumbering them again.

### The agent reuses what it found before

`agent-prompt.md`: read the hidden `a11y-ids` state in
`a11y-report/previous.md`. For a problem in `lastAgent.findings` that's
still there, copy its `where.name` and `selector` exactly.

### Confirmed, then dismissed, means fixed

An `incomplete` item that the previous run's agent **confirmed** and this
run's agent **dismisses** goes into the 🟢 fix log, not under "Dismissed by
the agent". Items dismissed the first time they're seen stay under
"Dismissed".

## Files touched

- `tasks/a11y-agent-ids.md`
- `scripts/a11y/findings.ts`, `render.ts`, `agent-prompt.md` (a new step:
  reuse last run's `where.name` and `selector`)
- `scripts/a11y/report.test.ts`, `fixtures.ts`, `__golden__/*.md` if they
  change

## Acceptance criteria

- [ ] An agent finding with the same story and element but a different
      rule name keeps its ID and isn't logged as fixed.
- [ ] Two agent findings on one element in one run get different keys.
- [ ] Old-key state from `lastAgent` migrates to the new keys.
- [ ] Confirmed then dismissed goes in the 🟢 log. Dismissed the first time
      stays under "Dismissed".
- [ ] `npm run lint`, `npm run typecheck`, and `npm run test:unit` pass.
- [ ] On #26's next run, A11Y-9 and A11Y-10 keep their IDs, and A11Y-3 is in
      🟢 Fixed.

## Out of scope

- The workflow file.
- Cleaning up the bad A11Y-5 and A11Y-8 entries that the earlier run
  already wrote to #26's fix log. They predate this fix.

Built in #28 at Erica's request, alongside the hand-off change. After merge,
the next run on #26 checks the last criterion.
