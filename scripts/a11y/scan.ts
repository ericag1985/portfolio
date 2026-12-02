/// <reference lib="dom" />
/**
 * Runs axe-core in Chromium against every Storybook story (light and dark)
 * and every site page, and writes a ScanResult JSON file.
 *
 * Usage: npm run a11y:scan -- [--dist dist] [--out a11y-report/head.json]
 *   [--artifacts a11y-report/snapshots] [--sha <commit>] [--run-url <url>]
 *   [--concurrency 4]
 *
 * `--artifacts` also saves an accessibility-tree snapshot and a screenshot
 * of every target, for the review agent.
 *
 * Both themes run at once, each with `--concurrency` pages. A scan mostly
 * waits on page loads, so this is about 4× faster than one page at a time.
 * The output is written in target order, so it doesn't depend on timing.
 */
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { chromium, type Page } from 'playwright';

import { axeKey } from './findings.ts';
import type {
  Impact,
  RawFinding,
  ScanResult,
  ScanTarget,
  Theme,
  Where,
} from './types.ts';

const { values: args } = parseArgs({
  options: {
    dist: { type: 'string', default: 'dist' },
    out: { type: 'string', default: 'a11y-report/head.json' },
    artifacts: { type: 'string' },
    sha: { type: 'string', default: process.env.GITHUB_SHA ?? 'local' },
    'run-url': { type: 'string', default: '' },
    concurrency: { type: 'string', default: '4' },
  },
});

const concurrency = Number(args.concurrency);
if (!Number.isInteger(concurrency) || concurrency < 1) {
  throw new Error(`--concurrency must be a whole number of at least 1.`);
}

const themes: Theme[] = ['light', 'dark'];

/** The axe tags this report covers: WCAG 2.0–2.2 A and AA, plus best practice. */
const tags = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22aa',
  'best-practice',
];

/**
 * Page-level rules make no sense for one story rendered alone in the
 * Storybook iframe (it has no `main`, no `h1`, no title of its own), so they
 * only run on site pages.
 */
const pageOnlyRules = [
  'document-title',
  'html-has-lang',
  'landmark-one-main',
  'page-has-heading-one',
  'region',
];

/** The site's Vite `base`. The built site and Storybook are served under it. */
const siteBase = '/portfolio/';

const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
};

function serve(root: string): Promise<Server> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (path.startsWith(siteBase)) path = path.slice(siteBase.length - 1);
    let file = normalize(join(root, path));
    if (!file.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory())
      file = join(file, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
    });
    createReadStream(file).pipe(res);
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () => done(server)),
  );
}

type AxeNode = { target: unknown[] };
type AxeResult = {
  id: string;
  impact: Impact | null;
  help: string;
  helpUrl: string;
  tags: string[];
  nodes: AxeNode[];
};

const axeSource = readFileSync(
  createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
  'utf8',
);

async function runAxe(page: Page, isStory: boolean) {
  await page.addScriptTag({ content: axeSource });
  return page.evaluate(
    async ({ tags, disabled, isStory }) => {
      const axe = (
        window as unknown as {
          axe: {
            run: (
              context: unknown,
              options: unknown,
            ) => Promise<{ violations: unknown[]; incomplete: unknown[] }>;
          };
        }
      ).axe;
      const rules = Object.fromEntries(
        disabled.map((id) => [id, { enabled: false }]),
      );
      return axe.run(isStory ? '#storybook-root' : document, {
        runOnly: { type: 'tag', values: tags },
        rules,
        resultTypes: ['violations', 'incomplete'],
      });
    },
    { tags, disabled: isStory ? pageOnlyRules : [], isStory },
  ) as Promise<{ violations: AxeResult[]; incomplete: AxeResult[] }>;
}

function toFindings(
  results: { violations: AxeResult[]; incomplete: AxeResult[] },
  where: Where,
  theme: Theme,
): RawFinding[] {
  const out: RawFinding[] = [];
  for (const [result, list] of [
    ['violation', results.violations],
    ['incomplete', results.incomplete],
  ] as const) {
    for (const rule of list) {
      out.push({
        key: axeKey(rule.id, where, result),
        source: 'axe',
        result,
        rule: rule.id,
        // axe help URLs carry an `application=` query; drop it.
        ruleUrl: rule.helpUrl.split('?')[0],
        help: rule.help,
        tags: rule.tags,
        impact: rule.impact ?? 'minor',
        where,
        theme,
        selectors: rule.nodes.map((node) => node.target.map(String).join(' ')),
      });
    }
  }
  return out;
}

/**
 * Stories that set `parameters.a11y.test` to `'off'` (sticker sheets, per
 * the component-authoring skill) opt out of Storybook's axe test, so they
 * opt out of this scan too. Parameters aren't in `index.json`, so this reads
 * them from the rendered story.
 */
async function a11yTestOff(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const preview = (
      window as unknown as {
        __STORYBOOK_PREVIEW__?: {
          currentRender?: {
            story?: { parameters?: { a11y?: { test?: string } } };
          };
        };
      }
    ).__STORYBOOK_PREVIEW__;
    return preview?.currentRender?.story?.parameters?.a11y?.test === 'off';
  });
}

/**
 * Waits until Storybook has finished rendering the story, `play` function
 * included. The network goes quiet before `play` ends, so without this the
 * scan sees a story mid-interaction, and its axe run can collide with the
 * one Storybook's a11y addon starts at the end of each render ("Axe is
 * already running").
 *
 * This reads Storybook's internal `__STORYBOOK_PREVIEW__.currentRender.phase`,
 * which is not a public API. Recheck it on every Storybook upgrade: if it is
 * renamed, every story waits out the 15 s timeout and the scan fails (loudly).
 */
async function storyRendered(page: Page) {
  await page.waitForFunction(
    () => {
      const phase = (
        window as unknown as {
          __STORYBOOK_PREVIEW__?: { currentRender?: { phase?: string } };
        }
      ).__STORYBOOK_PREVIEW__?.currentRender?.phase;
      return phase === 'finished' || phase === 'errored' || phase === 'aborted';
    },
    undefined,
    { timeout: 15_000 },
  );
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

async function saveArtifacts(page: Page, stem: string, isStory: boolean) {
  if (!args.artifacts) return;
  mkdirSync(args.artifacts, { recursive: true });
  const root = page.locator(isStory ? '#storybook-root' : 'body');
  writeFileSync(
    join(args.artifacts, `${stem}.aria.yml`),
    await root.ariaSnapshot(),
  );
  await page.screenshot({
    path: join(args.artifacts, `${stem}.png`),
    fullPage: true,
  });
}

type IndexEntry = {
  id: string;
  title: string;
  name: string;
  type: string;
  importPath?: string;
};

async function main() {
  const dist = resolve(args.dist);
  const indexPath = join(dist, 'storybook', 'index.json');
  if (!existsSync(join(dist, 'index.html')) || !existsSync(indexPath)) {
    throw new Error(
      `Build the site and Storybook first: ${dist} needs index.html and storybook/index.json.`,
    );
  }

  const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
    entries: Record<string, IndexEntry>;
  };
  const stories = Object.values(index.entries).filter(
    (entry) => entry.type === 'story',
  );

  const targets: ScanTarget[] = [
    { kind: 'page', name: 'Portfolio', snapshot: 'page-portfolio' },
    ...stories.map((story): ScanTarget => ({
      kind: 'story',
      name: `${story.title} / ${story.name}`,
      id: story.id,
      importPath: story.importPath,
      snapshot: `story-${slug(story.id)}`,
    })),
  ];

  const server = await serve(dist);
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const browser = await chromium.launch({
    // Lets a machine with a differently versioned Chromium run the scan.
    executablePath: process.env.A11Y_CHROMIUM_PATH || undefined,
  });
  // One slot per theme and target, filled as pages finish, so the output
  // keeps the old theme-then-target order. `null` marks a skipped story.
  const results = new Map<string, RawFinding[] | null>();
  const slot = (theme: Theme, index: number) => `${theme}:${index}`;

  async function scanTarget(page: Page, theme: Theme, index: number) {
    const target = targets[index];
    const isStory = target.kind === 'story';
    const where: Where = { kind: target.kind, name: target.name };
    const url = isStory
      ? `${origin}${siteBase}storybook/iframe.html?id=${encodeURIComponent(target.id ?? '')}&viewMode=story&globals=theme:${theme}`
      : `${origin}${siteBase}`;
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector(isStory ? '#storybook-root > *' : 'main', {
      timeout: 15_000,
    });
    if (isStory) await storyRendered(page);
    await page.evaluate(() => document.fonts.ready);
    if (isStory && (await a11yTestOff(page))) {
      results.set(slot(theme, index), null);
      process.stdout.write('-');
      return;
    }
    results.set(
      slot(theme, index),
      toFindings(await runAxe(page, isStory), where, theme),
    );
    await saveArtifacts(page, `${target.snapshot}-${theme}`, isStory);
    process.stdout.write('.');
  }

  async function scanTheme(theme: Theme) {
    const context = await browser.newContext({
      colorScheme: theme,
      viewport: { width: 1280, height: 900 },
    });
    let next = 0;
    const worker = async () => {
      const page = await context.newPage();
      while (next < targets.length) await scanTarget(page, theme, next++);
    };
    try {
      await Promise.all(Array.from({ length: concurrency }, worker));
    } finally {
      await context.close();
    }
  }

  const findings: RawFinding[] = [];
  const skipped = new Set<string>();

  try {
    await Promise.all(themes.map(scanTheme));
    for (const theme of themes) {
      targets.forEach((target, index) => {
        const result = results.get(slot(theme, index));
        if (result === null) skipped.add(target.name);
        else findings.push(...(result ?? []));
      });
    }
  } finally {
    await browser.close();
    server.close();
  }
  process.stdout.write('\n');

  const result: ScanResult = {
    meta: {
      sha: args.sha,
      runUrl: args['run-url'],
      stories: stories.length - skipped.size,
      skipped: [...skipped],
      pages: 1,
      themes,
    },
    targets,
    findings,
  };
  mkdirSync(dirname(resolve(args.out)), { recursive: true });
  writeFileSync(args.out, `${JSON.stringify(result, null, 2)}\n`);

  const violations = findings.filter(
    (item) => item.result === 'violation',
  ).length;
  console.log(
    `Scanned ${targets.length} targets × ${themes.length} themes: ${violations} violations. Wrote ${args.out}.`,
  );
}

await main();
