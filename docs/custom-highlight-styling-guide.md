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
- optional render-side theme helpers live at `@peaceroad/markdown-it-renderer-fence/theme/rf-color`; they do not replace browser-side runtime apply.

## 2. Where API-Mode Colors Come From

In API mode, color comes from one of two sources:

1. payload `scopeStyles` (`customHighlight.includeScopeStyles: true`)
2. external `::highlight(...)` CSS (`customHighlight.includeScopeStyles: false`)

The plugin does not auto-load theme CSS files.
Choose one complete stylesheet from `@peaceroad/markdown-it-renderer-fence/theme/` using the filename `rf-color-syu.css`, `rf-color-kohaku.css` or `rf-color-ruri.css`. All three use the same `rf-color` helpers.
Provider-specific split files are also available:
`theme/line-number.css`, `theme/line-notes.css`, `theme/rf-color/base.css`,
`theme/rf-color/api/shiki.css`, `theme/rf-color/api/highlightjs.css`,
`theme/rf-color/markup/shiki.css`, and `theme/rf-color/markup/highlightjs.css`.
The optional JS theme helper uses CSS variable color values so Shiki can emit payload `scopeStyles` like `var(--rf-syntax-keyword)`.
Your page still needs CSS that defines those variables, either by loading the preset CSS or by defining compatible variables in your app.

## 3. Recommended Profiles

### Profile A (recommended for production)

Use CSS-managed role buckets. Both profiles below produce a `customHighlight` value for the [API renderer](../README.md#custom-highlight-api-mode).

```js
import { createHighlighter } from 'shiki'
import {
  createRfColorShikiRoleCustomHighlightOptions,
  rfColorShikiTheme,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'

const highlighter = await createHighlighter({
  themes: [rfColorShikiTheme],
  langs: ['javascript'],
})
const customHighlight = createRfColorShikiRoleCustomHighlightOptions({ highlighter })
```

Why:

- stable scope names (`hl-shiki-role-keyword`, `hl-shiki-role-string`, ...)
- easiest light/dark control with CSS variables and media queries
- smaller payloads

### Profile B (theme-faithful embedded colors)

Use Shiki color scopes with embedded styles:

```js
import { createHighlighter } from 'shiki'
import {
  createRfColorShikiCustomHighlightOptions,
  rfColorShikiTheme,
} from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'

const highlighter = await createHighlighter({
  themes: [rfColorShikiTheme],
  langs: ['javascript'],
})

const customHighlight = createRfColorShikiCustomHighlightOptions({
  highlighter,
  shikiScopeMode: 'color',
  includeScopeStyles: true,
})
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

For large blocks that use the default rf-color text color on spaces, you can omit standalone ASCII spaces and tabs from the highlight ranges.

```js
const customHighlight = createRfColorShikiRoleCustomHighlightOptions({
  highlighter,
  shikiRoleSkipWhitespace: true,
})
```

The option defaults to `false`. It takes effect only with the Shiki provider, `shikiScopeMode: 'role'`, `includeScopeStyles: false` and the built-in classifier. The renderer retains the original text, UTF-16 offsets, mixed tokens, non-breaking spaces and line features. The v1 payload format and browser runtime stay the same.

Omitted spaces inherit the surrounding code style. Leave the option off if you use backgrounds, underlines or other custom styling on `::highlight(hl-shiki-role-text)` that must cover whitespace. An explicit `shikiRoleClassifier` always receives the original tokens.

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
import { observeCustomHighlights } from '@peaceroad/markdown-it-renderer-fence/custom-highlight-runtime'

const lazy = observeCustomHighlights(document, {
  applyOptions: { colorScheme: 'auto', incremental: true },
  watchColorScheme: true,
})
```

With `watchColorScheme: true`, changes to `prefers-color-scheme` trigger reapplication after the first apply. If you supply a custom media query function, the watcher and renderer both prefer `applyOptions.matchMedia` over the observer's `matchMedia` option.

### Updating code in place

Call `applyCustomHighlights(root, { incremental: true })` after updating the DOM and its payloads. Use the same root for each call. The runtime uses a `MutationObserver` on the highlighted code and sample elements to invalidate cached ranges. The observer does not trigger rendering. Without it, the runtime compares the text and the first and last child nodes.

For aggregate and inline JSON scripts, incremental apply retains the script text and parsed data to avoid parsing unchanged JSON on each call. This costs extra memory while the cache is active. The runtime checks script IDs, order and text on every call. If you pass a `payloadMap` directly, it checks the contents of each active payload even when the map is the same object.

Reapply after removing the last block, or call `clearCustomHighlights(root)` when unmounting. Either operation releases the registered names and the cache and disconnects the content observer.

## 6. Theme Option Shapes

`customHighlight.theme` supports:

- `string` (single-theme payload)
- `{ light, dark, default? }` (dual-theme payload with additive `v:1` fields)

Notes:

- With `includeScopeStyles: true`, a pair of themes runs Shiki once per distinct theme name. The payload keeps both variant keys even when the names match.
- With `includeScopeStyles: false`, Shiki tokenizes once with the default theme (`light` unless `default: 'dark'` is set). CSS controls the colors. The payload omits both `scopeStyles` and `variants`.
- payload size can grow (especially in `shikiScopeMode: 'color'`)
- a single CSS-variable Shiki theme can be a simpler alternative when your CSS variables already switch between light/dark values.

## 7. Runtime and CSS Constraints

Use one canonical runtime root per document, normally `document`. Custom highlight names are shared by scope and the browser's `CSS.highlights` registry is document-global, so applying two disjoint roots independently can replace same-named ranges registered by the other root. A subtree root is suitable when it is the only root managed by this runtime in that document.

The runtime and `renderCustomHighlightScopeStyleTag` share a name resolver. Give both the same payloads in the same order. Equal names with equal styles share a registration. Distinct explicit styles receive separate names, with numeric suffixes that avoid existing names. A CSS-managed occurrence keeps the base name. Inspect `data-pre-highlight-applied` for the actual names.

Reapplying replaces the runtime’s rules for the active ranges. Removing the last styled range or calling `clearCustomHighlights` removes the runtime stylesheet. The optional server style tag belongs to the caller. When editing payloads dynamically, omit that static tag or refresh it alongside the data.

`::highlight(...)` reliably supports only a subset of properties.
Custom payload styles can use these properties.

- `color`
- `background-color`
- `text-decoration`
- `text-shadow`

Do not expect full token-span parity for properties like:

- `font-style`
- `font-weight`

Markup and hybrid API mode share the `.pre-lines-emphasis` wrapper. For `em-lines`, the presets shade the code area with `--rf-line-emphasis-bg`. On dark code and terminal surfaces, the shaded lines mix 5% white into the preset foregrounds. Set `--rf-line-emphasis-lift: 0%` to keep the original colors. Fixed provider colors can take precedence. Set `--rf-line-emphasis-number-bg` for `em-style=numbers` or `--rf-line-emphasis-color` for `em-style=rule` on the `code` or `samp` element. [Choose the style](../README.md#line-emphasis) on a fence or in the plugin options. The API still registers `hl-pre-lines-emphasis` for custom styles, so applying a translucent background to both selectors can darken the same text twice.

## 8. highlight.js Provider Notes

With `customHighlight.provider: 'hljs'`, return the full `hljs.highlight(code, { language })` result when available. The standard `.value` HTML string and `{ value }` also work. Preserve the supplied code exactly. Calling `trimStart()` can move every range. If the provider cannot recover matching text it follows `fallbackOn` and `fallback`.

The `rf-color` helper selects CSS-managed scopes. The preset's [highlight.js CSS](../theme/rf-color/api/highlightjs.css) covers the default `hl-hljs-` prefix. For custom CSS, list the compound names you intend to color. A generic `::highlight(hl-hljs-title)` rule only matches that exact name.

```css
::highlight(hl-hljs-title),
::highlight(hl-hljs-title-function),
::highlight(hl-hljs-title-function-invoke),
::highlight(hl-hljs-title-class),
::highlight(hl-hljs-title-class-inherited) {
  color: var(--rf-syntax-title);
}
```

When upgrading an HTML-based API callback, update the preset or custom rules together with the generated payloads. Standard compound classes now retain their detailed names, just like the full result. Normal markup still uses highlight.js class selectors.

## 9. Preset Theme

Choose one of the three color presets for CSS-managed API highlights. All three support the same scope names. Both monochrome presets use Markup. Choose `rf-monochrome.css` for one ink or `rf-monochrome-usuzumi.css` to soften comments on screen.

### Stylesheets

- `@peaceroad/markdown-it-renderer-fence/theme/rf-color-syu.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-color-kohaku.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-color-ruri.css`
- `@peaceroad/markdown-it-renderer-fence/theme/line-number.css`
- `@peaceroad/markdown-it-renderer-fence/theme/line-notes.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-color/base.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-color/api/shiki.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-color/api/highlightjs.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-color/markup/shiki.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-color/markup/highlightjs.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome-usuzumi.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/base.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/markup/highlightjs.css`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/markup/shiki.css`

### JavaScript imports

- `@peaceroad/markdown-it-renderer-fence/theme/rf-color`
- `@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome`

The three color presets share these exports from `theme/rf-color`.

- `rfColorShikiTheme`: a Shiki theme object that uses `--rf-*` CSS variables.
- `createRfColorShikiCustomHighlightOptions(...)`: a small Shiki provider option helper.
- `createRfColorShikiRoleCustomHighlightOptions(...)`: the recommended CSS-managed role profile (`role` + no payload scope styles).
- `createRfColorHighlightjsCustomHighlightOptions(...)`: a small highlight.js provider option helper.
- role maps used by repository examples to keep Shiki, highlight.js, and `::highlight(...)` CSS aligned.

See the [color guide](../theme/rf-color/README.md) and [monochrome guide](../theme/rf-monochrome/README.md) for the design and file roles. For Shiki monochrome output, register `rfMonochromeShikiTheme` from `theme/rf-monochrome`. It uses weight and italic cues that `::highlight(...)` cannot apply.

The repository keeps `example/theme.css` only as a tiny local wrapper around the distributed preset CSS.

The presets scope `color-scheme` to code, terminal and wide note surfaces. Override `--rf-code-color-scheme` or `--rf-samp-color-scheme` when a site uses an explicit scheme that differs from `prefers-color-scheme`.

For production:

- Markup mode: use this preset, the CSS theme from your highlighter, or your design system.
- API mode with `includeScopeStyles: true`: provider style data may be emitted in payloads.
- API mode with `includeScopeStyles: false`: use this preset or define your own `::highlight(...)` rules.
