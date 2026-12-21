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
- Comments use italic by default. Shiki keeps a shebang upright when the grammar identifies it explicitly. A grammar that only reports a comment uses the ordinary comment style.
- Doc tags and ordinary function/method titles stay normal weight so they do not compete with structural keywords. Shiki may classify constructor-like tokens as `storage.type`; keeping those bold avoids a broader override that would also neutralize `const` / `let` / `var` declarations inside method bodies.
- Terminal-like `<samp>` blocks suppress token-level bold/italic so prompts, commands, and output do not look inconsistently emphasized.
- A thin rule in the leading margin marks emphasized lines. Comments and emphasis keep the block background visible. Print styles use black code and terminal text on white, including when background printing is disabled.

Italic comments are only a default. When the rendered code inherits `lang="ja"`, `lang="zh"`, or `lang="ko"` from the document or a nearer container, the preset automatically renders comment tokens upright. CSS `:lang()` matching also covers subtags such as `ja-JP`.

You can still disable comment italics explicitly for another language or a specific container:

```css
/* Global or scoped to the container that owns rendered Markdown. */
.docs-theme {
  --rf-monochrome-comment-font-style: normal;
}
```

For Shiki markup output, the preset CSS overrides the default inline italic style for inherited CJK languages. Create the theme with `createRfMonochromeShikiTheme({ commentFontStyle: '' })` when comments should remain upright regardless of language.

Typography defaults live on `:root` and inherit into code blocks, so an application can override them globally or on a Markdown container. Structural emphasis can be tuned without rewriting the theme. highlight.js consumers can override `--rf-monochrome-strong-font-weight` (default `700`) and `--rf-monochrome-normal-font-weight` (default `400`). Shiki accepts `createRfMonochromeShikiTheme({ structuralFontStyle: '' })` when an application wants a completely regular-weight one-color rendering. Shiki's TextMate `fontStyle` supports semantic `bold` rather than an arbitrary numeric weight, so exact `600`/`650` parity remains CSS/highlight.js-specific.

Metadata is normal by default. Sites that prefer italic preprocessor or metadata tokens can opt in:

```css
.docs-theme {
  --rf-monochrome-meta-font-style: italic;
}
```

## File roles

- `index.css`: complete monochrome markup preset.
- `base.css`: public base import; it loads shared renderer-fence block/layout CSS plus package-owned line-number and line-notes layout.
- `markup/highlightjs.css`: highlight.js monochrome class rules.
- `markup/shiki.css`: Shiki markup `samp` override.
- `index.js`: Shiki monochrome theme object and factory.

The private `theme/_shared/rf-core.css` file is an internal source file used to avoid
duplicating block/layout CSS across themes. Import this theme's public `base.css` instead.
The structural layouts are also available without a palette as `theme/line-number.css` and `theme/line-notes.css`.
Line notes share the responsive layout from `theme/line-notes.css`. Wide blocks show a leader to the right-hand note column. Narrow blocks use numbered footnotes with return links. The markers inherit the local text color.

## License

MIT, same as the package.
