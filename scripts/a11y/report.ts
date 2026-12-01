/**
 * Builds the report from scan results and writes `results.json`,
 * `comment.md`, and `summary.json` (`{ "blocking": n }`) to `--out-dir`.
 * Missing optional inputs are skipped, so it runs locally with only a head
 * scan.
 *
 * Usage: npm run a11y:render -- [--head a11y-report/head.json]
 *   [--base a11y-report/base.json] [--lint a11y-report/lint.json]
 *   [--agent a11y-report/agent.json] [--previous a11y-report/previous.md]
 *   [--out-dir a11y-report]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { buildReport } from './findings.ts';
import { renderComment } from './render.ts';
import type { AgentOutput, LintFile, ScanResult } from './types.ts';

const { values: args } = parseArgs({
  options: {
    head: { type: 'string', default: 'a11y-report/head.json' },
    base: { type: 'string', default: 'a11y-report/base.json' },
    lint: { type: 'string', default: 'a11y-report/lint.json' },
    agent: { type: 'string', default: 'a11y-report/agent.json' },
    previous: { type: 'string', default: 'a11y-report/previous.md' },
    'out-dir': { type: 'string', default: 'a11y-report' },
  },
});

function read(path: string): string | undefined {
  return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
}

/** Optional JSON inputs that are missing or unreadable are skipped with a note. */
function readJson<T>(path: string): T | undefined {
  const raw = read(path);
  if (!raw?.trim()) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    console.warn(`Skipping ${path}: not valid JSON.`);
    return undefined;
  }
}

const head = readJson<ScanResult>(args.head);
if (!head) {
  throw new Error(`No head scan at ${args.head}. Run npm run a11y:scan first.`);
}

const report = buildReport({
  head,
  base: readJson<ScanResult>(args.base),
  lint: readJson<LintFile[]>(args.lint),
  agent: readJson<AgentOutput>(args.agent),
  previous: read(args.previous),
});

const outDir = args['out-dir'];
mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, 'results.json'),
  `${JSON.stringify(report.findings, null, 2)}\n`,
);
writeFileSync(join(outDir, 'comment.md'), renderComment(report));
writeFileSync(
  join(outDir, 'summary.json'),
  `${JSON.stringify({ blocking: report.blocking })}\n`,
);

console.log(
  `${report.findings.length} findings, ${report.blocking} blocking. Wrote ${join(outDir, 'comment.md')}.`,
);
