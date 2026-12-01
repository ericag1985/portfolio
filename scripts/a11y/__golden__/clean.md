<!-- a11y-report -->

## ✅ Accessibility: nothing blocks merge

Commit `e4f5a6b` · 14 stories × light/dark · 3 site pages · [full run](https://github.com/example/repo/actions/runs/1)

|                    | New in this PR | Already on main |
| ------------------ | -------------- | --------------- |
| Blocks merge       | **0** | 0 |
| Should fix         | 0 | 1 |
| Needs a human look | 2 | – |

### 🔵 Needs a human look (2)

**A11Y-4** Elements must meet minimum color contrast ratio thresholds
`Badge / Default` · light · `.ds-badge`
[WCAG 1.4.3 Contrast (Minimum) (AA)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [axe: color-contrast](https://dequeuniversity.com/rules/axe/4.14/color-contrast)

**A11Y-5** Card note text is too light, about 2.8:1
`Card / Hover` · light · `.ds-card__note`
Use --ds-color-text-secondary (4.6:1).
[WCAG 1.4.3 Contrast (Minimum) (AA)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [axe: color-contrast](https://dequeuniversity.com/rules/axe/4.14/color-contrast)

<details><summary>🟢 Fixed in this PR (4)</summary>

- ~~A11Y-1~~ Icon-only button has no name · fixed in `e4f5a6b`
- ~~A11Y-2~~ Elements must meet minimum color contrast ratio thresholds · fixed in `e4f5a6b`
- ~~A11Y-3~~ Landmarks should have a unique role or role/label/title combination · fixed in `e4f5a6b`
- ~~A11Y-6~~ Alt text "image" doesn't describe the photo · fixed in `e4f5a6b`

</details>

<details><summary>Dismissed by the agent (1)</summary>

- A11Y-8 Elements must meet minimum color contrast ratio thresholds · `Hero / Default` · Text sits on a solid dark band, about 12:1; axe saw the image behind it.

</details>

<details><summary>Already on main (1)</summary>

- A11Y-7 Heading levels should only increase by one · `Sidebar / Default`

</details>

<details><summary>Not checked automatically</summary>

- Real VoiceOver / NVDA pass
- Keyboard-only walkthrough, focus order, and focus visibility
- Zoom, reflow, and text spacing
- Plain-language and reading level

</details>

Fix with `@claude fix A11Y-4 A11Y-5`, or fix by hand and push. This comment updates.

<!-- a11y-ids {"next":9,"ids":{"86ffbae3b2fb":"A11Y-1","3f7bacfb832f":"A11Y-2","286a331a119d":"A11Y-3","47cb352b7f03":"A11Y-4","7f2fa0421f79":"A11Y-5","c9910a0f86f1":"A11Y-6","66d159ba2038":"A11Y-7","d8b01b27a870":"A11Y-8"},"open":{"47cb352b7f03":"Elements must meet minimum color contrast ratio thresholds","7f2fa0421f79":"Card note text is too light, about 2.8:1","66d159ba2038":"Heading levels should only increase by one"},"fixed":{"86ffbae3b2fb":{"id":"A11Y-1","summary":"Icon-only button has no name","sha":"e4f5a6b7c8d"},"3f7bacfb832f":{"id":"A11Y-2","summary":"Elements must meet minimum color contrast ratio thresholds","sha":"e4f5a6b7c8d"},"286a331a119d":{"id":"A11Y-3","summary":"Landmarks should have a unique role or role/label/title combination","sha":"e4f5a6b7c8d"},"c9910a0f86f1":{"id":"A11Y-6","summary":"Alt text \"image\" doesn't describe the photo","sha":"e4f5a6b7c8d"}}} -->
