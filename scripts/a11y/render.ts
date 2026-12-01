import { isBlocking, serializeIdState, type Report } from './findings.ts';
import type { Finding } from './types.ts';

/** Marks the report comment so later runs edit it instead of posting again. */
export const reportMarker = '<!-- a11y-report -->';

/** What the scan can't check. Shown collapsed at the bottom of every report. */
const notChecked = [
  'Real VoiceOver / NVDA pass',
  'Keyboard-only walkthrough, focus order, and focus visibility',
  'Zoom, reflow, and text spacing',
  'Plain-language and reading level',
];

function text(value: string): string {
  return value.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function code(value: string): string {
  return `\`${value.replace(/`/g, "'")}\``;
}

/** Long axe selectors keep only their last parts, which name the element. */
function shorten(selector: string, max = 60): string {
  if (selector.length <= max) return selector;
  const parts = selector.split(' > ');
  let out = parts.pop() ?? selector;
  while (
    parts.length &&
    out.length + parts[parts.length - 1].length + 3 <= max
  ) {
    out = `${parts.pop()} > ${out}`;
  }
  return `… > ${out}`;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function whereLine(finding: Finding): string {
  const parts: string[] = [];
  const { kind, name } = finding.where;
  parts.push(kind === 'page' ? `${code(name)} page` : code(name));
  if (finding.themes.length === 2) parts.push('light + dark');
  else if (finding.themes.length === 1) parts.push(finding.themes[0]);
  if (finding.selector) {
    const more = finding.more > 0 ? ` (+${finding.more} more)` : '';
    parts.push(
      finding.source === 'lint'
        ? `${finding.selector}${more}`
        : `${code(shorten(finding.selector))}${more}`,
    );
  }
  if (finding.source === 'agent') parts.push('agent');
  return parts.join(' · ');
}

function refLine(finding: Finding): string {
  const parts = finding.wcag.length
    ? finding.wcag.map(
        (item) => `[WCAG ${item.sc} ${item.name} (${item.level})](${item.url})`,
      )
    : ['Best practice, no WCAG criterion'];
  if (finding.ruleUrl) {
    const tool = finding.source === 'lint' ? 'jsx-a11y' : finding.source;
    parts.push(`[${tool}: ${finding.rule}](${finding.ruleUrl})`);
  }
  return parts.join(' · ');
}

function item(finding: Finding): string {
  const impact = finding.impact === 'review' ? '' : ` · ${finding.impact}`;
  const lines = [
    `**${finding.id}** ${text(finding.summary)}${impact}`,
    whereLine(finding),
  ];
  if (finding.fixHint) lines.push(text(finding.fixHint));
  lines.push(refLine(finding));
  return lines.join('\n');
}

/**
 * GitHub comments allow no CSS, so color comes from emoji and hierarchy from
 * heading levels: the verdict is h2, sections h3, and items bold text.
 */
function section(dot: string, title: string, findings: Finding[]): string[] {
  if (!findings.length) return [];
  return [
    `### ${dot} ${title} (${findings.length})`,
    '',
    findings.map(item).join('\n\n'),
    '',
  ];
}

function shortRef(finding: Finding): string {
  const parts = [
    `${finding.id} ${text(finding.summary)}`,
    code(finding.where.name),
  ];
  const first = finding.wcag[0];
  if (first) parts.push(`[${first.sc}](${first.url})`);
  return `- ${parts.join(' · ')}`;
}

function details(summary: string, lines: string[]): string[] {
  if (!lines.length) return [];
  return [
    `<details><summary>${summary}</summary>`,
    '',
    ...lines,
    '',
    '</details>',
    '',
  ];
}

export function renderComment(report: Report): string {
  const { meta, findings, fixLog, state } = report;
  // Confirmed earlier and dismissed now is shown as fixed, not dismissed.
  const dismissed = findings.filter(
    (f) => f.dismissed !== undefined && !(f.key in state.fixed),
  );
  const open = findings.filter(
    (finding) => finding.status !== 'fixed' && finding.dismissed === undefined,
  );
  const fresh = open.filter((finding) => finding.status === 'new');
  const existing = open.filter((finding) => finding.status === 'existing');

  const blocking = fresh.filter(isBlocking);
  const review = fresh.filter((finding) => finding.impact === 'review');
  const shouldFix = fresh.filter(
    (finding) => !isBlocking(finding) && finding.impact !== 'review',
  );
  const existingBlocking = existing.filter(
    (finding) => finding.impact === 'critical' || finding.impact === 'serious',
  );
  // "Needs a look" items already on main are listed below, not counted as
  // should-fix.
  const existingShouldFix = existing.filter(
    (finding) => finding.impact === 'moderate' || finding.impact === 'minor',
  );

  const verdict = blocking.length
    ? `## ❌ Accessibility: ${plural(blocking.length, 'new issue blocks', 'new issues block')} merge`
    : fresh.length
      ? '## ✅ Accessibility: nothing blocks merge'
      : '## ✅ Accessibility: no new issues';

  const metaParts = [
    `Commit ${code(meta.sha.slice(0, 7))}`,
    `${plural(meta.stories, 'story', 'stories')} × ${meta.themes.join('/')}${
      meta.skipped?.length
        ? ` (${meta.skipped.length} with a11y test off skipped)`
        : ''
    }`,
    plural(meta.pages, 'site page', 'site pages'),
  ];
  if (meta.runUrl) metaParts.push(`[full run](${meta.runUrl})`);

  const out: string[] = [
    reportMarker,
    '',
    verdict,
    '',
    metaParts.join(' · '),
    '',
  ];

  if (report.agentStale) {
    out.push(
      "⚠️ Agent review didn't run on this commit; its findings weren't re-checked.",
      '',
    );
  }

  if (fresh.length) {
    out.push(
      '|                    | New in this PR | Already on main |',
      '| ------------------ | -------------- | --------------- |',
      `| Blocks merge       | **${blocking.length}** | ${existingBlocking.length} |`,
      `| Should fix         | ${shouldFix.length} | ${existingShouldFix.length} |`,
      `| Needs a human look | ${review.length} | – |`,
      '',
    );
  }

  out.push(
    // Dividers go between sections, not between issues.
    ...[
      section('🔴', 'Fix before merge', blocking),
      section('🟡', 'Should fix', shouldFix),
      section('🔵', 'Needs a human look', review),
    ]
      .filter((lines) => lines.length)
      .flatMap((lines, index) => (index ? ['---', '', ...lines] : lines)),
    ...details(
      `🟢 Fixed in this PR (${fixLog.length})`,
      fixLog.map(
        (entry) =>
          `- ~~${entry.id}~~ ${text(entry.summary || 'Issue')} · fixed in ${code(entry.sha.slice(0, 7))}`,
      ),
    ),
    ...details(
      `Dismissed by the agent (${dismissed.length})`,
      dismissed.map(
        (finding) =>
          `- ${finding.id} ${text(finding.summary)} · ${code(finding.where.name)} · ${text(finding.dismissed ?? '')}`,
      ),
    ),
    ...details(`Already on main (${existing.length})`, existing.map(shortRef)),
    ...details(
      'Not checked automatically',
      notChecked.map((line) => `- ${line}`),
    ),
  );

  if (fresh.length) {
    const ask = (blocking.length ? blocking : fresh)
      .slice(0, 3)
      .map((f) => f.id);
    out.push(
      `Fix with ${code(`@claude fix ${ask.join(' ')}`)}, or fix by hand and push. This comment updates.`,
      '',
    );
  }

  out.push(serializeIdState(state), '');
  return out.join('\n');
}
