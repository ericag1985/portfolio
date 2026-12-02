import type { DemoLink, LabCard } from '../types';

export const siteName = 'Erica Gugliemella';
export const siteRole = 'Senior UX Engineer, design systems and accessibility';

export const iaapName =
  'International Association of Accessibility Professionals (IAAP)';
export const iaapUrl = 'https://www.accessibilityassociation.org/';

export const aboutText = `I'm a front end engineer in Durham, NC who builds design systems and accessible components. For 14 years I've worked mainly in React and TypeScript, and for 8 of those I've focused on the shared UI and UX other teams build on. I'm a certified accessibility professional from the ${iaapName}, and I care most about making inclusive products the default.`;

export const photoAlt =
  'Erica Gugliemella and her husband smiling in front of Spaceship Earth at Epcot at night';

export const linkedinUrl = 'https://www.linkedin.com/in/egugliemella';

/** Links to this site's repo, not the profile, so visitors land on the code. */
export const githubUrl = 'https://github.com/ericag1985/portfolio';

export const labCards: LabCard[] = [
  {
    title: 'Tokens',
    description:
      'Color, space, and type tokens that drive both themes. Colors is the main entry.',
    path: '?path=/story/foundations-colors--default',
    more: [
      {
        label: 'Spacing tokens',
        path: '?path=/story/foundations-spacing--default',
      },
      {
        label: 'Typography tokens',
        path: '?path=/story/foundations-typography--default',
      },
    ],
  },
  {
    title: 'Icon',
    description: 'An allowlisted Lucide icon that follows the text color.',
    path: '?path=/docs/component-lab-icon--docs',
  },
  {
    title: 'Tooltip',
    description:
      'Supplementary text for a trigger, shown on hover and focus and dismissible with Escape.',
    path: '?path=/docs/component-lab-tooltip--docs',
  },
  {
    title: 'Button',
    description:
      'A native button with four variants, three sizes, and an icon-only mode.',
    path: '?path=/docs/component-lab-button--docs',
  },
];

export const a11yCheckerText =
  'A CI step that scans every pull request that changes UI with axe and an AI review agent. It posts one report comment with WCAG links, fixes issues on request by ID, and only hands a pull request to review once everything is green. Both example pull requests stay open on purpose.';

/** Example PRs for the accessibility checker, kept open as live demos. */
export const a11yCheckerExamples: DemoLink[] = [
  {
    title: 'Pull request with planted issues',
    description:
      'Eight planted problems: what blocks, what should be fixed, and what needs a human look, plus a fix round and the fix log.',
    href: 'https://github.com/ericag1985/portfolio/pull/45',
  },
  {
    title: 'Pull request that passes',
    description:
      'The same content done right, and the all-clear report it gets.',
    href: 'https://github.com/ericag1985/portfolio/pull/46',
  },
];

export const storybookUrl = `${import.meta.env.BASE_URL}storybook/`;
export const resumeUrl = `${import.meta.env.BASE_URL}resume.pdf`;
