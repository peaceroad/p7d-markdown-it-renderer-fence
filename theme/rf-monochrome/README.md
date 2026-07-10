# rf-monochrome Theme

`rf-monochrome` is a one-color markup-mode preset for `@peaceroad/markdown-it-renderer-fence`.
It uses the shared renderer-fence code surface plus bold/italic cues instead of syntax colors. It is intended for print, photocopy-safe output, or documents that must keep code in a single text color.

## Scope

This is intentionally a markup-mode theme. Browser Custom Highlight API rules cannot reliably apply `font-weight` or `font-style`, so API-mode monochrome would mostly be `color: currentColor` and would not provide the intended structure cues.

## highlight.js markup

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome.css";
```

or, if you want split imports:

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/markup/highlightjs.css";
```

## Shiki markup

Use the Shiki theme object plus base CSS:

```js
import { rfMonochromeShikiTheme } from '@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome'
```

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/markup/shiki.css";
```

`markup/shiki.css` maps Shiki's inline `currentColor` / transparent surface back to the shared code and `samp` surfaces; the main Shiki token styling comes from `rfMonochromeShikiTheme`.

## Design notes

- No underline by default; underline makes code harder to scan and can look like links.
- Keywords, type/class/tag-like structural tokens use bold.
- Comments and meta-like regions use italic by default.
- Doc tags and method-like titles stay normal weight so they do not compete with structural keywords.
- Terminal-like `<samp>` blocks suppress token-level bold/italic so prompts, commands, and output do not look inconsistently emphasized.

Italic comments are only a default. CJK comments may be easier to read without italics:

```css
pre code,
pre samp,
.hljs {
  --rf-monochrome-comment-font-style: normal;
}
```

For Shiki markup output, create the theme with `createRfMonochromeShikiTheme({ commentFontStyle: '' })`.

## File roles

- `index.css`: complete monochrome markup preset.
- `base.css`: public base import; it loads shared renderer-fence block/layout CSS plus package-owned line-number and line-notes layout.
- `markup/highlightjs.css`: highlight.js monochrome class rules.
- `markup/shiki.css`: Shiki markup `samp` override.
- `index.js`: Shiki monochrome theme object and factory.

The private `theme/_shared/rf-core.css` file is an internal source file used to avoid
duplicating block/layout CSS across themes. Import this theme's public `base.css` instead.
The structural layouts are also available without a palette as `theme/line-number.css` and `theme/line-notes.css`.
The below-block line-note label is customizable through `--line-note-label-prefix` and `--line-note-label-suffix`.

## License

MIT, same as the package.
