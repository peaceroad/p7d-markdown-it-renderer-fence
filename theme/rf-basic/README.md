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

The palette is neutral-first: code backgrounds stay close to monochrome, syntax roles keep high contrast, and `samp` blocks invert the code palette so terminal output remains visually distinct in both light and dark color schemes.

Role directions:

- keyword: red/coral
- string: blue
- number/literal: blue-violet
- title/type: purple/magenta
- variable: amber/brown
- tag: green/teal
- punctuation/meta: neutral

The theme favors practical readability and cross-provider consistency over exact parity with any one editor theme.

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
The below-block line-note label can be localized without changing renderer HTML by overriding `--line-note-label-prefix` and `--line-note-label-suffix`.

## License

MIT, same as the package.
