/**
 * Runs scripts/ready-when-green-sweep.sh, and through it the real
 * ready-when-green.sh, against a fake `gh` and `curl` on PATH, as in
 * ready-when-green.test.ts. The fake `gh` serves several PRs: the issues
 * listing honours `state` and `labels` like the real endpoint, and each PR
 * has its own PR and check-run fixtures. Every call is logged, so each test
 * checks which PRs were read and which writes happened.
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const script = join(import.meta.dirname, 'ready-when-green-sweep.sh');
const repo = 'owner/repo';

const fakeGh = `#!/usr/bin/env bash
echo "gh $*" >> "$FAKE/calls"
[ "$1" = pr ] && [ "$2" = ready ] && exit 0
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
query=\${path#*\\?}
param() { tr '&' '\\n' <<<"$query" | sed -n "s/^$1=//p"; }
case "$method $path" in
  "DELETE "*) exit 0 ;;
  "GET repos/${repo}/issues?"*)
    if [ "$(param page)" = 1 ]; then
      out=$(jq --arg state "$(param state)" --arg label "$(param labels)" \\
        '[.[] | select(.state == $state and any(.labels[]; .name == $label))]' \\
        "$FAKE/issues.json")
    else
      out='[]'
    fi ;;
  "GET repos/${repo}/pulls/"*"/files"*) out='[]' ;;
  "GET repos/${repo}/pulls/"*)
    n=\${path##*/}
    [ -f "$FAKE/pr-$n.fails" ] && { echo "HTTP 502: Bad Gateway" >&2; exit 1; }
    out=$(cat "$FAKE/pr-$n.json") ;;
  "GET repos/${repo}/commits/"*)
    sha=\${path#repos/${repo}/commits/}; sha=\${sha%%/*}
    out=$(cat "$FAKE/checks-$sha.json") ;;
  *) cat > /dev/null; exit 0 ;;
esac
if [ -n "$jq_expr" ]; then jq -r "$jq_expr" <<<"$out"; else echo "$out"; fi
`;

type Check = { name: string; status: string; conclusion: string | null };

type Item = {
  number: number;
  /** Defaults to open. */
  state?: 'open' | 'closed';
  /** Defaults to ['ready-when-green']. */
  labels?: string[];
  /** An issue, not a PR. */
  issue?: boolean;
  /** Defaults to every check passed. */
  checks?: Check[];
  /** Reading the PR fails, so its hand-off run fails. */
  fails?: boolean;
};

const green = (name: string): Check => ({
  name,
  status: 'completed',
  conclusion: 'success',
});
const running: Check = { name: 'CI', status: 'in_progress', conclusion: null };
/** CI's jobs, which ready-when-green.sh requires to have run. */
const ciGreen: Check[] = [
  'Lint',
  'Unit tests',
  'Build site',
  'Build Storybook',
  'Storybook tests',
].map((name) => green(name));

function sweep(items: Item[]) {
  const fake = mkdtempSync(join(tmpdir(), 'ready-when-green-sweep-'));
  const labelsOf = (item: Item) =>
    (item.labels ?? ['ready-when-green']).map((name) => ({ name }));
  writeFileSync(
    join(fake, 'issues.json'),
    JSON.stringify(
      items.map((item) => ({
        number: item.number,
        state: item.state ?? 'open',
        labels: labelsOf(item),
        ...(item.issue ? {} : { pull_request: { url: 'x' } }),
      })),
    ),
  );
  for (const item of items) {
    const sha = `sha${item.number}`;
    writeFileSync(
      join(fake, `pr-${item.number}.json`),
      JSON.stringify({
        draft: true,
        head: { sha, repo: { full_name: repo } },
        labels: labelsOf(item),
      }),
    );
    writeFileSync(
      join(fake, `checks-${sha}.json`),
      JSON.stringify({
        check_runs: item.checks ?? ciGreen,
      }),
    );
    if (item.fails) writeFileSync(join(fake, `pr-${item.number}.fails`), '');
  }
  writeFileSync(join(fake, 'calls'), '');
  for (const [name, body] of [
    ['gh', fakeGh],
    ['curl', '#!/usr/bin/env bash\necho "curl $*" >> "$FAKE/calls"\n'],
  ]) {
    writeFileSync(join(fake, name), body);
    chmodSync(join(fake, name), 0o755);
  }

  const result = spawnSync('bash', [script], {
    encoding: 'utf8',
    env: {
      PATH: `${fake}:${process.env.PATH}`,
      FAKE: fake,
      GITHUB_REPOSITORY: repo,
      WEBHOOK_URL: 'https://hook.example/review',
      WEBHOOK_AUTH: 'secret',
      // Set by a caller's environment; the sweep must override them.
      MODE: 'marked-ready',
      RUN_SHA: 'stale',
      WAIT_SECONDS: '600',
    },
  });
  const calls = readFileSync(join(fake, 'calls'), 'utf8')
    .split('\n')
    .filter(Boolean);
  const prReads = calls
    .map((call) => /^gh api repos\/owner\/repo\/pulls\/(\d+)$/.exec(call)?.[1])
    .filter(Boolean)
    .map(Number);
  const writes = calls.filter(
    (call) =>
      call.startsWith('curl') ||
      call.startsWith('gh pr ready') ||
      call.includes('-X DELETE') ||
      call.includes('labels[]=') ||
      call.includes('/comments'),
  );
  const summary = result.stdout
    .split('\n')
    .filter((line) => line.startsWith('PR #') || line.startsWith('Nothing'));
  return {
    status: result.status,
    out: result.stdout,
    summary,
    prReads,
    writes,
  };
}

const handOff = (n: number) => [
  `gh api -X DELETE repos/${repo}/issues/${n}/labels/ready-when-green`,
  `gh pr ready ${n} --repo ${repo}`,
  `gh api repos/${repo}/issues/${n}/labels -f labels[]=needs-review`,
  expect.stringMatching(/^curl .*hook\.example\/review/),
];

describe('ready-when-green-sweep.sh', () => {
  it('does nothing when no PR is labeled', () => {
    const { status, summary, prReads, writes } = sweep([
      { number: 3, labels: ['needs-review'] },
    ]);
    expect(status).toBe(0);
    expect(summary).toEqual([
      'Nothing to sweep: no open PR has ready-when-green.',
    ]);
    expect(prReads).toEqual([]);
    expect(writes).toEqual([]);
  });

  it('sweeps only open, labeled PRs', () => {
    const { prReads, writes } = sweep([
      { number: 1 },
      { number: 2, state: 'closed' },
      { number: 3, labels: ['needs-review'] },
      { number: 4, issue: true },
      { number: 5, labels: ['a11y-blocked', 'ready-when-green'] },
    ]);
    expect(prReads).toEqual([1, 5]);
    expect(writes).toEqual([...handOff(1), ...handOff(5)]);
  });

  it('hands off a green PR and leaves a pending one alone', () => {
    const { status, summary, writes } = sweep([
      { number: 1, checks: [...ciGreen, running] },
      { number: 2 },
    ]);
    expect(status).toBe(0);
    expect(summary).toEqual([
      'PR #1: left as it is: Waiting: the last check to finish will run this again.',
      'PR #2: handed off to review.',
    ]);
    expect(writes).toEqual(handOff(2));
  });

  it('leaves a PR whose CI never ran alone', () => {
    const { summary, writes } = sweep([{ number: 1, checks: [] }]);
    expect(summary).toEqual([
      'PR #1: left as it is: No checks on the head yet; the first check to finish will run this again.',
    ]);
    expect(writes).toEqual([]);
  });

  it('leaves a PR with a required check missing alone', () => {
    const { summary, writes } = sweep([
      { number: 1, checks: ciGreen.slice(1) },
    ]);
    expect(summary).toEqual([
      'PR #1: left as it is: Waiting for Lint to run; the next check to finish will run this again.',
    ]);
    expect(writes).toEqual([]);
  });

  it('leaves a PR with a failed check alone', () => {
    const { summary, writes } = sweep([
      {
        number: 1,
        checks: [{ name: 'CI', status: 'completed', conclusion: 'failure' }],
      },
    ]);
    expect(summary).toEqual([
      'PR #1: left as it is: Not green (CI); the PR stays as it is.',
    ]);
    expect(writes).toEqual([]);
  });

  it('keeps going after one PR fails, then ends red', () => {
    const { status, out, summary, writes } = sweep([
      { number: 1 },
      { number: 2, fails: true },
      { number: 3 },
    ]);
    expect(status).toBe(1);
    expect(summary).toEqual([
      'PR #1: handed off to review.',
      'PR #2: failed (exit 1): HTTP 502: Bad Gateway',
      'PR #3: handed off to review.',
    ]);
    expect(out).toContain('::error::1 of 3 PRs failed');
    expect(writes).toEqual([...handOff(1), ...handOff(3)]);
  });
});
