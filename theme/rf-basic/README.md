# rf-basic Theme

`rf-basic` is the optional first-party color preset for `@peaceroad/markdown-it-renderer-fence`.
It is a mode/provider-aware theme package: import only the CSS and JavaScript helper that matches the renderer mode you actually run.

## Markup mode

Shiki markup mode uses the JavaScript Shiki theme object plus the shared block styling:

```js
import { rfBasicShikiTheme } from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'
```

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic/markup/shiki.css";
```

highlight.js markup mode uses the same base plus highlight.js class rules:

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic/markup/highlightjs.css";
```

## Custom Highlight API mode

Shiki API mode has two distinct profiles. The recommended CSS-managed role profile uses the dedicated helper and `::highlight(hl-shiki-role-*)` CSS:

```js
import { createRfBasicShikiRoleCustomHighlightOptions } from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'

const customHighlight = createRfBasicShikiRoleCustomHighlightOptions({ highlighter })
```

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic/api/shiki.css";
```

The generic `createRfBasicShikiCustomHighlightOptions()` helper keeps its `semantic` + embedded `scopeStyles` defaults for callers that want provider-owned payload styles. That profile needs `base.css` to define the `--rf-*` variables, but it does not depend on the role-only `api/shiki.css` selectors.

highlight.js API mode uses the highlight.js provider helper and API scope CSS:

```js
import { createRfBasicHighlightjsCustomHighlightOptions } from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'
```

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic/api/highlightjs.css";
```

Both the full result and standard highlight.js HTML retain compound scope names in API mode. The preset colors class declarations, inherited classes and function names with `--rf-syntax-title`. It treats regular expressions and inline code as strings, groups attribute and ID selectors with class selectors, and keeps Markdown emphasis text and embedded-language containers neutral.

See [highlight.js provider notes](../../docs/custom-highlight-styling-guide.md#8-highlightjs-provider-notes) if you maintain custom `::highlight()` rules.

## Complete preset

For demos or pages that intentionally compare providers, the complete color preset is available:

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic.css";
```

It imports base layout, line-number/line-notes layout, Shiki role-mode API scopes, highlight.js API scopes, Shiki markup correction, and highlight.js markup classes.

The base palette follows `prefers-color-scheme`, but applies the CSS `color-scheme` hint only to each `pre` surface. Importing the theme does not change UA colors for the whole document. Sites with an explicit theme can override `--rf-code-color-scheme` and `--rf-samp-color-scheme` together with the palette variables.

## Line feature customization

The renderer owns line-number markup, counter values, skip/set behavior, and line wrappers. The structural CSS owns presentation, so an application theme can change the layout without changing renderer options:

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic.css";

.docs-theme {
  --line-number-width: 3ch;
  --line-number-gap: 0.75ch;
  --line-number-rule-gap: 0.5ch;
  --line-number-color: oklch(48% 0.03 250);
  --line-number-rule-color: oklch(82% 0.02 250);
}
```

The variables are inherited, so they can be set globally or on a container that owns the rendered Markdown. The preset gives `samp` an inverted terminal palette on `pre:has(> samp)`; override the same variables on that `pre` selector as well when terminal line numbers need a different application-specific treatment.

## Color design

Code uses a neutral background and a line height of 1.55. Keywords use red or coral, strings use blue, and numbers and literals share indigo. Types use violet and function names use magenta. Amber variables and attributes stand apart from green tags and blue string values. Comments use a muted blue-gray.

On screen, `samp` inverts the code palette. The terminal remaps `--rf-code-fg` and `--rf-code-bg` locally so plain text, Shiki inline styles and API ranges use the same surface. Set `--rf-samp-fg` and `--rf-samp-bg` when customizing that surface. Printing uses the light code palette for both elements.

By default, `em-lines` and `comment-mark` leave the block background visible. Markup and hybrid API output share a 2px rule in the leading margin. Set `--rf-line-emphasis-color` on the code or sample element to change its color.

The rule uses `.pre-lines-emphasis` and works with any `scopePrefix`. Earlier API HTML needs to be regenerated to include this wrapper. The `hl-pre-lines-emphasis` range remains available for custom styles. Marked comments use the comment color through `.pre-line-comment` in markup and `::highlight(hl-pre-line-comment)` in API mode. Adjust the latter selector for a custom `scopePrefix`.

Set `--rf-line-emphasis-bg` or `--rf-line-comment-bg` on a container to opt into background colors. Both default to `transparent`.

Run `npm run test:theme:contrast` in the repository to check the built-in OKLCH values against sRGB. Normal text and syntax colors target at least 7:1 on the base surface. A separate OKLab distance check guards against nearly identical colors for selected pairs. Check custom palettes on their actual backgrounds.

## File roles

- `index.css`: complete color preset for demos and mixed-provider pages.
- `base.css`: public base import; it loads shared renderer-fence block/layout CSS plus package-owned line-number and line-notes layout.
- `markup/shiki.css`: Shiki markup correction for `samp` terminal surfaces.
- `markup/highlightjs.css`: highlight.js markup class rules.
- `api/highlightjs.css`: Custom Highlight API rules for highlight.js provider ranges.
- `api/shiki.css`: Custom Highlight API rules for Shiki role-mode ranges.
- `index.js`: Shiki theme object and provider option helpers.

The private `theme/_shared/rf-core.css` file is an internal source file used to avoid
duplicating block/layout CSS across themes. Import this theme's public `base.css` instead.
The theme-neutral structural files are also public as `theme/line-number.css` and `theme/line-notes.css` for consumers that do not want a preset palette.
Line notes use the available block width. At `46rem` and above, the grid uses container queries, row subgrids and typed `attr()` to position notes from `data-*` attributes. Set `--line-note-column-width` to change the column, `--line-note-inline-gap` for the space beside the line and `--line-note-border-color` for its stroke. A per-note `width` caps the text in this column. Smaller blocks and browsers without the necessary CSS use numbered footnotes with return links. Set `--line-note-label-color` to change the marker color.

## License

MIT, same as the package.
