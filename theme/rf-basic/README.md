# rf-basic Theme

`rf-basic` is the default color preset for `@peaceroad/markdown-it-renderer-fence`.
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

Shiki API mode uses the provider helper and `::highlight(hl-shiki-role-*)` CSS:

```js
import { createRfBasicShikiCustomHighlightOptions } from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'
```

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-basic/api/shiki.css";
```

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

It imports base layout, Shiki API scopes, highlight.js API scopes, and highlight.js markup classes.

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
- `base.css`: public base import; it loads shared renderer-fence block/layout CSS.
- `markup/shiki.css`: Shiki markup correction for `samp` terminal surfaces.
- `markup/highlightjs.css`: highlight.js markup class rules.
- `api/highlightjs.css`: Custom Highlight API rules for highlight.js provider ranges.
- `api/shiki.css`: Custom Highlight API rules for Shiki role-mode ranges.
- `index.js`: Shiki theme object and provider option helpers.

The private `theme/_shared/rf-core.css` file is an internal source file used to avoid
duplicating block/layout CSS across themes. Import this theme's public `base.css` instead.

## License

MIT, same as the package.
