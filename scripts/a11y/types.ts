export type Theme = 'light' | 'dark';

export type Impact = 'critical' | 'serious' | 'moderate' | 'minor';

export type Where = {
  kind: 'story' | 'page' | 'file';
  name: string;
};

/** A WCAG success criterion, linked to W3C's Understanding page. */
export type Criterion = {
  sc: string;
  name: string;
  level: 'A' | 'AA' | 'AAA';
  url: string;
};

/**
 * What a future auto-fixer may do with a finding. Recorded only; nothing
 * acts on it yet.
 */
export type FixKind = 'auto' | 'needs-input' | 'judgment';

/** One axe result for one rule on one story or page, in one theme. */
export type RawFinding = {
  key: string;
  source: 'axe';
  /** `violation` fails a rule; `incomplete` is axe asking for a human look. */
  result: 'violation' | 'incomplete';
  rule: string;
  ruleUrl: string;
  help: string;
  tags: string[];
  impact: Impact;
  where: Where;
  theme: Theme;
  selectors: string[];
};

export type ScanTarget = Where & {
  /** Storybook id, for stories. */
  id?: string;
  /** Source file the story comes from, so the agent can match the diff. */
  importPath?: string;
  /** Snapshot file stem under the artifacts dir, when artifacts were written. */
  snapshot?: string;
};

export type ScanResult = {
  meta: {
    sha: string;
    runUrl: string;
    /** Stories scanned. */
    stories: number;
    /** Stories skipped because they set `parameters.a11y.test: 'off'`. */
    skipped?: string[];
    pages: number;
    themes: Theme[];
  };
  targets: ScanTarget[];
  findings: RawFinding[];
};

export type Status = 'new' | 'existing' | 'fixed';

export type Finding = {
  id: string;
  key: string;
  source: 'axe' | 'lint' | 'agent';
  rule: string;
  ruleUrl?: string;
  /** Empty = best practice, no WCAG criterion. */
  wcag: Criterion[];
  impact: Impact | 'review';
  where: Where;
  themes: Theme[];
  selector?: string;
  /** How many more elements fail the same rule in the same place. */
  more: number;
  summary: string;
  fixHint?: string;
  status: Status;
  fix: FixKind;
  /** Set when the agent dismissed an axe "incomplete" item: its reason. */
  dismissed?: string;
};

/** What the review agent writes to `agent.json`. */
export type AgentOutput = {
  findings?: {
    rule: string;
    where: Where;
    selector?: string;
    summary: string;
    fixHint?: string;
    wcag?: string[];
    fix?: FixKind;
  }[];
  /** Plain-language rewrites for tool findings, by key. */
  notes?: Record<string, { summary?: string; fixHint?: string }>;
  /** Overrides for the default `fix` value of tool findings, by key. */
  fix?: Record<string, FixKind>;
  /** A verdict for each axe "incomplete" item, by key. */
  incomplete?: Record<
    string,
    {
      verdict: 'confirm' | 'dismiss';
      reason: string;
      summary?: string;
      fixHint?: string;
      wcag?: string[];
    }
  >;
};

/** ESLint's JSON formatter output, trimmed to what the report reads. */
export type LintFile = {
  filePath: string;
  messages: {
    ruleId: string | null;
    severity: number;
    message: string;
    line: number;
    column: number;
  }[];
};

export type FixLogEntry = { id: string; summary: string; sha: string };

/** State carried from one report comment to the next. */
export type IdState = {
  next: number;
  ids: Record<string, string>;
  /** Keys open (new or existing) in the last report, with their summaries. */
  open: Record<string, string>;
  /** Everything fixed during this PR, by key. */
  fixed: Record<string, FixLogEntry>;
  /**
   * The last agent output seen. Reused when a run has no agent output, so
   * the agent's findings and verdicts aren't lost or logged as fixed.
   */
  lastAgent?: AgentOutput;
};
