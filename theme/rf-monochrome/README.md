# Monochrome themes

Choose one stylesheet for Shiki or highlight.js Markup. Neither requires any HTML attributes.

- `rf-monochrome.css` (墨一色) uses one ink for both code and comments.
- `rf-monochrome-usuzumi.css` (薄墨) softens highlighted comments on screen. All other tokens, weights and italic styles stay the same. Both presets use one ink for printed code and terminal output.

For one ink, load this stylesheet.

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome.css";
```

For softer comments, use this import instead.

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome-usuzumi.css";
```

## Scope

Both themes use Markup. Browser Custom Highlight API rules cannot reliably apply `font-weight` or `font-style`, so API-mode monochrome would mostly be `color: currentColor` and would not provide the intended structure cues.

## highlight.js markup

Both stylesheets include the highlight.js class rules. If you only need the one-ink highlight.js rules, you can split the imports.

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/markup/highlightjs.css";
```

## Shiki markup

Register the same `rfMonochromeShikiTheme` object for both presets and select `rf-monochrome` when highlighting. The stylesheet selects the comment tone.

```js
import { rfMonochromeShikiTheme } from '@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome'
```

If you only need the one-ink Shiki rules, you can split the imports.

```css
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/base.css";
@import "@peaceroad/markdown-it-renderer-fence/theme/rf-monochrome/markup/shiki.css";
```

Shiki writes inline styles. The factory includes `--rf-monochrome-bg` and `--rf-monochrome-comment` in those styles so the CSS can identify the surface and comments even under a custom theme name. Register and select the same name when using `createRfMonochromeShikiTheme({ name: 'book-mono' })`. Keep the inline styles in the rendered markup.

## Comment tone and background

To override the stylesheet for one section, use `data-rf-comments="muted"` for softer comments or `data-rf-comments="ink"` for one ink. The closest setting wins. Only highlighted comments change. The background is independent. Choose `gray`, `plain` or omit `data-rf-background` for the standard surface.

```html
<article data-rf-comments="muted" data-rf-background="gray">
  <!-- Rendered Markdown -->
</article>
```

[Compare the default ink](../../example/monochrome-highlight-compare.html?sample=comments) with [muted comments](../../example/monochrome-highlight-compare.html?sample=comments&palette=usuzumi) in both highlighters, or check the [long TypeScript example](../../example/index.html?case=reading&mode=shiki-mono). Run `npm run test:theme:contrast` for the screen text and muted comment APCA checks.

## Design notes

- No underline by default; underline makes code harder to scan and can look like links.
- Keywords, type names, tags, JSON and YAML keys and CSS property names use bold. Values and punctuation generally stay regular. The highlight.js selectors for keys and properties use the default `language-` prefix. A custom prefix requires matching selectors.
- Shiki keeps TypeScript annotation colons and arrows, comparison symbols, CSS units and selected Rust delimiters regular. Scope differences between grammars can still affect the precise boundaries.
- Comments use italic by default. Shiki keeps a shebang upright when the grammar identifies it explicitly. A grammar that only reports a comment uses the ordinary comment style.
- Doc tags and ordinary function/method titles stay normal weight so they do not compete with structural keywords. Shiki may classify constructor-like tokens as `storage.type`; keeping those bold avoids a broader override that would also neutralize `const` / `let` / `var` declarations inside method bodies.
- Terminal-like `<samp>` blocks suppress token-level bold/italic so prompts, commands, and output do not look inconsistently emphasized.
- Both themes use [the same neutral gray for emphasized lines](../../example/monochrome-highlight-compare.html?sample=emphasis&palette=usuzumi&background=standard). On dark surfaces, only the text over the fill gets a small adjustment toward white. Set `--rf-line-emphasis-lift: 0%` to disable it. Switching to usuzumi softens the comments on those lines as well. Comments have no separate fill. [Use `em-style`](../../README.md#line-emphasis) for a bold number column or a vertical rule. Print and forced colors use the rule. Print styles use black code and terminal text on white, including when background printing is disabled.

Italic comments are only a default. When the rendered code inherits `lang="ja"`, `lang="zh"`, or `lang="ko"` from the document or a nearer container, the preset automatically renders comment tokens upright. CSS `:lang()` matching also covers subtags such as `ja-JP`.

For highlight.js, disable comment italics on a specific container with this setting.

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

- `index.css` supplies the complete one-ink preset.
- [`../rf-monochrome-usuzumi.css`](../rf-monochrome-usuzumi.css) imports that preset and selects the shared muted tone for screen use.
- `base.css`: public base import; it loads shared renderer-fence block/layout CSS plus package-owned line-number and line-notes layout.
- `markup/highlightjs.css`: highlight.js monochrome class rules.
- `markup/shiki.css` handles Shiki surfaces, terminal typography and CJK comments.
- `index.js`: Shiki monochrome theme object and factory.

The private `theme/_shared/rf-core.css` file is an internal source file used to avoid
duplicating block/layout CSS across themes. Import this theme's public `base.css` instead.
The structural layouts are also available without a palette as `theme/line-number.css` and `theme/line-notes.css`.
Line notes share the responsive layout from `theme/line-notes.css`. Wide blocks show a leader to the right-hand note column. Narrow blocks use numbered footnotes with return links. The markers inherit the local text color.

## License

MIT, same as the package.
