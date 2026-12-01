import { axeKey } from './findings.ts';
import type {
  AgentOutput,
  Impact,
  RawFinding,
  ScanResult,
  Theme,
  Where,
} from './types.ts';

/** Sample scans for tests. The content is made up. */

function raw(
  rule: string,
  where: Where,
  theme: Theme,
  impact: Impact,
  tags: string[],
  help: string,
  selectors: string[],
): RawFinding {
  return {
    key: axeKey(rule, where, 'violation'),
    source: 'axe',
    result: 'violation',
    rule,
    ruleUrl: `https://dequeuniversity.com/rules/axe/4.14/${rule}`,
    help,
    tags,
    impact,
    where,
    theme,
    selectors,
  };
}

/** An axe "incomplete" result: axe couldn't decide, so a human or the agent must. */
function maybe(
  rule: string,
  where: Where,
  help: string,
  tags: string[],
  selector: string,
): RawFinding {
  return {
    key: axeKey(rule, where, 'incomplete'),
    source: 'axe',
    result: 'incomplete',
    rule,
    ruleUrl: `https://dequeuniversity.com/rules/axe/4.14/${rule}`,
    help,
    tags,
    impact: 'serious',
    where,
    theme: 'light',
    selectors: [selector],
  };
}

export const contrastHelp =
  'Elements must meet minimum color contrast ratio thresholds';
const contrastTags = ['cat.color', 'wcag2aa', 'wcag143'];

/** The agent confirms this one. */
export const confirmMaybe = maybe(
  'link-in-text-block',
  { kind: 'story', name: 'Card / Hover' },
  'Links must be distinguishable without relying on color',
  ['cat.color', 'wcag2a', 'wcag141'],
  '.ds-card__note a',
);

/** A contrast item the agent confirms in its own test: it should block. */
export const contrastMaybe = maybe(
  'color-contrast',
  { kind: 'story', name: 'Notice / Muted' },
  contrastHelp,
  contrastTags,
  '.notice__meta',
);
/** The agent dismisses this one. */
export const dismissMaybe = maybe(
  'color-contrast',
  { kind: 'story', name: 'Hero / Default' },
  contrastHelp,
  contrastTags,
  '.hero__title',
);
/** The agent gives no verdict on this one. */
export const openMaybe = maybe(
  'color-contrast',
  { kind: 'story', name: 'Badge / Default' },
  contrastHelp,
  contrastTags,
  '.ds-badge',
);

const maybes = [confirmMaybe, dismissMaybe, openMaybe];

const button: Where = { kind: 'story', name: 'Button / IconOnly' };
const card: Where = { kind: 'story', name: 'Card / Muted' };
const page: Where = { kind: 'page', name: 'Portfolio' };
const sidebar: Where = { kind: 'story', name: 'Sidebar / Default' };

const buttonName = (theme: Theme) =>
  raw(
    'button-name',
    button,
    theme,
    'critical',
    ['cat.name-role-value', 'wcag2a', 'wcag412'],
    'Buttons must have discernible text',
    ['button.ds-btn--icon'],
  );

const contrast = raw(
  'color-contrast',
  card,
  'dark',
  'serious',
  ['cat.color', 'wcag2aa', 'wcag143'],
  'Elements must meet minimum color contrast ratio thresholds',
  ['.ds-card__meta'],
);

const landmark = raw(
  'landmark-unique',
  page,
  'light',
  'moderate',
  ['cat.semantics', 'best-practice'],
  'Landmarks should have a unique role or role/label/title combination',
  ['nav'],
);

const headingOrder = (theme: Theme) =>
  raw(
    'heading-order',
    sidebar,
    theme,
    'moderate',
    ['cat.semantics', 'best-practice'],
    'Heading levels should only increase by one',
    ['h4'],
  );

const meta = (sha: string): ScanResult['meta'] => ({
  sha,
  runUrl: 'https://github.com/example/repo/actions/runs/1',
  stories: 14,
  pages: 3,
  themes: ['light', 'dark'],
});

export const baseScan: ScanResult = {
  meta: meta('0000000aaaa'),
  targets: [],
  findings: [headingOrder('light'), headingOrder('dark')],
};

/** A PR that adds two blockers and one moderate issue. */
export const blockedScan: ScanResult = {
  meta: meta('a1b2c3d4e5f'),
  targets: [],
  findings: [
    buttonName('light'),
    buttonName('dark'),
    contrast,
    landmark,
    headingOrder('light'),
    headingOrder('dark'),
    ...maybes,
  ],
};

/** The same PR after both blockers are fixed. */
export const fixedScan: ScanResult = {
  meta: meta('e4f5a6b7c8d'),
  targets: [],
  findings: [landmark, headingOrder('light'), headingOrder('dark'), ...maybes],
};

export const agentOutput: AgentOutput = {
  findings: [
    {
      rule: 'alt-meaningful',
      where: page,
      selector: 'img.hero',
      summary: 'Alt text "image" doesn\'t describe the photo',
      fixHint: 'Describe what the photo shows, e.g. who and where.',
      wcag: ['1.1.1'],
      fix: 'needs-input',
    },
  ],
  incomplete: {
    [confirmMaybe.key]: {
      verdict: 'confirm',
      reason: 'The link is the same color as the text, with no underline.',
      summary: 'Card note link only differs from text by color',
      fixHint: 'Underline the link.',
    },
    [dismissMaybe.key]: {
      verdict: 'dismiss',
      reason:
        'Text sits on a solid dark band, about 12:1; axe saw the image behind it.',
    },
  },
  notes: {
    [buttonName('light').key]: {
      summary: 'Icon-only button has no name',
      fixHint: 'Screen readers say only "button". Add an `aria-label`.',
    },
  },
};
