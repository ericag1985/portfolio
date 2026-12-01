import { createHash } from 'node:crypto';
import { relative } from 'node:path';

import { criteriaForLintRule, criteriaFromTags, criterion } from './wcag.ts';
import type {
  AgentOutput,
  Criterion,
  Finding,
  FixKind,
  FixLogEntry,
  IdState,
  Impact,
  LintFile,
  RawFinding,
  ScanResult,
  Theme,
  Where,
} from './types.ts';

/**
 * A finding's identity. Theme is left out on purpose so the same issue in
 * light and dark is one finding, and the selector is left out for tool
 * findings so one rule failing on several elements in one place is one
 * finding too.
 */
export function keyOf(parts: (string | undefined)[]): string {
  return createHash('sha1')
    .update(parts.map((part) => part ?? '').join('\u0000'))
    .digest('hex')
    .slice(0, 12);
}

export function axeKey(rule: string, where: Where, result: string): string {
  return keyOf(['axe', result, rule, where.kind, where.name]);
}

const impactRank: Record<Impact, number> = {
  critical: 4,
  serious: 3,
  moderate: 2,
  minor: 1,
};

/** Rules a fixer could change safely with no human input. */
const autoRules = new Set([
  'aria-allowed-attr',
  'aria-hidden-focus',
  'aria-prohibited-attr',
  'aria-roles',
  'aria-valid-attr',
  'aria-valid-attr-value',
  'html-has-lang',
  'meta-viewport',
  'presentation-role-conflict',
  'scrollable-region-focusable',
  'tabindex',
  'tabindex-no-positive',
]);

/** Rules whose fix is words someone has to supply: a name, a label, alt. */
const inputRules = new Set([
  'alt-text',
  'anchor-has-content',
  'area-alt',
  'aria-command-name',
  'aria-input-field-name',
  'aria-toggle-field-name',
  'button-name',
  'control-has-associated-label',
  'document-title',
  'empty-heading',
  'frame-title',
  'heading-has-content',
  'iframe-has-title',
  'image-alt',
  'input-button-name',
  'input-image-alt',
  'label',
  'label-has-associated-control',
  'landmark-unique',
  'link-name',
  'object-alt',
  'role-img-alt',
  'select-name',
  'svg-img-alt',
]);

export function defaultFix(rule: string): FixKind {
  if (autoRules.has(rule)) {
    return 'auto';
  }
  if (inputRules.has(rule)) {
    return 'needs-input';
  }
  return 'judgment';
}

export function isBlocking(finding: Finding): boolean {
  return (
    finding.status === 'new' &&
    finding.source !== 'agent' &&
    (finding.impact === 'critical' || finding.impact === 'serious')
  );
}

type Draft = Omit<Finding, 'id'>;

/** Folds per-theme axe results into one draft per key. */
function mergeAxe(raw: RawFinding[]): Draft[] {
  const byKey = new Map<
    string,
    {
      first: RawFinding;
      themes: Set<Theme>;
      selectors: Set<string>;
      impact: Impact;
    }
  >();
  for (const item of raw) {
    const entry = byKey.get(item.key);
    if (!entry) {
      byKey.set(item.key, {
        first: item,
        themes: new Set([item.theme]),
        selectors: new Set(item.selectors),
        impact: item.impact,
      });
      continue;
    }
    entry.themes.add(item.theme);
    item.selectors.forEach((selector) => entry.selectors.add(selector));
    if (impactRank[item.impact] > impactRank[entry.impact]) {
      entry.impact = item.impact;
    }
  }

  return [...byKey.values()].map(({ first, themes, selectors, impact }) => {
    const [selector, ...rest] = [...selectors];
    return {
      key: first.key,
      source: 'axe',
      rule: first.rule,
      ruleUrl: first.ruleUrl,
      wcag: criteriaFromTags(first.tags),
      impact: first.result === 'incomplete' ? 'review' : impact,
      where: first.where,
      themes: (['light', 'dark'] as const).filter((theme) => themes.has(theme)),
      selector,
      more: rest.length,
      summary: first.help,
      status: 'new',
      fix: defaultFix(first.rule),
    };
  });
}

function lintDrafts(files: LintFile[], cwd: string): Draft[] {
  const byKey = new Map<string, Draft>();
  for (const file of files) {
    const path = relative(cwd, file.filePath);
    for (const message of file.messages) {
      if (!message.ruleId?.startsWith('jsx-a11y/')) {
        continue;
      }
      const rule = message.ruleId.slice('jsx-a11y/'.length);
      const where: Where = { kind: 'file', name: path };
      const key = keyOf(['lint', rule, path]);
      const existing = byKey.get(key);
      if (existing) {
        existing.more += 1;
        continue;
      }
      byKey.set(key, {
        key,
        source: 'lint',
        rule,
        ruleUrl: `https://github.com/jsx-eslint/eslint-plugin-jsx-a11y/blob/main/docs/rules/${rule}.md`,
        wcag: criteriaForLintRule(rule),
        impact: message.severity === 2 ? 'serious' : 'moderate',
        where,
        themes: [],
        selector: `line ${message.line}`,
        more: 0,
        summary: message.message,
        status: 'new',
        fix: defaultFix(rule),
      });
    }
  }
  return [...byKey.values()];
}

type AgentFinding = NonNullable<AgentOutput['findings']>[number];

/**
 * An agent finding's identity is where it is (story or page, and element),
 * not the name the agent gives the problem: that name varies from run to
 * run, and a new name would read as one issue fixed and another found.
 */
export function agentKey(item: AgentFinding, rule?: string): string {
  return keyOf([
    'agent',
    item.where.kind,
    item.where.name,
    item.selector ?? item.rule,
    rule,
  ]);
}

/** The key before #26 showed rule names drifting; used to migrate state. */
function legacyAgentKey(item: AgentFinding): string {
  return keyOf([
    'agent',
    item.rule,
    item.where.kind,
    item.where.name,
    item.selector,
  ]);
}

function agentDrafts(agent: AgentOutput): Draft[] {
  const used = new Set<string>();
  return (agent.findings ?? []).map((item) => {
    let key = agentKey(item);
    // Two problems on one element in one run stay separate.
    if (used.has(key)) key = agentKey(item, item.rule);
    used.add(key);
    return {
      key,
      source: 'agent',
      rule: item.rule,
      wcag: (item.wcag ?? [])
        .map(criterion)
        .filter((value): value is Criterion => value !== null),
      impact: 'review',
      where: item.where,
      themes: [],
      selector: item.selector,
      more: 0,
      summary: item.summary,
      fixHint: item.fixHint,
      status: 'new',
      fix: item.fix ?? 'judgment',
    };
  });
}

const marker = /<!-- a11y-ids (\{.*?\}) -->/s;

/** Reads the ID state hidden at the end of the previous report comment. */
export function parseIdState(previous: string | undefined): IdState {
  const match = previous ? marker.exec(previous) : null;
  if (match) {
    try {
      const state = JSON.parse(match[1]) as Partial<
        Omit<IdState, 'open'> & { open: IdState['open'] | string[] }
      >;
      // #19 stored `open` as a list of keys, without summaries.
      const open = Array.isArray(state.open)
        ? Object.fromEntries(state.open.map((key) => [key, '']))
        : (state.open ?? {});
      return {
        next: state.next ?? 1,
        ids: state.ids ?? {},
        open,
        fixed: state.fixed ?? {},
        lastAgent: state.lastAgent,
      };
    } catch {
      // A hand-edited or truncated comment starts the numbering over.
    }
  }
  return { next: 1, ids: {}, open: {}, fixed: {} };
}

/**
 * `>` is escaped (valid JSON) so agent text containing `-->` can't end the
 * HTML comment early.
 */
export function serializeIdState(state: IdState): string {
  return `<!-- a11y-ids ${JSON.stringify(state).replace(/>/g, '\\u003e')} -->`;
}

function group(draft: Draft): number {
  if (draft.dismissed !== undefined) return 5;
  if (draft.status === 'new') {
    if (draft.impact === 'review') return 2;
    return draft.source !== 'agent' &&
      (draft.impact === 'critical' || draft.impact === 'serious')
      ? 0
      : 1;
  }
  return draft.status === 'existing' ? 3 : 4;
}

function sortDrafts(drafts: Draft[]): Draft[] {
  return [...drafts].sort(
    (a, b) =>
      group(a) - group(b) ||
      (b.impact === 'review' ? 0 : impactRank[b.impact]) -
        (a.impact === 'review' ? 0 : impactRank[a.impact]) ||
      a.where.name.localeCompare(b.where.name) ||
      a.rule.localeCompare(b.rule),
  );
}

export type BuildInput = {
  head: ScanResult;
  base?: ScanResult;
  lint?: LintFile[];
  agent?: AgentOutput;
  previous?: string;
  cwd?: string;
};

export type Report = {
  meta: ScanResult['meta'];
  findings: Finding[];
  /** Everything fixed during this PR, oldest ID first. */
  fixLog: FixLogEntry[];
  state: IdState;
  blocking: number;
  /** True when this run had no agent output (any earlier output was reused). */
  agentStale: boolean;
};

function idNumber(id: string): number {
  return Number(id.replace('A11Y-', ''));
}

export function buildReport(input: BuildInput): Report {
  const { head, base, lint, previous, cwd = process.cwd() } = input;
  const prev = parseIdState(previous);

  // No agent output (the agent was skipped or failed) means no change to
  // what the agent said last time: its findings stay open and its verdicts
  // stand, and nothing it found is logged as fixed.
  const agentStale = input.agent === undefined;
  const agent = input.agent ?? prev.lastAgent;

  // axe's own impact for each key, so a confirmed contrast item can block.
  const toolImpact = new Map<string, Impact>();
  for (const item of head.findings) {
    const current = toolImpact.get(item.key);
    if (!current || impactRank[item.impact] > impactRank[current]) {
      toolImpact.set(item.key, item.impact);
    }
  }

  // Incomplete results already on main count as existing too, so the same
  // "needs a look" item isn't raised as new on every PR.
  const baseKeys = new Set((base?.findings ?? []).map((item) => item.key));

  const drafts: Draft[] = mergeAxe(head.findings).map((draft) =>
    baseKeys.has(draft.key) ? { ...draft, status: 'existing' } : draft,
  );

  // The agent gives each axe "incomplete" item a verdict. Confirmed items
  // keep their axe key (and so their ID); dismissed ones are listed with the
  // reason; items with no verdict stay under "Needs a human look".
  for (const draft of drafts) {
    if (draft.source !== 'axe' || draft.impact !== 'review') continue;
    const verdict = agent?.incomplete?.[draft.key];
    if (!verdict) continue;
    if (verdict.verdict === 'dismiss') {
      draft.dismissed = verdict.reason;
      continue;
    }
    if (verdict.summary) draft.summary = verdict.summary;
    if (verdict.fixHint) draft.fixHint = verdict.fixHint;
    // Contrast is measured, not judged: once confirmed it keeps axe's
    // impact, so a serious failure blocks like any other.
    if (draft.rule === 'color-contrast') {
      draft.impact = toolImpact.get(draft.key) ?? 'serious';
    }
    const wcag = (verdict.wcag ?? [])
      .map(criterion)
      .filter((value): value is Criterion => value !== null);
    if (wcag.length) draft.wcag = wcag;
  }

  const headKeys = new Set(drafts.map((draft) => draft.key));
  const baseOnly = mergeAxe(
    (base?.findings ?? []).filter(
      (item) => item.result === 'violation' && !headKeys.has(item.key),
    ),
  ).map((draft): Draft => ({ ...draft, status: 'fixed' }));

  drafts.push(...baseOnly);
  if (lint) drafts.push(...lintDrafts(lint, cwd));
  if (agent) drafts.push(...agentDrafts(agent));

  for (const draft of drafts) {
    const note = agent?.notes?.[draft.key];
    if (note?.summary) draft.summary = note.summary;
    if (note?.fixHint) draft.fixHint = note.fixHint;
    const fix = agent?.fix?.[draft.key];
    if (fix) draft.fix = fix;
  }

  const state: IdState = {
    next: prev.next,
    ids: { ...prev.ids },
    open: {},
    fixed: { ...prev.fixed },
    lastAgent: agent,
  };

  // Agent findings stored under the old, rule-based key move to the new
  // one with their ID, so the switch doesn't renumber or "fix" them.
  let prevOpen = prev.open;
  for (const item of prev.lastAgent?.findings ?? []) {
    const oldKey = legacyAgentKey(item);
    const newKey = agentKey(item);
    const id = prev.ids[oldKey];
    if (!id || oldKey === newKey || state.ids[newKey]) continue;
    state.ids[newKey] = id;
    if (oldKey in prevOpen) {
      prevOpen = Object.fromEntries(
        Object.entries(prevOpen).map(([key, summary]) => [
          key === oldKey ? newKey : key,
          summary,
        ]),
      );
    }
  }
  const findings: Finding[] = sortDrafts(drafts).map((draft) => {
    let id = state.ids[draft.key];
    if (!id) {
      id = `A11Y-${state.next}`;
      state.next += 1;
      state.ids[draft.key] = id;
    }
    return { id, ...draft };
  });

  for (const finding of findings) {
    if (finding.status !== 'fixed' && finding.dismissed === undefined) {
      state.open[finding.key] = finding.summary;
    }
  }

  const dismissedNow = new Set(
    findings.filter((f) => f.dismissed !== undefined).map((f) => f.key),
  );

  // An item that comes back leaves the log: open again with the same ID, or
  // listed as dismissed. Either way it isn't "fixed".
  state.fixed = Object.fromEntries(
    Object.entries(state.fixed).filter(
      ([key]) => !(key in state.open) && !dismissedNow.has(key),
    ),
  );
  const sha = head.meta.sha;
  // Confirmed last run and dismissed now: the problem was fixed, not
  // misjudged, so it goes in the log rather than under "Dismissed".
  const confirmedBefore = (key: string) =>
    prev.lastAgent?.incomplete?.[key]?.verdict === 'confirm';
  for (const [key, summary] of Object.entries(prevOpen)) {
    const id = state.ids[key] ?? prev.ids[key];
    if (key in state.open || !id) continue;
    if (dismissedNow.has(key) && !confirmedBefore(key)) continue;
    state.fixed[key] ??= { id, summary, sha };
  }
  for (const finding of findings) {
    if (finding.status === 'fixed') {
      state.fixed[finding.key] ??= {
        id: finding.id,
        summary: finding.summary,
        sha,
      };
    }
  }

  return {
    meta: head.meta,
    findings,
    fixLog: Object.values(state.fixed).sort(
      (a, b) => idNumber(a.id) - idNumber(b.id),
    ),
    state,
    blocking: findings.filter(isBlocking).length,
    agentStale,
  };
}
