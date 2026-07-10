# Custom Highlight Styling Guide

This guide explains practical styling choices for `highlightRenderer: 'api'`.
For broader mode selection, provider responsibility boundaries, role-mode policy, and theme design,
see [Code Highlighting Design](code-highlighting-design.md).
For the documentation map, see [Documentation](README.md).

## 1. Choose Your Mode First

- Most users should stay on `markup` mode.
- Use API mode only when you need browser runtime ranges (`CSS.highlights`) and custom runtime control.

Runtime note:

- API mode requires browser-side apply (`applyCustomHighlights` or `observeCustomHighlights`).
- `test/custom-highlight/pre-highlight.js` is a demo helper, not the package runtime API contract.
- runtime-only import path is `@peaceroad/markdown-it-renderer-fence/custom-highlight-runtime`.
- markdown-it render itself does not emit runtime JS files; CLI/static generators should output a small runtime bridge asset separately.
- optional render-side theme helpers live at `@peaceroad/markdown-it-renderer-fence/theme/rf-basic`; they do not replace browser-side runtime apply.

## 2. Where API-Mode Colors Come From

In API mode, color comes from one of two sources:

1. payload `scopeStyles` (`customHighlight.includeScopeStyles: true`)
2. external `::highlight(...)` CSS (`customHighlight.includeScopeStyles: false`)

The plugin does not auto-load theme CSS files.
The complete optional preset theme CSS is exported as `@peaceroad/markdown-it-renderer-fence/theme/rf-basic.css`.
Provider-specific split files are also available:
`theme/line-number.css`, `theme/line-notes.css`, `theme/rf-basic/base.css`,
`theme/rf-basic/api/shiki.css`, `theme/rf-basic/api/highlightjs.css`,
`theme/rf-basic/markup/shiki.css`, and `theme/rf-basic/markup/highlightjs.css`.
The optional JS theme helper uses CSS variable color values so Shiki can emit payload `scopeStyles` like `var(--rf-syntax-keyword)`.
Your page still needs CSS that defines those variables, either by loading the preset CSS or by defining compatible variables in your app.

## 3. Recommended Profiles

### Profile A (recommended for production)

Use CSS-managed role buckets:

```js
import { createRfBasicShikiRoleCustomHighlightOptions } from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'

customHighlight: createRfBasicShikiRoleCustomHighlightOptions({ highlighter })
```

Why:

- stable scope names (`hl-shiki-role-keyword`, `hl-shiki-role-string`, ...)
- easiest light/dark control with CSS variables and media queries
- smaller payloads

### Profile B (theme-faithful embedded colors)

Use Shiki color scopes with embedded styles:

```js
import {
  createRfBasicShikiCustomHighlightOptions,
  rfBasicShikiTheme,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-basic'

const highlighter = await createHighlighter({
  themes: [rfBasicShikiTheme],
  langs: ['javascript'],
})

customHighlight: {
  ...createRfBasicShikiCustomHighlightOptions({
    highlighter,
    shikiScopeMode: 'color',
    includeScopeStyles: true,
  }),
}
```

Use this only when you need self-contained per-theme styles in payloads.
If the Shiki theme uses CSS variables, the payload stays small and can follow light/dark CSS variables without a second Shiki tokenization pass.

## 4. Shiki Scope Modes

### `shikiScopeMode: 'color'`

- scope name is color-derived
- closest to selected Shiki theme output
- less maintainable for long-term CSS governance

### `shikiScopeMode: 'semantic'`

- scope name is TextMate-like semantic scope
- useful for analysis and fine-grained mapping
- usually more complex than needed for site-wide design tokens

### `shikiScopeMode: 'role'`

- scope name is plugin bucket name
- best for long-term CSS-managed theming

## 5. Light/Dark Behavior (Important)

### Initial apply

- `applyCustomHighlights(root, { colorScheme: 'auto' })` resolves current scheme at apply time.

### After page is already open and OS/browser theme changes

- `applyCustomHighlights(...)` does not automatically rerun by itself.
- You need either:
  1. explicit re-apply call, or
  2. observer with color-scheme watch.

Example with automatic watch:

```js
const lazy = observeCustomHighlights(document, {
  applyOptions: { colorScheme: 'auto', incremental: true },
  watchColorScheme: true,
})
```

With `watchColorScheme: true`, after the first apply, `prefers-color-scheme` changes trigger re-apply.

## 6. Theme Option Shapes

`customHighlight.theme` supports:

- `string` (single-theme payload)
- `{ light, dark, default? }` (dual-theme payload with additive `v:1` fields)

Notes:

- object form runs Shiki tokenization twice (`light` + `dark`)
- payload size can grow (especially in `shikiScopeMode: 'color'`)
- a single CSS-variable Shiki theme can be a simpler alternative when your CSS variables already switch between light/dark values.

## 7. Runtime and CSS Constraints

Use one canonical runtime root per document, normally `document`. Custom highlight names are shared by scope and the browser's `CSS.highlights` registry is document-global, so applying two disjoint roots independently can replace same-named ranges registered by the other root. A subtree root is suitable when it is the only root managed by this runtime in that document.

`::highlight(...)` reliably supports only a subset of properties.
This plugin emits/uses:

- `color`
- `background-color`
- `text-decoration`
- `text-shadow`

Do not expect full token-span parity for properties like:

- `font-style`
- `font-weight`

## 8. highlight.js Provider Notes

For `customHighlight.provider: 'hljs'`:

- scope names are hljs-derived (`hl-hljs-*`)
- `scopeStyles` is typically not emitted
- external `::highlight(...)` CSS is the standard approach

For normal markup highlighting with highlight.js, continue using highlight.js theme CSS.

## 9. Preset Theme

This package ships an optional preset theme. It is not auto-loaded, but it is a maintained package artifact rather than an example-only file.

CSS:

- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic.css`
- `@peaceroad/markdown-it-renderer-fence/theme/line-number.css`
- `@peaceroad/markdown-it-renderer-fence/theme/line-notes.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic/base.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic/api/shiki.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic/api/highlightjs.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic/markup/shiki.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic/markup/highlightjs.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/markup/highlightjs.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/markup/shiki.css`

JS helper:

- `@peaceroad/markdown-it-renderer-fence/theme/rf-basic`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome`

The JS helper provides:

- `rfBasicShikiTheme`: a Shiki theme object that uses `--rf-*` CSS variables.
- `createRfBasicShikiCustomHighlightOptions(...)`: a small Shiki provider option helper.
- `createRfBasicShikiRoleCustomHighlightOptions(...)`: the recommended CSS-managed role profile (`role` + no payload scope styles).
- `createRfBasicHighlightjsCustomHighlightOptions(...)`: a small highlight.js provider option helper.
- role maps used by repository examples to keep Shiki, highlight.js, and `::highlight(...)` CSS aligned.

See `theme/rf-basic/README.md` and `theme/rf-monochrome/README.md` for the color design and file roles.

Note: `rf-monochrome.css` is a markup-mode theme. It uses the shared code surface plus bold/italic instead of
syntax colors, so it is useful for print or one-color output. It is not a Custom Highlight API theme because
`::highlight(...)` cannot apply `font-weight` or `font-style`.

The repository keeps `example/theme.css` only as a tiny local wrapper around the distributed preset CSS.

The preset sets `color-scheme` only on themed `pre` surfaces. It does not opt the whole document into light/dark UA colors. Override `--rf-code-color-scheme` or `--rf-samp-color-scheme` when a site uses an explicit scheme that differs from `prefers-color-scheme`.

For production:

- Markup mode: use this preset, the CSS theme from your highlighter, or your design system.
- API mode with `includeScopeStyles: true`: provider style data may be emitted in payloads.
- API mode with `includeScopeStyles: false`: use this preset or define your own `::highlight(...)` rules.
