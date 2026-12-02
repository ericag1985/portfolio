# Update the accessibility checker's example links

## Goal

The accessibility checker's two example links on the site point at the
current example pull requests.

## Inputs

- `src/site/data/content.ts` (`a11yCheckerExamples`)
- `src/site/App.test.tsx` (the example-links test)

## Files touched

- `tasks/a11y-example-links.md`
- `src/site/data/content.ts`
- `src/site/App.test.tsx`

## Acceptance criteria

- [ ] Both example links in `content.ts` use the new URLs.
- [ ] The App test expects the new URLs, and nothing under `src/` still
      uses the old ones.
- [ ] `npm run format`, `npm run lint`, `npm run typecheck`, and
      `npm run test:unit` pass.
- [ ] The A11y report on this PR is clean.

## Out of scope

- The example pull requests themselves.
- The card text.

## Decisions

- Erica: asked for this PR. Its title, description, spec, and commits name
  no other PR, so they add nothing to the examples' timelines.
