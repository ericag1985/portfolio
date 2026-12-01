# Group the projects under a Work demos section

## Goal

The site's main navigation shows the projects as **Work demos**. The
section holds two demos side by side, Component lab and Accessibility
checker, so the checker isn't hidden under the lab. The checker links to two
open example PRs, one with planted issues and one that passes.

## Inputs

- `src/site/` (types, data, Sidebar, Sections, Portfolio)
- Example PRs: #32 (planted issues) and #33 (passes), both kept open on
  purpose.

## API

Nav: `About · Experience · Work demos · LinkedIn · GitHub`

```
## Work demos                       (#work-demos)
   ### Component lab                (#component-lab, so old links still work)
       intro + the lab cards (now h4)
   ### Accessibility checker        (#a11y-checker)
       short description
       - Example: PR with planted issues   (#32)
       - Example: PR that passes           (#33)
```

- `SectionId` replaces `component-lab` with `work-demos`.
- `ComponentLab` becomes `WorkDemos`, which renders both demos.
- The checker text and links live in `src/site/data/content.ts`. The links
  use the existing `ExternalLink`.

## Files touched

- `tasks/work-demos.md`
- `src/site/types.ts`, `src/site/data/content.ts`
- `src/site/components/Sidebar.tsx`, `Sections.tsx`, `Portfolio.tsx`
- `src/site/styles.css`, only if the new subsection needs spacing
- `src/site/App.test.tsx`, `src/site/stories/Portfolio.stories.tsx`

## Acceptance criteria

- [ ] The nav shows "Work demos" in place of "Component lab", and highlights
      it while the section is in view.
- [ ] The headings go h2 Work demos → h3 per demo → h4 lab cards, with no
      skipped levels.
- [ ] `#component-lab` still lands on the lab.
- [ ] Both PR links open in a new tab and say so (via `ExternalLink`).
- [ ] `npm run format`, `npm run lint`, `npm run typecheck`,
      `npm run test:unit`, and `npm run test:storybook` pass.
- [ ] This PR's own A11y report is all clear.

## Out of scope

- New components or a visual redesign.
- Changes to the demo PRs.
