import { describe, expect, it } from 'vitest';

import { buildReport, keyOf, parseIdState } from './findings.ts';
import {
  agentOutput,
  contrastMaybe,
  baseScan,
  blockedScan,
  confirmMaybe,
  contrastHelp,
  dismissMaybe,
  fixedScan,
  openMaybe,
} from './fixtures.ts';
import { renderComment } from './render.ts';
import type { LintFile } from './types.ts';
import { criteriaFromTags } from './wcag.ts';

describe('criteriaFromTags', () => {
  it('reads criterion tags and skips level tags', () => {
    const found = criteriaFromTags([
      'wcag2aa',
      'wcag143',
      'wcag1410',
      'wcag258',
    ]);
    expect(found.map((item) => [item.sc, item.level])).toEqual([
      ['1.4.3', 'AA'],
      ['1.4.10', 'AA'],
      ['2.5.8', 'AA'],
    ]);
    expect(found[0].url).toBe(
      'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html',
    );
  });

  it('returns nothing for best-practice rules', () => {
    expect(criteriaFromTags(['best-practice', 'cat.semantics'])).toEqual([]);
  });
});

describe('buildReport', () => {
  const blocked = buildReport({
    head: blockedScan,
    base: baseScan,
    agent: agentOutput,
  });

  it('merges light and dark results into one finding', () => {
    const button = blocked.findings.find((f) => f.rule === 'button-name');
    expect(button?.themes).toEqual(['light', 'dark']);
    expect(
      blocked.findings.filter((f) => f.rule === 'button-name'),
    ).toHaveLength(1);
  });

  it('marks findings on the base branch as existing', () => {
    const heading = blocked.findings.find((f) => f.rule === 'heading-order');
    expect(heading?.status).toBe('existing');
  });

  it('blocks only on new serious or critical tool findings', () => {
    expect(blocked.blocking).toBe(2);
    const agent = blocked.findings.find((f) => f.source === 'agent');
    expect(agent?.impact).toBe('review');
  });

  it('numbers blockers, should-fix, review, existing, then dismissed', () => {
    expect(blocked.findings.map((f) => [f.id, f.rule, f.where.name])).toEqual([
      ['A11Y-1', 'button-name', 'Button / IconOnly'],
      ['A11Y-2', 'color-contrast', 'Card / Muted'],
      ['A11Y-3', 'landmark-unique', 'Portfolio'],
      ['A11Y-4', 'color-contrast', 'Badge / Default'],
      ['A11Y-5', 'link-in-text-block', 'Card / Hover'],
      ['A11Y-6', 'alt-meaningful', 'Portfolio'],
      ['A11Y-7', 'heading-order', 'Sidebar / Default'],
      ['A11Y-8', 'color-contrast', 'Hero / Default'],
    ]);
  });

  it('gives every finding a fix kind', () => {
    expect(
      Object.fromEntries(blocked.findings.map((f) => [f.id, f.fix])),
    ).toEqual({
      'A11Y-1': 'needs-input',
      'A11Y-2': 'judgment',
      'A11Y-3': 'needs-input',
      'A11Y-4': 'judgment',
      'A11Y-5': 'judgment',
      'A11Y-6': 'needs-input',
      'A11Y-7': 'judgment',
      'A11Y-8': 'judgment',
    });
  });

  it('keeps a confirmed incomplete item on its axe key, with the agent wording', () => {
    const confirmed = blocked.findings.find((f) => f.key === confirmMaybe.key);
    expect(confirmed).toMatchObject({
      id: 'A11Y-5',
      impact: 'review',
      summary: 'Card note link only differs from text by color',
      fixHint: 'Underline the link.',
    });
    expect(confirmed?.dismissed).toBeUndefined();
  });

  it('lists a dismissed item with its reason, neither open nor fixed', () => {
    const dismissed = blocked.findings.find((f) => f.key === dismissMaybe.key);
    expect(dismissed?.dismissed).toMatch(/solid dark band/);
    expect(blocked.state.open).not.toHaveProperty(dismissMaybe.key);
    expect(blocked.state.fixed).not.toHaveProperty(dismissMaybe.key);
  });

  it('keeps an incomplete item with no verdict under needs a look', () => {
    const open = blocked.findings.find((f) => f.key === openMaybe.key);
    expect(open).toMatchObject({ impact: 'review', status: 'new' });
    expect(open?.summary).toBe(openMaybe.help);
    expect(blocked.state.open).toHaveProperty(openMaybe.key);
  });

  /** The second run: blockers and the agent's alt finding are fixed. */
  const afterFix = () =>
    buildReport({
      head: fixedScan,
      base: baseScan,
      agent: { incomplete: agentOutput.incomplete },
      previous: renderComment(blocked),
    });

  it('logs fixed items with ID, summary, and commit, keeping IDs', () => {
    const fixed = afterFix();
    expect(fixed.blocking).toBe(0);
    expect(fixed.fixLog).toEqual([
      {
        id: 'A11Y-1',
        summary: 'Icon-only button has no name',
        sha: 'e4f5a6b7c8d',
      },
      { id: 'A11Y-2', summary: contrastHelp, sha: 'e4f5a6b7c8d' },
      {
        id: 'A11Y-6',
        summary: 'Alt text "image" doesn\'t describe the photo',
        sha: 'e4f5a6b7c8d',
      },
    ]);
    expect(fixed.findings.find((f) => f.rule === 'landmark-unique')?.id).toBe(
      'A11Y-3',
    );
    expect(fixed.state.next).toBe(9);
  });

  it('keeps the fix log on later runs', () => {
    const third = buildReport({
      head: { ...fixedScan, meta: { ...fixedScan.meta, sha: '1112223334' } },
      base: baseScan,
      agent: { incomplete: agentOutput.incomplete },
      previous: renderComment(afterFix()),
    });
    expect(third.fixLog.map((entry) => [entry.id, entry.sha])).toEqual([
      ['A11Y-1', 'e4f5a6b7c8d'],
      ['A11Y-2', 'e4f5a6b7c8d'],
      ['A11Y-6', 'e4f5a6b7c8d'],
    ]);
  });

  it('reopens an item that comes back, with the same ID', () => {
    const back = buildReport({
      head: blockedScan,
      base: baseScan,
      agent: agentOutput,
      previous: renderComment(afterFix()),
    });
    expect(back.findings.find((f) => f.rule === 'button-name')?.id).toBe(
      'A11Y-1',
    );
    expect(back.fixLog).toEqual([]);
    expect(back.blocking).toBe(2);
  });

  it('keeps a logged item in the fix log when it comes back dismissed', () => {
    const key = dismissMaybe.key;
    const confirmedAgent = {
      incomplete: {
        ...agentOutput.incomplete,
        [key]: {
          verdict: 'confirm' as const,
          reason: 'Real issue',
          summary: 'Needs a look',
        },
      },
    };
    const open = buildReport({
      head: blockedScan,
      base: baseScan,
      agent: confirmedAgent,
      previous: renderComment(blocked),
    });
    const fixed = buildReport({
      head: {
        ...fixedScan,
        findings: fixedScan.findings.filter((f) => f.key !== key),
      },
      base: baseScan,
      agent: { incomplete: agentOutput.incomplete },
      previous: renderComment(open),
    });
    expect(fixed.state.fixed).toHaveProperty(key);
    const dismissed = buildReport({
      head: blockedScan,
      base: baseScan,
      agent: agentOutput,
      previous: renderComment(fixed),
    });
    expect(dismissed.state.fixed).toHaveProperty(key);
    expect(
      dismissed.findings.find((f) => f.key === key)?.dismissed,
    ).toBeDefined();
    expect(dismissedSection(renderComment(dismissed))).not.toContain(
      fixed.state.fixed[key].id,
    );
  });

  it('gives a new finding the next number', () => {
    const previous = renderComment(blocked);
    const withNew = buildReport({
      head: {
        ...fixedScan,
        findings: [...fixedScan.findings, ...blockedScan.findings.slice(0, 1)],
      },
      base: baseScan,
      previous,
    });
    expect(withNew.findings.find((f) => f.rule === 'button-name')?.id).toBe(
      'A11Y-1',
    );
    expect(withNew.state.next).toBe(9);
  });

  it('reads jsx-a11y lint results and ignores other rules', () => {
    const lint: LintFile[] = [
      {
        filePath: `${process.cwd()}/src/site/components/Hero.tsx`,
        messages: [
          {
            ruleId: 'jsx-a11y/alt-text',
            severity: 2,
            message: 'img elements must have an alt prop.',
            line: 12,
            column: 5,
          },
          {
            ruleId: 'no-unused-vars',
            severity: 2,
            message: 'unused',
            line: 3,
            column: 1,
          },
        ],
      },
    ];
    const report = buildReport({ head: { ...baseScan, findings: [] }, lint });
    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]).toMatchObject({
      source: 'lint',
      rule: 'alt-text',
      where: { kind: 'file', name: 'src/site/components/Hero.tsx' },
      wcag: [expect.objectContaining({ sc: '1.1.1' })],
    });
    expect(report.blocking).toBe(1);
  });

  it('blocks on a confirmed contrast failure, using axe impact', () => {
    const report = buildReport({
      head: { ...baseScan, findings: [contrastMaybe] },
      agent: {
        incomplete: {
          [contrastMaybe.key]: {
            verdict: 'confirm',
            reason: 'Grey on white measures about 1.9:1.',
            summary: 'Notice text is about 1.9:1 contrast',
          },
        },
      },
    });
    expect(report.findings[0]).toMatchObject({
      impact: 'serious',
      status: 'new',
    });
    expect(report.blocking).toBe(1);
  });

  it('keeps agent findings open when the agent did not run', () => {
    const first = renderComment(blocked);
    const noAgent = buildReport({
      head: fixedScan,
      base: baseScan,
      previous: first,
    });
    expect(noAgent.agentStale).toBe(true);
    const alt = noAgent.findings.find((f) => f.rule === 'alt-meaningful');
    expect(alt).toMatchObject({ id: 'A11Y-6', status: 'new' });
    expect(noAgent.fixLog.map((entry) => entry.id)).toEqual([
      'A11Y-1',
      'A11Y-2',
    ]);
    expect(
      noAgent.findings.find((f) => f.key === confirmMaybe.key)?.summary,
    ).toBe('Card note link only differs from text by color');
    expect(
      noAgent.findings.find((f) => f.key === dismissMaybe.key)?.dismissed,
    ).toBeDefined();
    expect(renderComment(noAgent)).toContain(
      "⚠️ Agent review didn't run on this commit",
    );
  });

  it('warns when the agent did not run on the first scan', () => {
    const report = buildReport({ head: fixedScan, base: baseScan });
    expect(report.agentStale).toBe(true);
    expect(renderComment(report)).toContain(
      "⚠️ Agent review didn't run on this commit",
    );
  });

  it('counts empty agent output as a run', () => {
    const report = buildReport({
      head: fixedScan,
      base: baseScan,
      agent: {},
      previous: renderComment(blocked),
    });
    expect(report.agentStale).toBe(false);
    expect(report.fixLog.map((entry) => entry.id)).toContain('A11Y-6');
  });

  it('survives agent text containing -->', () => {
    const tricky = buildReport({
      head: blockedScan,
      agent: {
        ...agentOutput,
        findings: (agentOutput.findings ?? []).map((finding) => ({
          ...finding,
          summary: 'Arrow --> breaks <!-- comments',
        })),
      },
    });
    const state = parseIdState(renderComment(tricky));
    expect(state.next).toBe(tricky.state.next);
    expect(state.lastAgent?.findings?.[0].summary).toBe(
      'Arrow --> breaks <!-- comments',
    );
  });

  it('keeps an agent finding ID when the agent renames the problem', () => {
    const first = renderComment(blocked);
    const renamed = buildReport({
      head: blockedScan,
      base: baseScan,
      agent: {
        ...agentOutput,
        findings: (agentOutput.findings ?? []).map((finding) => ({
          ...finding,
          rule: 'alt-not-descriptive',
          summary: 'Alt text "image" says nothing about the photo',
        })),
      },
      previous: first,
    });
    const alt = renamed.findings.find((f) => f.source === 'agent');
    expect(alt?.id).toBe('A11Y-6');
    expect(renamed.fixLog).toEqual([]);
  });

  it('keeps two agent findings on one element apart', () => {
    const base = (agentOutput.findings ?? [])[0];
    const report = buildReport({
      head: { ...baseScan, findings: [] },
      agent: {
        findings: [
          base,
          { ...base, rule: 'alt-too-long', summary: 'Alt text is a paragraph' },
        ],
      },
    });
    const ids = report.findings.map((f) => f.id);
    expect(new Set(ids).size).toBe(2);
  });

  it('moves IDs stored under the old rule-based key to the new key', () => {
    const finding = (agentOutput.findings ?? [])[0];
    const oldKey = legacyKeyForTest(finding);
    const previous = `<!-- a11y-ids ${JSON.stringify({
      next: 5,
      ids: { [oldKey]: 'A11Y-4' },
      open: { [oldKey]: finding.summary },
      fixed: {},
      lastAgent: { findings: [finding] },
    })} -->`;
    const report = buildReport({
      head: { ...baseScan, findings: [] },
      agent: { findings: [finding] },
      previous,
    });
    expect(report.findings[0].id).toBe('A11Y-4');
    expect(report.fixLog).toEqual([]);
    expect(report.state.next).toBe(5);
  });

  it('logs as fixed an item confirmed before and dismissed now', () => {
    const previous = renderComment(blocked);
    const report = buildReport({
      head: blockedScan,
      base: baseScan,
      agent: {
        ...agentOutput,
        incomplete: {
          ...agentOutput.incomplete,
          [confirmMaybe.key]: { verdict: 'dismiss', reason: 'Now underlined.' },
        },
      },
      previous,
    });
    expect(report.fixLog.map((entry) => entry.id)).toEqual(['A11Y-5']);
    expect(dismissedSection(renderComment(report))).not.toContain('A11Y-5');
  });

  it('keeps a fixed item in the log when the agent dismisses it again', () => {
    const dismiss = {
      ...agentOutput,
      incomplete: {
        ...agentOutput.incomplete,
        [confirmMaybe.key]: { verdict: 'dismiss' as const, reason: 'Fixed.' },
      },
    };
    const second = buildReport({
      head: blockedScan,
      base: baseScan,
      agent: dismiss,
      previous: renderComment(blocked),
    });
    const third = buildReport({
      head: blockedScan,
      base: baseScan,
      agent: dismiss,
      previous: renderComment(second),
    });
    expect(third.fixLog.map((entry) => entry.id)).toEqual(['A11Y-5']);
    expect(dismissedSection(renderComment(third))).not.toContain('A11Y-5');
  });

  it('keeps a first-time dismissal under Dismissed', () => {
    expect(blocked.fixLog).toEqual([]);
    expect(dismissedSection(renderComment(blocked))).toContain('A11Y-8');
  });

  it('starts numbering over when the hidden state is unreadable', () => {
    expect(parseIdState('<!-- a11y-ids {broken -->')).toEqual({
      next: 1,
      ids: {},
      open: {},
      fixed: {},
    });
  });

  it('reads state written before the fix log existed', () => {
    const old =
      '<!-- a11y-ids {"next":3,"ids":{"k1":"A11Y-1"},"open":["k1"]} -->';
    expect(parseIdState(old)).toEqual({
      next: 3,
      ids: { k1: 'A11Y-1' },
      open: { k1: '' },
      fixed: {},
    });
  });
});

describe('renderComment', () => {
  it('matches the golden blocked report', async () => {
    const report = buildReport({
      head: blockedScan,
      base: baseScan,
      agent: agentOutput,
    });
    await expect(renderComment(report)).toMatchFileSnapshot(
      './__golden__/blocked.md',
    );
  });

  it('matches the golden clean report', async () => {
    const blocked = buildReport({
      head: blockedScan,
      base: baseScan,
      agent: agentOutput,
    });
    const clean = buildReport({
      head: {
        ...fixedScan,
        findings: fixedScan.findings.filter(
          (f) => f.rule !== 'landmark-unique',
        ),
      },
      base: baseScan,
      agent: { incomplete: agentOutput.incomplete },
      previous: renderComment(blocked),
    });
    await expect(renderComment(clean)).toMatchFileSnapshot(
      './__golden__/clean.md',
    );
  });
});

/** The earlier, rule-based agent key, rebuilt here to test the migration. */
function legacyKeyForTest(item: {
  rule: string;
  where: { kind: string; name: string };
  selector?: string;
}): string {
  return keyOf([
    'agent',
    item.rule,
    item.where.kind,
    item.where.name,
    item.selector,
  ]);
}

/** The "Dismissed by the agent" section of a comment, or "" if there's none. */
function dismissedSection(comment: string): string {
  const match = /Dismissed by the agent[\s\S]*?<\/details>/.exec(comment);
  return match ? match[0] : '';
}
