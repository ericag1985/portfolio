import type { Meta, StoryObj } from '@storybook/react-vite';

/**
 * DEMO ONLY. Never merge. The accessible counterpart to the planted-issues
 * demo: the same kinds of content, done right, so the A11y report shows its
 * all-clear state. Colors come from the theme, so both themes pass contrast.
 */
const meta = {
  title: 'Demo/A11y all clear',
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

const photo =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140"><rect width="240" height="140" fill="#3b6"/><circle cx="120" cy="60" r="30" fill="#fde"/><rect x="80" y="95" width="80" height="45" fill="#246"/></svg>',
  );

/** Named controls, a labeled field, and nothing hidden that can take focus. */
export const Controls: Story = {
  render: () => (
    <div style={{ padding: 24, display: 'grid', gap: 16, maxWidth: 360 }}>
      <button type="button" aria-label="Close">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" />
        </svg>
      </button>
      <p>Last updated three days ago</p>
      <div style={{ display: 'grid', gap: 4 }}>
        <label htmlFor="demo-email">Email</label>
        <input
          id="demo-email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
        />
      </div>
      <button type="button">Save</button>
    </div>
  ),
};

/** Headings go one level at a time. */
export const Headings: Story = {
  render: () => (
    <div style={{ padding: 24 }}>
      <h2>Projects</h2>
      <h3>Design system</h3>
      <p>Tokens, components, and docs.</p>
    </div>
  ),
};

/** Alt text describes the image, the link names its destination, and the menu is a real button. */
export const Content: Story = {
  render: () => (
    <div style={{ padding: 24, display: 'grid', gap: 12, maxWidth: 360 }}>
      <img
        src={photo}
        alt="Simple illustration of a person standing in a green field"
        width={240}
        height={140}
      />
      <p>
        <a href="#case-study">Read the design system rebuild case study</a>
      </p>
      <button type="button" onClick={() => undefined}>
        Open menu
      </button>
    </div>
  ),
};
