/**
 * Runs scripts/ready-when-green.sh against a fake `gh` and `curl` on PATH.
 * The fakes answer reads from fixture files and log every call, so each test
 * checks exactly which writes (labels, ready, ping, comment) happened.
 * `pr.<n>.json` and `checks.<n>.json`, when present, answer the nth read, so
 * a test can show checks finishing while the script waits.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const script = join(import.meta.dirname, 'ready-when-green.sh');
const repo = 'owner/repo';
const head = 'abc123';

const fakeGh = `#!/usr/bin/env bash
echo "gh $*" >> "$FAKE/calls"
if [ "$1" = pr ] && [ "$2" = ready ]; then
  [ -f "$FAKE/ready-fails" ] && { echo "GraphQL: not allowed" >&2; exit 1; }
  exit 0
fi
nth() {
  local n=$(( $(cat "$FAKE/$1.count" 2>/dev/null || echo 0) + 1 ))
  echo "$n" > "$FAKE/$1.count"
  if [ -f "$FAKE/$1.$n.json" ]; then cat "$FAKE/$1.$n.json"; else cat "$FAKE/$1.json"; fi
}
jq_expr=""; method=GET; path=""
shift
while [ $# -gt 0 ]; do
  case "$1" in
    --jq) jq_expr=$2; shift 2 ;;
    -X) method=$2; shift 2 ;;
    -f|-F) shift 2 ;;
    *) path=$1; shift ;;
  esac
done
case "$method $path" in
  "DELETE "*) [ -f "$FAKE/delete-fails" ] && exit 1; exit 0 ;;
  "GET repos/${repo}/pulls/"*"/files"*"page=1") out=$(cat "$FAKE/files.json") ;;
  "GET repos/${repo}/pulls/"*"/files"*) out='[]' ;;
  "GET repos/${repo}/pulls/"*) out=$(nth pr) ;;
  "GET repos/${repo}/commits/"*) out=$(nth checks) ;;
  *) cat > /dev/null; exit 0 ;;
esac
if [ -n "$jq_expr" ]; then jq -r "$jq_expr" <<<"$out"; else echo "$out"; fi
`;

type Check = { name: string; status: string; conclusion: string | null };

type Setup = {
  labels?: string[];
  draft?: boolean;
  fork?: boolean;
  checks?: Check[];
  files?: string[];
  mode?: 'label' | 'marked-ready';
  runSha?: string;
  deleteFails?: boolean;
  readyFails?: boolean;
  /** Checks for the 1st, 2nd, … read; later reads get `checks`. */
  checksSequence?: Check[][];
  /** Labels for the 1st, 2nd, … read of the PR; later reads get `labels`. */
  labelsSequence?: string[][];
  waitSeconds?: number;
};

const green = (name: string): Check => ({
  name,
  status: 'completed',
  conclusion: 'success',
});

/** CI's jobs, which ready-when-green.sh requires to have run. */
const ciGreen: Check[] = [
  'Lint',
  'Unit tests',
  'Build site',
  'Build Storybook',
  'Storybook tests',
].map((name) => green(name));

function run(setup: Setup) {
  const fake = mkdtempSync(join(tmpdir(), 'ready-when-green-'));
  const prJson = (labels: string[]) =>
    JSON.stringify({
      draft: setup.draft ?? true,
      head: {
        sha: head,
        repo: { full_name: setup.fork ? 'someone/fork' : repo },
      },
      labels: labels.map((name) => ({ name })),
    });
  writeFileSync(
    join(fake, 'pr.json'),
    prJson(setup.labels ?? ['ready-when-green']),
  );
  setup.labelsSequence?.forEach((labels, index) =>
    writeFileSync(join(fake, `pr.${index + 1}.json`), prJson(labels)),
  );
  const checksJson = (check_runs: Check[]) => JSON.stringify({ check_runs });
  writeFileSync(join(fake, 'checks.json'), checksJson(setup.checks ?? ciGreen));
  setup.checksSequence?.forEach((checks, index) =>
    writeFileSync(join(fake, `checks.${index + 1}.json`), checksJson(checks)),
  );
  writeFileSync(
    join(fake, 'files.json'),
    JSON.stringify(
      (setup.files ?? ['tasks/x.md']).map((filename) => ({ filename })),
    ),
  );
  writeFileSync(join(fake, 'calls'), '');
  if (setup.deleteFails) writeFileSync(join(fake, 'delete-fails'), '');
  if (setup.readyFails) writeFileSync(join(fake, 'ready-fails'), '');
  for (const [name, body] of [
    ['gh', fakeGh],
    ['curl', '#!/usr/bin/env bash\necho "curl $*" >> "$FAKE/calls"\n'],
  ]) {
    writeFileSync(join(fake, name), body);
    chmodSync(join(fake, name), 0o755);
  }

  const result = spawnSync('bash', [script, '7'], {
    encoding: 'utf8',
    env: {
      PATH: `${fake}:${process.env.PATH}`,
      FAKE: fake,
      GITHUB_REPOSITORY: repo,
      WEBHOOK_URL: 'https://hook.example/review',
      WEBHOOK_AUTH: 'secret',
      MODE: setup.mode ?? 'label',
      RUN_SHA: setup.runSha ?? '',
      WAIT_SECONDS: String(setup.waitSeconds ?? 0),
      POLL_SECONDS: '0',
    },
  });
  const calls = readFileSync(join(fake, 'calls'), 'utf8')
    .split('\n')
    .filter(Boolean);
  const writes = calls.filter(
    (call) =>
      call.startsWith('curl') ||
      call.startsWith('gh pr ready') ||
      call.includes('-X DELETE') ||
      call.includes('labels[]=') ||
      call.includes('/comments'),
  );
  const checkReads = calls.filter((call) =>
    call.includes('/check-runs'),
  ).length;
  return {
    status: result.status,
    out: result.stdout + result.stderr,
    writes,
    checkReads,
  };
}

const handOff = [
  `gh api -X DELETE repos/${repo}/issues/7/labels/ready-when-green`,
  `gh pr ready 7 --repo ${repo}`,
  `gh api repos/${repo}/issues/7/labels -f labels[]=needs-review`,
  expect.stringMatching(/^curl .*hook\.example\/review/),
];

describe('ready-when-green.sh, label mode', () => {
  it('does nothing without the label', () => {
    const { status, out, writes } = run({ labels: [] });
    expect(status).toBe(0);
    expect(out).toContain('No ready-when-green label');
    expect(writes).toEqual([]);
  });

  it('hands off once every check passed', () => {
    const { status, writes } = run({});
    expect(status).toBe(0);
    expect(writes).toEqual(handOff);
  });

  it('waits while a check is still running', () => {
    const { out, writes } = run({
      checks: [
        green('Lint'),
        { name: 'CI', status: 'in_progress', conclusion: null },
      ],
    });
    expect(out).toContain('1 still running');
    expect(writes).toEqual([]);
  });

  it('leaves the PR alone when a check failed', () => {
    const { out, writes } = run({
      checks: [
        green('Lint'),
        { name: 'Storybook tests', status: 'completed', conclusion: 'failure' },
      ],
    });
    expect(out).toContain('Not green (Storybook tests)');
    expect(writes).toEqual([]);
  });

  it("doesn't count a head with no checks as green", () => {
    const { out, writes } = run({ checks: [] });
    expect(out).toContain('No checks on the head yet');
    expect(writes).toEqual([]);
  });

  it('waits for the run on the current head', () => {
    const { out, writes } = run({ runSha: 'older' });
    expect(out).toContain('waiting for that run');
    expect(writes).toEqual([]);
  });

  it('runs for a finished run on the current head', () => {
    expect(run({ runSha: head }).writes).toEqual(handOff);
  });

  it("ignores its own check and Review ping's, even while they run", () => {
    const running = { status: 'queued', conclusion: null };
    const { writes } = run({
      checks: [
        ...ciGreen,
        { name: 'Ready when green', ...running },
        { name: 'Ping reviewer', ...running },
      ],
    });
    expect(writes).toEqual(handOff);
  });

  it('stops when another run already claimed the hand-off', () => {
    const { status, out, writes } = run({ deleteFails: true });
    expect(status).toBe(0);
    expect(out).toContain('another run is handing this off');
    expect(writes).toEqual([handOff[0]]);
  });

  it("doesn't add needs-review or ping twice", () => {
    const { writes } = run({ labels: ['ready-when-green', 'needs-review'] });
    expect(writes).toEqual(handOff.slice(0, 2));
  });

  it("doesn't mark a PR that's already ready", () => {
    const { writes } = run({ draft: false });
    expect(writes).toEqual([handOff[0], handOff[2], handOff[3]]);
  });

  it('still hands off, then comments and fails, when marking ready fails', () => {
    const { status, writes } = run({ readyFails: true });
    expect(status).toBe(1);
    expect(writes).toEqual([
      ...handOff,
      `gh api repos/${repo}/issues/7/comments -F body=@-`,
    ]);
  });

  it('does nothing on a fork PR', () => {
    const { out, writes } = run({ fork: true });
    expect(out).toContain('from a fork');
    expect(writes).toEqual([]);
  });
});

describe('ready-when-green.sh, required checks', () => {
  const skipped = (name: string): Check => ({
    name,
    status: 'completed',
    conclusion: 'skipped',
  });

  it("doesn't count a head with only skipped checks as green", () => {
    const { out, writes } = run({ checks: [skipped('Sweep')] });
    expect(out).toContain('No checks on the head yet');
    expect(writes).toEqual([]);
  });

  it('waits for a CI job that never ran, and names it', () => {
    const { out, writes } = run({
      checks: ciGreen.filter((check) => check.name !== 'Build site'),
    });
    expect(out).toContain('Waiting for Build site to run');
    expect(writes).toEqual([]);
  });

  it('waits for the A11y report on a UI PR', () => {
    const { out, writes } = run({ files: ['src/App.tsx'] });
    expect(out).toContain('Waiting for A11y report to run');
    expect(writes).toEqual([]);
  });

  it("doesn't count a skipped A11y report as its run", () => {
    const { out, writes } = run({
      files: ['src/App.tsx'],
      checks: [...ciGreen, skipped('A11y report')],
    });
    expect(out).toContain('Waiting for A11y report to run');
    expect(writes).toEqual([]);
  });

  it('hands off a UI PR once its A11y report passed', () => {
    const { writes } = run({
      files: ['src/App.tsx'],
      checks: [...ciGreen, skipped('A11y report'), green('A11y report')],
    });
    expect(writes).toEqual(handOff);
  });

  it("doesn't require the A11y report on a PR that doesn't change UI", () => {
    expect(run({}).writes).toEqual(handOff);
  });
});

describe('ready-when-green.sh, waiting (claude.yml)', () => {
  const running: Check = {
    name: 'CI',
    status: 'in_progress',
    conclusion: null,
  };

  it('waits for running checks to pass, then hands off', () => {
    const { writes, checkReads } = run({
      waitSeconds: 60,
      checksSequence: [[running], [...ciGreen, running]],
    });
    expect(checkReads).toBe(3);
    expect(writes).toEqual(handOff);
  });

  it('waits through a head with no checks yet', () => {
    const { writes, checkReads } = run({
      waitSeconds: 60,
      checksSequence: [[], [running]],
    });
    expect(checkReads).toBe(3);
    expect(writes).toEqual(handOff);
  });

  it('stops at once when a check fails while waiting', () => {
    const { out, writes, checkReads } = run({
      waitSeconds: 60,
      checksSequence: [[running]],
      checks: [{ name: 'CI', status: 'completed', conclusion: 'failure' }],
    });
    expect(checkReads).toBe(2);
    expect(out).toContain('Not green (CI)');
    expect(writes).toEqual([]);
  });

  it('stops when the label goes while waiting (handed off elsewhere)', () => {
    const { out, writes } = run({
      waitSeconds: 60,
      labelsSequence: [['ready-when-green']],
      labels: ['needs-review'],
      checksSequence: [[running]],
    });
    expect(out).toContain('No ready-when-green label');
    expect(writes).toEqual([]);
  });

  it('gives up after WAIT_SECONDS and leaves the label', () => {
    const { status, out, writes } = run({
      waitSeconds: 1,
      checks: [...ciGreen, running],
    });
    expect(status).toBe(0);
    expect(out).toContain('Waiting: the last check to finish');
    expect(writes).toEqual([]);
  });
});

describe('ready-when-green.sh, marked-ready mode', () => {
  it('leaves UI PRs to the A11y Hand off job', () => {
    for (const file of ['src/App.tsx', '.storybook/preview.ts']) {
      const { out, writes } = run({
        mode: 'marked-ready',
        labels: [],
        draft: false,
        files: ['README.md', file],
      });
      expect(out).toContain('changes UI');
      expect(writes).toEqual([]);
    }
  });

  it('hands off a green non-UI PR without the label', () => {
    const { writes } = run({ mode: 'marked-ready', labels: [], draft: false });
    expect(writes).toEqual([handOff[2], handOff[3]]);
  });

  it('adds the label when checks are still running, so CI finishes it', () => {
    const { out, writes } = run({
      mode: 'marked-ready',
      labels: [],
      draft: false,
      checks: [{ name: 'CI', status: 'in_progress', conclusion: null }],
    });
    expect(out).toContain('Added ready-when-green');
    expect(writes).toEqual([
      `gh api repos/${repo}/issues/7/labels -f labels[]=ready-when-green`,
    ]);
  });

  it('adds only the label when there are no checks yet', () => {
    const { writes } = run({
      mode: 'marked-ready',
      labels: [],
      draft: false,
      checks: [],
    });
    expect(writes).toEqual([
      `gh api repos/${repo}/issues/7/labels -f labels[]=ready-when-green`,
    ]);
  });

  it("doesn't add the label twice", () => {
    const { writes } = run({
      mode: 'marked-ready',
      draft: false,
      checks: [{ name: 'CI', status: 'in_progress', conclusion: null }],
    });
    expect(writes).toEqual([]);
  });
});
