import { describe, expect, it } from 'vitest';

import { buildReport, parseIdState } from './findings.ts';
import { agentOutput, baseScan, blockedScan, fixedScan } from './fixtures.ts';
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

  it('numbers blockers first, then should-fix, review, and existing', () => {
    expect(blocked.findings.map((f) => [f.id, f.rule])).toEqual([
      ['A11Y-1', 'button-name'],
      ['A11Y-2', 'color-contrast'],
      ['A11Y-3', 'landmark-unique'],
      ['A11Y-4', 'alt-meaningful'],
      ['A11Y-5', 'heading-order'],
    ]);
  });

  it('gives every finding a fix kind', () => {
    expect(
      Object.fromEntries(blocked.findings.map((f) => [f.rule, f.fix])),
    ).toEqual({
      'button-name': 'needs-input',
      'color-contrast': 'judgment',
      'landmark-unique': 'needs-input',
      'alt-meaningful': 'needs-input',
      'heading-order': 'judgment',
    });
  });

  it('keeps IDs across runs and reports what was fixed', () => {
    const previous = renderComment(blocked);
    const fixed = buildReport({ head: fixedScan, base: baseScan, previous });
    expect(fixed.blocking).toBe(0);
    expect(fixed.fixed).toEqual(['A11Y-1', 'A11Y-2', 'A11Y-4']);
    expect(fixed.findings.find((f) => f.rule === 'landmark-unique')?.id).toBe(
      'A11Y-3',
    );
    expect(fixed.state.next).toBe(6);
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
    expect(withNew.state.next).toBe(6);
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

  it('starts numbering over when the hidden state is unreadable', () => {
    expect(parseIdState('<!-- a11y-ids {broken -->')).toEqual({
      next: 1,
      ids: {},
      open: [],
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
      previous: renderComment(blocked),
    });
    await expect(renderComment(clean)).toMatchFileSnapshot(
      './__golden__/clean.md',
    );
  });
});
