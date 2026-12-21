# Example

Build the unified provider comparison page:

```bash
npm run build:example:custom-highlight
npm run build:example:monochrome-highlight
```

Generated files:

- `example/custom-highlight-provider-matrix.html`
- `example/monochrome-highlight-compare.html`
- `example/theme.css` (local wrapper for `theme/rf-basic/index.css`)
- `example/line-number.css` (local wrapper for `theme/line-number.css`)
- `example/line-number-sample.html`
- `example/line-notes.css` (local wrapper for `theme/line-notes.css`)
- `example/line-notes-sample.html`
- `example/samp-sample.html`
- `example/pre-highlight.js`

This page compares the same language samples across:

- API: Shiki (`color`)
- API: Shiki (`semantic`)
- API: Shiki (`role`)
- API: highlight.js provider
- Markup: shiki-inside
- Markup: highlight.js
- Markup monochrome: highlight.js and Shiki default color output compared against one-color output

## Reading the provider matrix

Open [the comparison page](./custom-highlight-provider-matrix.html) after rebuilding it. The table compares foreground color variables in the rf-basic preset. Each language contributes equally to the mean. A dash excludes an unsupported language or an inapplicable comparison, such as highlight.js in the Shiki-only check.

- **Non-whitespace** is the default. It compares the foreground of non-whitespace UTF-16 code units.
- **All characters** includes spaces and line breaks. Shiki can merge whitespace into the next colored span in its default HTML.
- **Shiki · unmerged** compares every position against a second markup render with `mergeWhitespaces: false`. The displayed markup and API payloads retain their usual settings.

An underlined percentage links to a card with differences outside whitespace. Select a dotted token or expand its line entry to inspect the original scope, the assigned role or API scope, and the two colors. Line and column numbers start at one. The controls also work from the keyboard.

Run `npm run test:provider:matrix` to check the generated page against the preset CSS and Shiki tokens. Run `npm run test:provider:role:holdout` for independent samples, including embedded languages, nested expressions and a complete source module. Color agreement measures one theme. The holdout suite also checks specific roles directly.

## Other examples and assets

- `theme.css` is a local wrapper for the distributed preset theme CSS at `theme/rf-basic/index.css`. The complete preset already imports the package-owned line-number and line-notes layouts; the plugin does not auto-load theme CSS.
- The matrix generator imports the public package entrypoints (`@peaceroad/markdown-it-renderer-fence` and `@peaceroad/markdown-it-renderer-fence/theme/rf-basic`) so examples stay on the consumer side of the implementation boundary.
- [The markup theme comparison](./monochrome-highlight-compare.html) shows `rf-basic` and `rf-monochrome` with highlight.js and Shiki. Check English and Japanese comments, numbered lines with overlapping emphasis and comment marks, and terminal output. Switch system appearance to compare light and dark surfaces. Print preview shows both themes with dark text on light paper.
- API `highlight.js provider` and `Shiki role` CSS-managed styles use the preset theme so the provider matrix is independent from third-party CSS theme files.
- `line-number-sample.html` is a small static sample for the line-number contract and shows Markdown input, rendered preview, and emitted HTML side by side.
- [Line notes](./line-notes-sample.html) uses the public markup renderer with `omitInlineStyles: true`. The plain and highlight.js previews contain no `style` attributes. Shiki supplies its own styles. Switch between **Shiki**, **highlight.js** and **None** on the first example to inspect the same TypeScript source and its notes. Toggle **Indent wrapped lines (4ch)** to preview a continuation indent. The default adds no space. The range sample below uses `wrap-indent=2` in the fence. Toggle **Preview in a narrow column** to compare the same notes as margin notes and linked footnotes. Expand each Markdown or HTML panel to inspect the input or the rendered structure. Rebuild it with `npm run build:example:line-notes`.
- `samp-sample.html` is a static visual sample for terminal-style `samp` blocks, including plain output, `comment-mark`, line numbers, and sidecar notes in light/dark mode.
- `pre-highlight.js` applies payload `scopeStyles` and can be re-run safely for dynamic previews.
- `line-number.css` is a local wrapper for the packaged theme-neutral line-number layout. The package CSS follows the renderer counter contract (`counter-set` is the displayed value, increment runs in `.pre-line::after`).
- `line-notes.css` imports the package layout. The default is a numbered list below the block. With container queries, row subgrids and typed `attr()`, a block at least `46rem` wide gets a shared note column with horizontal leaders. A leader starts at the end of the last visual line. `--line-note-wrap-indent` sets a CSS default for soft wraps in browsers with `text-indent: hanging each-line` support. A bracket and a centered leader connect each range to its note. Longer notes expand the rows. The final example pairs two ranges of very different widths. Each bracket follows the width of its own code. `--line-note-range-gap` controls the space reserved for a bracket and its leader and `--line-note-inline-gap` controls the space next to the note.
- Use `--line-note-column-width` for the wide layout and `--line-note-width` to cap a single note. The Markdown form `5: cache lookup key {width="10rem"}` is optional. A multiline note can put the attribute on its own indented line. These caps do not restrict the footnote list.
