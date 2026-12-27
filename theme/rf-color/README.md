# rf-color Theme

Choose one of three color themes for `@peaceroad/markdown-it-renderer-fence`. Each complete stylesheet supports Shiki and highlight.js in Markup and Custom Highlight API modes. The JavaScript import path and Shiki theme name are always `rf-color`.

- [朱 (syu)](../rf-color-syu.css) pairs vermilion keywords with ochre numbers.
- [琥珀 (kohaku)](../rf-color-kohaku.css) pairs amber keywords with berry-colored numbers.
- [瑠璃 (ruri)](../rf-color-ruri.css) pairs lapis blue keywords with burnt orange numbers and red-violet function names.

See [the same code in all three palettes](../../example/palettes.html). For a complete setup, choose the CSS filename once.

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color-syu.css";
```

For a smaller provider-specific setup, use the split imports below. The base includes the same palettes and defaults to syu.

## Markup mode

Shiki markup mode uses the JavaScript Shiki theme object plus the shared block styling:

```js
import { rfColorShikiTheme } from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'
```

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color/markup/shiki.css";
```

highlight.js markup mode uses the same base plus highlight.js class rules:

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color/markup/highlightjs.css";
```

## Custom Highlight API mode

Shiki API mode has two distinct profiles. The recommended CSS-managed role profile uses the dedicated helper and `::highlight(hl-shiki-role-*)` CSS:

```js
import { createRfColorShikiRoleCustomHighlightOptions } from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'

const customHighlight = createRfColorShikiRoleCustomHighlightOptions({ highlighter })
```

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color/api/shiki.css";
```

The generic `createRfColorShikiCustomHighlightOptions()` helper keeps its `semantic` + embedded `scopeStyles` defaults for callers that want provider-owned payload styles. That profile needs `base.css` to define the `--rf-*` variables, but it does not depend on the role-only `api/shiki.css` selectors.

highlight.js API mode uses the highlight.js provider helper and API scope CSS:

```js
import { createRfColorHighlightjsCustomHighlightOptions } from '@peaceroad/markdown-it-renderer-fence/theme/rf-color'
```

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color/api/highlightjs.css";
```

Both the full result and standard highlight.js HTML retain compound scope names in API mode. The preset colors class declarations, inherited classes and function names with `--rf-syntax-title`. It treats regular expressions and inline code as strings, groups attribute and ID selectors with class selectors, and keeps Markdown emphasis text and embedded-language containers neutral.

In both modes, highlight.js `built_in` names share the violet `--rf-syntax-type` color. This keeps keywords like `return` distinct from `sum` in Python and `len` in Go. The grammar assigns both `int` and `print` to `built_in` in Python. The preset preserves that classification and the original API scope names.

See [highlight.js provider notes](../../docs/custom-highlight-styling-guide.md#8-highlightjs-provider-notes) if you maintain custom `::highlight()` rules.

## Appearance

The base palette follows `prefers-color-scheme`, but applies the CSS `color-scheme` hint only to each `pre` surface. Importing the theme does not change UA colors for the whole document. Sites with an explicit theme can override `--rf-code-color-scheme` and `--rf-samp-color-scheme` together with the palette variables.

## Line feature customization

The renderer owns line-number markup, counter values, skip/set behavior, and line wrappers. The structural CSS owns presentation, so an application theme can change the layout without changing renderer options:

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-color-syu.css";

.docs-theme {
  --line-number-width: 3ch;
  --line-number-gap: 0.75ch;
  --line-number-rule-gap: 0.5ch;
  --line-number-color: var(--rf-accent);
  --line-number-rule-color: var(--rf-code-border);
}
```

The variables inherit from the container that owns the rendered Markdown. Leave `--line-number-width` unset for automatic sizing. If you set it, allow room for the longest line number after any reset. To customize line numbers on inverted terminal surfaces, override them on `pre:has(> samp)` as well.

## Color design

The three palettes use a neutral background and a line height of 1.55. Variables stay close to the text color. Muted blue-gray comments, violet types and green strings leave the strongest accents for declarations and control flow. Syu and kohaku use blue for functions and tags. Ruri uses blue for tags and keywords, reserving red-violet for functions. Numbers and literals share a color. In diffs, additions use the string color.

On screen, `samp` inverts the code palette. The terminal remaps `--rf-code-fg` and `--rf-code-bg` locally so plain text, Shiki inline styles and API ranges use the same surface. Set `--rf-samp-fg` and `--rf-samp-bg` when customizing that surface. Printing uses the light code palette for both elements.

By default, `em-lines` shades the code area through the last wrapped row. Number and note columns keep their own backgrounds. [Compare the tints](../../example/palettes.html?sample=emphasis&background=standard) on the same lines. Syu uses pale vermilion, kohaku uses amber and ruri uses lapis blue. The dark variants use deeper shades of the same hues. Switching the surface leaves the palette in control of the tint.

Change `--rf-line-emphasis-bg` on the code or sample element to customize the fill. On dark surfaces, the preset mixes 5% white into the foreground only on shaded code lines. Set `--rf-line-emphasis-lift: 0%` to keep the original ink with a custom fill.

[Choose a different style](../../README.md#line-emphasis) with `em-style=numbers` for bold numbers on `--rf-line-emphasis-number-bg` or `em-style=rule` for a 2px rule in `--rf-line-emphasis-color`. Without a number column, `numbers` falls back to the code fill. Print and forced colors always use the rule.

Markup and hybrid API output share `.pre-lines-emphasis` with any `scopePrefix`. Earlier API HTML needs to be regenerated to include this wrapper. The `hl-pre-lines-emphasis` range remains available for custom styles. Marked comments use the comment color through `.pre-line-comment` in markup and `::highlight(hl-pre-line-comment)` in API mode. Adjust the latter selector for a custom `scopePrefix`.

Marked comments keep a transparent background unless you set `--rf-line-comment-bg`.

### Per-section colors and backgrounds

Set attributes on the container around the rendered Markdown. Include the note list alongside its `pre` in this container. A single stylesheet supports multiple sections.

```html
<article data-rf-palette="ruri" data-rf-background="gray">
  <!-- Rendered Markdown -->
</article>
```

- `data-rf-palette` accepts `syu`, `kohaku` and `ruri`. Omit it to inherit the page palette.
- `data-rf-background="gray"` softens the light and dark surfaces. `data-rf-background="plain"` uses white and black. Omit it for the standard background. Print uses white.

Each block evaluates `light-dark()` using its own color scheme, including the inverted `samp` surface. Browsers without that function retain the base text and background colors. Switching palettes updates CSS-managed output in place. A provider that supplies fixed colors still controls those ranges.

Edit `theme/rf-color/palettes.css` and run `npm run build:theme` to refresh the three public stylesheets. The contrast test checks that the package exports resolve and the generated files match the source.

### Checking screen colors

Run `npm run test:theme:contrast` to check the light and dark `code` and `samp` surfaces across all three palettes and backgrounds. It checks text and leaders on both the normal and emphasized surfaces. The test checks the sRGB gamut, converts OKLCH to encoded sRGB and uses [apca-w3](https://github.com/Myndex/apca-w3) in development only. Positive Lc means dark text on a light background. Negative Lc means light text on a dark background. Measure each pair again when swapping its foreground and background.

The preset uses these minimum Lc magnitudes as regression targets.

- **90** for the base text.
- **75** for syntax colors, comments, line numbers, note text and markers.
- **45** for the thin leader and bracket after blending the stroke over the block background in sRGB. This is a design target for these lines.

The [APCA guidance](https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell.html) relates contrast to type size, weight and reading task. The option explorer uses 15px code and side notes at the default browser size. Check the actual font and background when changing the palette or sizing, especially for extended reading and narrow notes that inherit page colors. See [Why APCA](https://git.apcacontrast.com/documentation/WhyAPCA) for background.

On dark surfaces the test also requires the emphasized background to be at least 3.5 OKLCH lightness points above the surrounding block, including on gray. This is a visual design target for the presets. APCA measures the text against each surface separately. The test also checks OKLab distances between selected syntax colors, including strings and numbers, types and function names, and keywords and function names.

These checks measure foreground contrast and color separation for selected pairs. They cannot establish that every pair is distinguishable with different forms of color vision. Keep meaningful cues in the text and layout, including the + and − signs in diffs, comment delimiters and the optional rule for emphasized lines. When changing the palette, review these cues in light and dark code and terminal examples, including simulations of protanopia, deuteranopia and tritanopia. Treat simulations as a review aid.

## File roles

- `index.css` assembles the shared color styles for the three complete entries.
- `palettes.css` holds the syntax colors, including terminal aliases.
- `base.css`: public base import; it loads shared renderer-fence block/layout CSS plus package-owned line-number and line-notes layout.
- `markup/shiki.css`: Shiki markup correction for `samp` terminal surfaces.
- `markup/highlightjs.css`: highlight.js markup class rules.
- `api/highlightjs.css`: Custom Highlight API rules for highlight.js provider ranges.
- `api/shiki.css`: Custom Highlight API rules for Shiki role-mode ranges.
- `index.js`: Shiki theme object and provider option helpers.

The private `theme/_shared/rf-core.css` file is an internal source file used to avoid
duplicating block/layout CSS across themes. Import this theme's public `base.css` instead.
The theme-neutral structural files are also public as `theme/line-number.css` and `theme/line-notes.css` for consumers that do not want a preset palette.
Line notes use the available block width. The `42.5em` threshold follows the wrapper’s inherited font size or `--line-note-base-size` (680px at 16px, 765px at 18px). At that width and above, the grid uses container queries, row subgrids and typed `attr()` to position notes from `data-*` attributes. Set `--line-note-column-width` to change the column, `--line-note-inline-gap` for the space beside the line and `--line-note-border-color` for its stroke. A per-note `width` caps the text in this column. Smaller blocks and browsers without the necessary CSS use numbered footnotes with return links. Set `--line-note-label-color` to change the marker color.

## License

MIT, same as the package.
