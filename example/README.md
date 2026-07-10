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

Notes:

- `theme.css` is a local wrapper for the distributed preset theme CSS at `theme/rf-basic/index.css`. The complete preset already imports the package-owned line-number and line-notes layouts; the plugin does not auto-load theme CSS.
- The matrix generator imports the public package entrypoints (`@peaceroad/markdown-it-renderer-fence` and `@peaceroad/markdown-it-renderer-fence/theme/rf-basic`) so examples stay on the consumer side of the implementation boundary.
- The monochrome comparison page uses markup mode only. It compares the default color preset against the `theme/rf-monochrome.css` package export for highlight.js and `rfMonochromeShikiTheme` for Shiki.
- API `highlight.js provider` and `Shiki role` CSS-managed styles use the preset theme so the provider matrix is independent from third-party CSS theme files.
- `line-number-sample.html` is a small static sample for the line-number contract and shows Markdown input, rendered preview, and emitted HTML side by side.
- `line-notes-sample.html` is a small static sample for sidecar `line-notes` / `notes` syntax and shows Markdown input, rendered preview, and emitted HTML side by side.
- `samp-sample.html` is a static visual sample for terminal-style `samp` blocks, including plain output, `comment-mark`, line numbers, and sidecar notes in light/dark mode.
- `pre-highlight.js` applies payload `scopeStyles` and can be re-run safely for dynamic previews.
- `line-number.css` is a local wrapper for the packaged theme-neutral line-number layout. The package CSS follows the renderer counter contract (`counter-set` is the displayed value, increment runs in `.pre-line::after`).
- `line-notes.css` is a local wrapper for the packaged `pre-wrapper-line-notes` / `pre-line-note-layer` layout. It renders notes below the block by default and upgrades to CSS anchor positioning when the block is marked with `data-pre-line-notes-layout="anchor"`. The package stylesheet defaults `--line-note-width` to `14rem` and keeps anchored note chips intentionally compact so adjacent noted lines are less likely to visually collide.
- The fallback note label is localizable with `--line-note-label-prefix` and `--line-note-label-suffix` (defaults: `"line "` and `":"`).
- The reference anchor layout keeps a small default block-end reserve (`--line-note-anchor-padding-block-end`) so wrapped anchored notes are less likely to feel clipped in scrollable previews, without growing ordinary blocks too aggressively.
- In the below-block fallback, the reference CSS treats notes as a compact line-labeled list under the code block (`line 2:`, `line 3-4:`) and uses a bold text label instead of separate boxed callouts, label chips, or divider rules. Code and `samp` blocks share this note-list presentation so terminal output notes do not inherit the inverted terminal surface.
- Per-note width can be demonstrated with trailing attr syntax such as `5: cache lookup key {width="8rem"}`. For multiline notes, prefer a trailing attrs-only continuation line such as `  {width="11rem"}`; `--line-note-width` remains the block-level default.
- The sample preview keeps a fixed 720px note layout and scrolls horizontally on narrow screens so mobile inspection can still check the right-side anchored presentation.
