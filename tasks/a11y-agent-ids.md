# Keep agent finding IDs stable across runs

## Goal

The same issue keeps the same ID from run to run, and the 🟢 fix log lists
only what was really fixed.

Two problems showed up after a fix round on a demo PR:

- **Renamed problems looked fixed.** The agent can describe the same
  problem with a different rule name on each run. Agent findings were
  identified by that name, so an unchanged issue was logged as fixed and
  then reported again under a new ID.
- **Fixed items looked dismissed.** When an item the agent had confirmed
  was fixed, axe could still mark it "incomplete". The agent then
  dismissed it, and it showed under "Dismissed by the agent" instead of
  🟢 Fixed.

## Inputs

- `scripts/a11y/` as of the agent-reliability change.

## API

### Agent finding identity

- An agent finding's key is its source, story or page, and element
  (`selector`). The agent's `rule` name is no longer part of it. Without a
  selector, the rule is used.
- If two agent findings in one run land on the same element, the later
  one's key also includes its rule, so they stay separate.
- **Migration:** when the previous state's `lastAgent` has findings stored
  under the old key (which included the rule), their IDs and open state
  move to the new key, so the switch doesn't renumber them.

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
- [ ] After merge, on a fresh demo PR with a fix round, unchanged agent
      findings keep their IDs, and a fixed confirmed item shows in 🟢
      Fixed.

## Out of scope

- The workflow file.
- Correcting fix-log entries that earlier runs already wrote.
