<!-- a11y-report -->

## ❌ Accessibility: 2 new issues block merge

Commit `a1b2c3d` · 14 stories × light/dark · 3 site pages · [full run](https://github.com/example/repo/actions/runs/1)

|                    | New in this PR | Already on main |
| ------------------ | -------------- | --------------- |
| Blocks merge       | **2** | 0 |
| Should fix         | 1 | 1 |
| Needs a human look | 3 | – |

### 🔴 Fix before merge (2)

**A11Y-1** Icon-only button has no name · critical
`Button / IconOnly` · light + dark · `button.ds-btn--icon`
Screen readers say only "button". Add an `aria-label`.
[WCAG 4.1.2 Name, Role, Value (A)](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html) · [axe: button-name](https://dequeuniversity.com/rules/axe/4.14/button-name)

**A11Y-2** Elements must meet minimum color contrast ratio thresholds · serious
`Card / Muted` · dark · `.ds-card__meta`
[WCAG 1.4.3 Contrast (Minimum) (AA)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [axe: color-contrast](https://dequeuniversity.com/rules/axe/4.14/color-contrast)

---

### 🟡 Should fix (1)

**A11Y-3** Landmarks should have a unique role or role/label/title combination · moderate
`Portfolio` page · light · `nav`
Best practice, no WCAG criterion · [axe: landmark-unique](https://dequeuniversity.com/rules/axe/4.14/landmark-unique)

---

### 🔵 Needs a human look (3)

**A11Y-4** Elements must meet minimum color contrast ratio thresholds
`Badge / Default` · light · `.ds-badge`
[WCAG 1.4.3 Contrast (Minimum) (AA)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [axe: color-contrast](https://dequeuniversity.com/rules/axe/4.14/color-contrast)

**A11Y-5** Card note link only differs from text by color
`Card / Hover` · light · `.ds-card__note a`
Underline the link.
[WCAG 1.4.1 Use of Color (A)](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) · [axe: link-in-text-block](https://dequeuniversity.com/rules/axe/4.14/link-in-text-block)

**A11Y-6** Alt text "image" doesn't describe the photo
`Portfolio` page · `img.hero` · agent
Describe what the photo shows, e.g. who and where.
[WCAG 1.1.1 Non-text Content (A)](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html)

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

Fix with `@claude fix A11Y-1 A11Y-2`, or fix by hand and push. This comment updates.

<!-- a11y-ids {"next":9,"ids":{"86ffbae3b2fb":"A11Y-1","3f7bacfb832f":"A11Y-2","286a331a119d":"A11Y-3","47cb352b7f03":"A11Y-4","cd7d37ebdff6":"A11Y-5","c9910a0f86f1":"A11Y-6","66d159ba2038":"A11Y-7","d8b01b27a870":"A11Y-8"},"open":{"86ffbae3b2fb":"Icon-only button has no name","3f7bacfb832f":"Elements must meet minimum color contrast ratio thresholds","286a331a119d":"Landmarks should have a unique role or role/label/title combination","47cb352b7f03":"Elements must meet minimum color contrast ratio thresholds","cd7d37ebdff6":"Card note link only differs from text by color","c9910a0f86f1":"Alt text \"image\" doesn't describe the photo","66d159ba2038":"Heading levels should only increase by one"},"fixed":{},"lastAgent":{"findings":[{"rule":"alt-meaningful","where":{"kind":"page","name":"Portfolio"},"selector":"img.hero","summary":"Alt text \"image\" doesn't describe the photo","fixHint":"Describe what the photo shows, e.g. who and where.","wcag":["1.1.1"],"fix":"needs-input"}],"incomplete":{"cd7d37ebdff6":{"verdict":"confirm","reason":"The link is the same color as the text, with no underline.","summary":"Card note link only differs from text by color","fixHint":"Underline the link."},"d8b01b27a870":{"verdict":"dismiss","reason":"Text sits on a solid dark band, about 12:1; axe saw the image behind it."}},"notes":{"86ffbae3b2fb":{"summary":"Icon-only button has no name","fixHint":"Screen readers say only \"button\". Add an `aria-label`."}}}} -->
