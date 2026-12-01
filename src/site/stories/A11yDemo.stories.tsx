/* eslint-disable jsx-a11y/img-redundant-alt, jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */
import type { Meta, StoryObj } from '@storybook/react-vite';

/**
 * DEMO ONLY. Never merge. Planted accessibility issues for tuning the A11y
 * report (see tasks/a11y-report.md). Lint rules are disabled above so the
 * scanner and agent are what get tested. Storybook's own a11y test is set to
 * 'todo' so it only warns; 'off' would also skip the A11y scan.
 */
const meta = {
  title: 'Demo/A11y planted issues',
  parameters: { a11y: { test: 'todo' } },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

const photo =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140"><rect width="240" height="140" fill="#3b6"/><circle cx="120" cy="60" r="30" fill="#fde"/><rect x="80" y="95" width="80" height="45" fill="#246"/></svg>',
  );

/** axe should block: no name, low contrast, unlabeled input, focusable aria-hidden. */
export const Blockers: Story = {
  render: () => (
    <div style={{ padding: 24, display: 'grid', gap: 16, maxWidth: 360 }}>
      <button type="button">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" />
        </svg>
      </button>
      <p style={{ color: '#b8b8b8', background: '#ffffff' }}>
        Last updated three days ago
      </p>
      <input type="text" placeholder="Email" />
      <div>
        <button type="button">Hidden but focusable</button>
      </div>
    </div>
  ),
};

/** Should fix, not blocking: heading levels skip. */
export const ShouldFix: Story = {
  render: () => (
    <div style={{ padding: 24 }}>
      <h2>Projects</h2>
      <h4>Design system</h4>
      <p>Tokens, components, and docs.</p>
    </div>
  ),
};

/** Only the agent can catch these: unhelpful alt and link text. */
export const Judgment: Story = {
  render: () => (
    <div style={{ padding: 24, display: 'grid', gap: 12, maxWidth: 360 }}>
      <img src={photo} alt="image" width={240} height={140} />
      <p>
        Read about the design system rebuild <a href="#case-study">here</a>.
      </p>
      <button
        type="button"
        onClick={() => undefined}
        style={{ cursor: 'pointer' }}
      >
        Open menu
      </button>
    </div>
  ),
};
